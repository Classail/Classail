import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AI_GRADING_LIMITS,
  ESSAY_LIMITS,
  type EssayCriterion,
} from '@aquora/contracts';
import type { Env } from '../../config/env.validation';
import { ClockService } from '../../infrastructure/clock/clock.service';
import {
  PAPER_SHEET_IMAGE_STORE,
  type PaperSheetImageStore,
} from '../paper-exams/paper-exams.image-store';
import {
  ESSAY_GRADER,
  EssayGraderError,
  type EssayGrader,
} from './essay-exams.grader';
import {
  ESSAY_EXAMS_REPOSITORY,
  type EssayExamsRepository,
  type ScriptForGrading,
} from './essay-exams.repository';

/** Số bài làm gợi ý cùng lúc; mỗi bài gợi ý lần lượt từng câu để kiểm tra hạn mức trước mỗi lần gọi. */
const CONCURRENCY = 2;

/** Chu kỳ dọn ảnh bài đã công bố quá hạn giữ ảnh (RB-53). */
const PURGE_INTERVAL_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Hàng đợi gợi ý điểm chạy nền trong tiến trình API (F29, BRD v0.9 RB-78 đến RB-81). Bài làm đủ trang ở trạng thái
 * AI_PENDING được xếp hàng; API khởi động lại thì nhặt lại các bài AI_PENDING. Trạng thái nằm trong database nên mất
 * tiến trình giữa chừng chỉ làm gợi ý lại các câu chưa xong. Cùng tiến trình nền dọn ảnh bài đã công bố quá
 * ESSAY_LIMITS.imageRetentionDays ngày (F30, RB-53).
 */
