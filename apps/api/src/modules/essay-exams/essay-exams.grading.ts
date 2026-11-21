import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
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
} from './essay-exams.repository';

/** Số bài làm gợi ý cùng lúc; mỗi bài gợi ý lần lượt từng câu để kiểm tra hạn mức trước mỗi lần gọi. */
const CONCURRENCY = 2;

/**
 * Hàng đợi gợi ý điểm chạy nền trong tiến trình API (F29, BRD v0.9 RB-78 đến RB-81). Bài làm đủ trang ở trạng thái
 * AI_PENDING được xếp hàng; API khởi động lại thì nhặt lại các bài AI_PENDING. Trạng thái nằm trong database nên mất
 * tiến trình giữa chừng chỉ làm gợi ý lại các câu chưa xong.
 */
@Injectable()
export class EssayGradingQueue implements OnModuleInit {
  private readonly logger = new Logger(EssayGradingQueue.name);
  private readonly pending: string[] = [];
  private readonly queued = new Set<string>();
  private running = 0;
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
  }

  /** Xếp hàng một bài làm; đã trong hàng thì bỏ qua. */
  enqueue(scriptId: string): void {
    if (this.queued.has(scriptId)) return;
    this.queued.add(scriptId);
    this.pending.push(scriptId);
    this.pump();
  }

  private pump(): void {
    while (this.running < CONCURRENCY && this.pending.length) {
      const id = this.pending.shift() as string;
      this.running++;
      this.gradeScript(id)
        .catch((error) =>
          this.logger.error(`Gợi ý bài làm ${id} lỗi: ${String(error)}`),
        )
        .finally(() => {
          this.running--;
          this.queued.delete(id);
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
   */
  async gradeScript(scriptId: string): Promise<void> {
    const script = await this.repo.findScriptForGrading(scriptId);
    if (!script || script.status !== 'AI_PENDING') return;
    const todo = script.answers.filter(
      (a) => a.regionPath && a.transcript === null && !a.needsManual,
    );

    if (!script.exam.aiEnabled || !this.grader.configured) {
      await this.repo.markManual(todo.map((a) => a.id));
      await this.repo.setScriptStatus(script.id, 'NEEDS_REVIEW');
      return;
    }

    for (let i = 0; i < todo.length; i++) {
      const answer = todo[i];
      if (await this.overBudget(script.exam.id)) {
        this.logger.warn(
          `Chạm hạn mức chi phí AI ở bài ${script.exam.id}; ${todo.length - i} câu chuyển chấm tay`,
        );
        await this.repo.markManual(todo.slice(i).map((a) => a.id));
        break;
      }
      const question = script.exam.questions[answer.questionIndex];
      if (!question) {
        await this.repo.markManual([answer.id]);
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
        await this.repo.saveSuggestion(answer.id, {
          transcript: s.transcript,
          aiScores: s.scores,
          aiComment: s.comment,
          aiConfidence: s.confidence,
          needsManual:
            !s.legible || s.confidence < ESSAY_LIMITS.confidenceThreshold,
        });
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
        // Không ghi chữ, ảnh hay danh tính sinh viên vào log.
        this.logger.warn(
          `Gợi ý câu ${answer.questionIndex} của bài làm ${script.id} lỗi: ${error instanceof EssayGraderError ? error.code : 'INTERNAL'}`,
        );
      }
    }
    await this.repo.setScriptStatus(script.id, 'NEEDS_REVIEW');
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