@Injectable()
export class EssayGradingQueue implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EssayGradingQueue.name);
  private readonly pending: string[] = [];
  private readonly queued = new Set<string>();
  /** Bài đang chấm; xếp hàng lại lúc này thì đánh dấu chấm thêm một lượt sau khi xong (rubric đổi, thêm trang). */
  private readonly active = new Set<string>();
  private readonly rerun = new Set<string>();
  private running = 0;
  private purgeTimer: ReturnType<typeof setInterval> | null = null;
  private readonly budgetExam: number;
  private readonly budgetMonth: number;

  constructor(
    @Inject(ESSAY_EXAMS_REPOSITORY) private readonly repo: EssayExamsRepository,
    @Inject(ESSAY_GRADER) private readonly grader: EssayGrader,
    @Inject(PAPER_SHEET_IMAGE_STORE)
    private readonly images: PaperSheetImageStore,
    private readonly clock: ClockService,
    config: ConfigService<Env, true>,
  ) {
    this.budgetExam =
      config.get('ESSAY_AI_BUDGET_EXAM_USD', { infer: true }) ??
      AI_GRADING_LIMITS.perExamUsd;
    this.budgetMonth =
      config.get('ESSAY_AI_BUDGET_MONTH_USD', { infer: true }) ??
      AI_GRADING_LIMITS.perMonthUsd;
  }

  async onModuleInit(): Promise<void> {
    try {
      for (const id of await this.repo.listScriptIdsByStatus('AI_PENDING'))
        this.enqueue(id);
    } catch (error) {
      // Chưa nối database (chạy dev không có .env): bỏ qua, không chặn API khởi động.
      this.logger.warn(`Không nhặt lại được bài chờ gợi ý: ${String(error)}`);
    }
    const purge = () =>
      this.purgeExpiredImages().catch((error) =>
        this.logger.warn(`Không dọn được ảnh phiếu tự luận: ${String(error)}`),
      );
    void purge();
    this.purgeTimer = setInterval(() => void purge(), PURGE_INTERVAL_MS);
    this.purgeTimer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.purgeTimer) clearInterval(this.purgeTimer);
    this.purgeTimer = null;
  }

  /**
   * Xoá ảnh trang và ảnh vùng trả lời của bài đã công bố quá ESSAY_LIMITS.imageRetentionDays ngày, giữ điểm và nhận
   * xét (RB-53). Trả số bài đã dọn.
   */
  async purgeExpiredImages(): Promise<number> {
    const now = this.clock.now();
    const before = new Date(
      now.getTime() - ESSAY_LIMITS.imageRetentionDays * DAY_MS,
    );
    const examIds = await this.repo.listExamsToPurge(before);
    for (const examId of examIds) {
      await this.images.remove(await this.repo.listImagePaths(examId));
      await this.repo.markImagesPurged(examId, now);
    }
    return examIds.length;
  }

  /** Xếp hàng một bài làm; đang chờ thì bỏ qua, đang chấm thì chấm thêm một lượt khi xong. */
  enqueue(scriptId: string): void {
    if (this.active.has(scriptId)) {
      this.rerun.add(scriptId);
      return;
    }
    if (this.queued.has(scriptId)) return;
    this.queued.add(scriptId);
    this.pending.push(scriptId);
    this.pump();
  }

  private pump(): void {
    while (this.running < CONCURRENCY && this.pending.length) {
      const id = this.pending.shift() as string;
      this.running++;
      this.active.add(id);
      this.gradeScript(id)
        .catch((error) =>
          this.logger.error(`Gợi ý bài làm ${id} lỗi: ${String(error)}`),
        )
        .finally(() => {
          this.running--;
          this.active.delete(id);
          this.queued.delete(id);
          if (this.rerun.delete(id)) this.enqueue(id);
          this.pump();
        });
    }
  }

  /**
   * Gợi ý mọi câu chưa có điểm AI của một bài làm, rồi chuyển bài sang NEEDS_REVIEW.
   * Quy tắc:
   * - AI tắt cho bài (NFR-14) hoặc chưa cấu hình khoá: mọi câu "Cần chấm tay" (RB-79), không gọi AI.
   * - Trước mỗi lần gọi: tổng chi phí của bài hoặc của tháng chạm hạn mức thì dừng, câu còn lại chấm tay (RB-81).
   * - Gửi chỉ ảnh vùng trả lời, nội dung câu, đáp án mẫu, rubric (RB-80); ghi ai_calls mỗi lần gọi, kể cả khi lỗi.
   * - Độ tin cậy dưới ESSAY_LIMITS.confidenceThreshold, chữ không đọc được, bị từ chối hay lỗi: câu chấm tay (RB-79).
   * - Đọc lại bài trước mỗi lần gọi: AI vừa bị tắt thì câu còn lại chấm tay; rubric, đáp án mẫu hay ảnh đổi trong lúc
   *   chờ AI thì bỏ gợi ý đó. Chỉ chuyển NEEDS_REVIEW khi mọi câu có ảnh đã có gợi ý hoặc cờ chấm tay.
   */
  async gradeScript(scriptId: string): Promise<void> {
    const first = await this.repo.findScriptForGrading(scriptId);
    if (!first || first.status !== 'AI_PENDING') return;
    const waiting = (s: ScriptForGrading, skip: Set<string>) =>
      s.answers.filter(
        (a) =>
          a.regionPath &&
          a.transcript === null &&
          !a.needsManual &&
          !skip.has(a.id),
      );

    if (!first.exam.aiEnabled || !this.grader.configured) {
      await this.repo.markManual(waiting(first, new Set()).map((a) => a.id));
      await this.repo.setScriptStatus(first.id, 'NEEDS_REVIEW');
      return;
    }

    // Đọc lại bài làm trước mỗi lần gọi: giảng viên có thể tắt AI, sửa rubric hay chụp lại trang trong lúc đang chấm.
    const done = new Set<string>(); // đã lưu gợi ý hoặc đã đánh dấu chấm tay trong lượt này
    const tried = new Set<string>(); // đã gọi AI trong lượt này (kể cả gợi ý bị bỏ vì rubric đổi)
    for (;;) {
      const script = await this.repo.findScriptForGrading(scriptId);
      if (!script || script.status !== 'AI_PENDING') return;
      const todo = waiting(script, tried);
      if (!todo.length) break;
      if (!script.exam.aiEnabled) {
        await this.repo.markManual(todo.map((a) => a.id));
        todo.forEach((a) => done.add(a.id));
        break;
      }
      if (await this.overBudget(script.exam.id)) {
        this.logger.warn(
          `Chạm hạn mức chi phí AI ở bài ${script.exam.id}; ${todo.length} câu chuyển chấm tay`,
        );
        await this.repo.markManual(todo.map((a) => a.id));
        todo.forEach((a) => done.add(a.id));
        break;
      }
      const answer = todo[0];
      tried.add(answer.id);
      const question = script.exam.questions[answer.questionIndex];
      if (!question) {
        await this.repo.markManual([answer.id]);
        done.add(answer.id);
        continue;
      }
      try {
        const image = await this.images.get(answer.regionPath as string);
        const s = await this.grader.suggest({
          questionText: question.text,
          sampleAnswer: question.sampleAnswer,
          rubric: question.rubric as unknown as EssayCriterion[],
          answerImage: image,
        });
        await this.repo.recordAiCall({
          examId: script.exam.id,
          questionIndex: answer.questionIndex,
          model: s.usage.model,
          units: s.usage.units,
          costUsd: s.usage.costUsd,
          ok: true,
          errorCode: null,
          at: this.clock.now(),
        });
        // Rubric, đáp án mẫu hay ảnh vùng đổi trong lúc chờ AI: gợi ý này theo dữ liệu cũ, bỏ đi (lượt sau chấm lại).
        const after = await this.repo.findScriptForGrading(scriptId);
        const nowQuestion = after?.exam.questions[answer.questionIndex];
        const nowAnswer = after?.answers.find((a) => a.id === answer.id);
        if (
          !nowQuestion ||
          JSON.stringify(nowQuestion.rubric) !==
            JSON.stringify(question.rubric) ||
          nowQuestion.sampleAnswer !== question.sampleAnswer ||
          nowAnswer?.regionPath !== answer.regionPath
        )
          continue;
        await this.repo.saveSuggestion(answer.id, {
          transcript: s.transcript,
          aiScores: s.scores,
          aiComment: s.comment,
          aiConfidence: s.confidence,
          needsManual:
            !s.legible || s.confidence < ESSAY_LIMITS.confidenceThreshold,
        });
        done.add(answer.id);
      } catch (error) {
        const usage = error instanceof EssayGraderError ? error.usage : null;
        await this.repo.recordAiCall({
          examId: script.exam.id,
          questionIndex: answer.questionIndex,
          model: usage?.model ?? 'unknown',
          units: usage?.units ?? 0,
          costUsd: usage?.costUsd ?? 0,
          ok: false,
          errorCode:
            error instanceof EssayGraderError ? error.code : 'INTERNAL',
          at: this.clock.now(),
        });
        await this.repo.markManual([answer.id]);
        done.add(answer.id);
        // Không ghi chữ, ảnh hay danh tính sinh viên vào log.
        this.logger.warn(
          `Gợi ý câu ${answer.questionIndex} của bài làm ${script.id} lỗi: ${error instanceof EssayGraderError ? error.code : 'INTERNAL'}`,
        );
      }
    }
    // Chỉ chuyển chờ duyệt khi mọi câu có ảnh đã có gợi ý hoặc cờ chấm tay; còn câu bị bỏ gợi ý thì giữ AI_PENDING
    // để lượt sau (xếp hàng lại khi rubric đổi, hoặc khi API khởi động lại) chấm tiếp.
    const last = await this.repo.findScriptForGrading(scriptId);
    if (!last || last.status !== 'AI_PENDING') return;
    if (waiting(last, done).length === 0)
      await this.repo.setScriptStatus(last.id, 'NEEDS_REVIEW');
  }

  private async overBudget(examId: string): Promise<boolean> {
    const now = this.clock.now();
    const monthStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
    );
    const [exam, month] = await Promise.all([
      this.repo.sumAiCost(examId),
      this.repo.sumAiCostSince(monthStart),
    ]);
    return exam >= this.budgetExam || month >= this.budgetMonth;
  }
}
