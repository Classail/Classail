import { EventEmitter2 } from '@nestjs/event-emitter';
import { EVENTS, type AuditActionEvent } from '../../common/events';
import { Inject, Injectable, Optional } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import {
  gradeAnswer,
  gradePaperSheet,
  paperAnswerValue,
  PAPER_LIMITS,
  PAPER_QUESTION_TYPES,
  questionTypeOf,
  seatLabels,
  toOriginalAnswers,
  type AuditAction,
  type AnyQuestionSnapshot,
  type Paginated,
  type PaperExamDetail,
  type PaperExamResults,
  type PaperExamSummary,
  type PaperQuestionStat,
  type PaperResultRow,
  type PaperScore,
  type PublishPaperExamResponse,
  type RoomLayout,
} from '@classail/contracts';
import type { Prisma } from '../../generated/prisma/client';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { paginate, toOrderBy, toSkipTake } from '../../common/http/paginated';
import {
  questionImageIds,
  shuffledIndexes,
  toQuestionSnapshot,
} from '../../common/questions';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { PlansService } from '../platform-system/plans.service';
import type {
  CreatePaperExamDto,
  PaperExamQueryDto,
  PdfQueryDto,
  UpdatePaperAnswerKeyDto,
  UpdatePaperExamDto,
} from './paper-exams.dto';
import {
  toPaperExamDetail,
  toPaperExamSummary,
  toPaperExamVersionView,
} from './paper-exams.mapper';
import {
  PAPER_EXAM_PDF,
  type PaperExamPdfInput,
  type PaperExamPdfRenderer,
} from './paper-exams.pdf';
import { PaperExamsPolicy } from './paper-exams.policy';
import {
  PAPER_EXAMS_REPOSITORY,
  type NewPaperExamVersion,
  type PaperExamsRepository,
  type PaperExamWithVersions,
  type RosterStudent,
  type SeatAssignment,
} from './paper-exams.repository';

/**
 * Use case của bài kiểm tra giấy (E12, BRD v0.7 BR-TEA-10, RB-47 đến RB-53). Đặc tả: docs/backend/paper-exams.md.
 * - F21 (SCRUM-156): tạo bài, mã đề, chốt đề, xuất PDF.
 * - F23 (SCRUM-158): sửa đáp án và chấm lại, kết quả, xuất Excel, công bố vào bảng điểm lớp.
 * Phiếu quét và nhận dạng (F22) ở PaperSheetsService. Mẫu viết hàm: list() và get() ở đây.
 */
@Injectable()
export class PaperExamsService {
  constructor(
    @Inject(PAPER_EXAMS_REPOSITORY)
    private readonly repo: PaperExamsRepository,
    private readonly policy: PaperExamsPolicy,
    @Inject(PAPER_EXAM_PDF)
    private readonly renderer: PaperExamPdfRenderer,
    private readonly clock: ClockService,
    private readonly plans: PlansService,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  /**
   * GET /paper-exams — bài kiểm tra giấy tôi tạo (mẫu đã làm).
   * Quy tắc: mọi tài khoản thường (RB-46); chỉ bài của user.id; lọc classId, status; `q` tìm theo tên; sort createdAt, title (mặc định "-createdAt").
   */
  async list(
    user: AuthUser,
    query: PaperExamQueryDto,
  ): Promise<Paginated<PaperExamSummary>> {
    this.policy.assertRegular(user);
    const { items, total } = await this.repo.listExams({
      ownerId: user.id,
      classId: query.classId,
      status: query.status,
      q: query.q,
      ...toSkipTake(query),
      orderBy: toOrderBy(query.sort, ['createdAt', 'title'], {
        createdAt: 'desc',
      }),
    });
    return paginate(items.map(toPaperExamSummary), total, query);
  }

  /** GET /paper-exams/{id} — chi tiết cho chủ bài, có đáp án và mã đề (mẫu đã làm). */
  async get(user: AuthUser, examId: string): Promise<PaperExamDetail> {
    return toPaperExamDetail(await this.findOwned(user, examId));
  }

  /**
   * POST /paper-exams — tạo bài từ quiz của môn, gắn một lớp (F21, RB-47, RB-48).
   * Quy tắc:
   * - Lớp phải tồn tại (CLASS_NOT_FOUND), chưa lưu trữ (CLASS_ARCHIVED), người gọi là tài khoản
   *   thường (policy.assertRegular) và là chủ lớp (NOT_OWNER).
   * - Gói của chỗ chứa lớp có PAPER_EXAMS, không thì PLAN_FEATURE_REQUIRED (RB-134). Chỉ kiểm lúc tạo: bài đã tạo vẫn in,
   *   quét và công bố được khi gói hết hạn.
   * - Quiz của người gọi (NOT_OWNER), đã xuất bản (QUIZ_NOT_PUBLISHED, RB-03).
   * - Chụp câu bằng toQuestionSnapshot (common/questions.ts); chỉ giữ dạng trong PAPER_QUESTION_TYPES, câu khác
   *   ghi vào excluded { quizIndex, type, text } (RB-47). Câu có ảnh ở câu hay lựa chọn cũng vào excluded vì đề giấy
   *   không in ảnh, nên bản chụp không có ảnh. Không còn câu nào: PAPER_EXAM_NO_QUESTIONS, có câu bị loại vì ảnh thì
   *   thông báo nói rõ; nhiều hơn PAPER_LIMITS.capacity[layout]: PAPER_EXAM_TOO_MANY_QUESTIONS (gợi ý chọn bố cục lớn hơn).
   * - title mặc định là tên quiz; mã đề sinh bằng buildVersions; trạng thái DRAFT.
   */
  async create(
    user: AuthUser,
    dto: CreatePaperExamDto,
  ): Promise<PaperExamDetail> {
    const classroom = await this.repo.findClassById(dto.classId);
    if (!classroom)
      throw new AppError('CLASS_NOT_FOUND', 'Không tìm thấy lớp.');
    this.policy.assertRegular(user, classroom.orgId);
    this.policy.assertOwner(user, classroom);
    if (classroom.archivedAt)
      throw new AppError(
        'CLASS_ARCHIVED',
        'Lớp đã lưu trữ, không tạo bài mới được.',
      );
    await this.plans.requireFeature(classroom.orgId, 'PAPER_EXAMS');

    const quiz = await this.repo.findQuizForPaper(dto.quizId);
    if (!quiz) throw new AppError('QUIZ_NOT_FOUND', 'Không tìm thấy quiz.');
    this.policy.assertOwner(user, quiz);
    if (quiz.status !== 'PUBLISHED')
      throw new AppError(
        'QUIZ_NOT_PUBLISHED',
        'Quiz chưa xuất bản, không tạo bài kiểm tra giấy được.',
      );

    const questions: AnyQuestionSnapshot[] = [];
    const excluded: { quizIndex: number; type: string; text: string }[] = [];

    let excludedForImages = false;

    quiz.questions.forEach((q, quizIndex) => {
      const snapshot = toQuestionSnapshot(q);
      const type = questionTypeOf(snapshot);
      const printableType = PAPER_QUESTION_TYPES.includes(type);
      const hasImages = questionImageIds([snapshot]).length > 0;
      if (printableType && !hasImages) {
        questions.push(snapshot);
      } else {
        excluded.push({ quizIndex, type, text: q.text });
        excludedForImages ||= printableType;
      }
    });

    if (questions.length === 0)
      throw new AppError(
        'PAPER_EXAM_NO_QUESTIONS',
        excludedForImages
          ? 'Quiz không có câu nào in được trên phiếu: đề giấy chưa in được câu có ảnh ở câu hỏi hay lựa chọn.'
          : 'Quiz không có câu nào in được trên phiếu (chỉ nhận trắc nghiệm một đáp án, nhiều đáp án và Đúng/Sai).',
      );

    const capacity = PAPER_LIMITS.capacity[dto.layout];
    if (questions.length > capacity)
      throw new AppError(
        'PAPER_EXAM_TOO_MANY_QUESTIONS',
        `Số câu (${questions.length}) vượt quá sức chứa của bố cục ${dto.layout} (${capacity} câu). Hãy chọn bố cục lớn hơn.`,
      );

    const title = dto.title?.trim() || quiz.title;
    const versions = this.buildVersions(
      questions,
      dto.versionCount,
      dto.shuffleQuestions,
      dto.shuffleOptions,
    );

    const created = await this.repo.createExam({
      ownerId: user.id,
      classId: classroom.id,
      quizId: quiz.id,
      title,
      layout: dto.layout,
      versionCount: dto.versionCount,
      shuffleQuestions: dto.shuffleQuestions,
      shuffleOptions: dto.shuffleOptions,
      questions: questions as unknown as Prisma.InputJsonValue,
      excluded: excluded as unknown as Prisma.InputJsonValue,
      versions,
    });

    return toPaperExamDetail(created);
  }

  /**
   * PATCH /paper-exams/{id} — đổi tên, bố cục, số mã đề, cách trộn (F21).
   * Quy tắc: findOwned; policy.assertDraft (đổi tên thì được ở mọi trạng thái trừ PUBLISHED); đổi layout kiểm tra
   * lại sức chứa; đổi layout, versionCount hay cách trộn thì sinh lại mã đề (buildVersions).
   */
  async update(
    user: AuthUser,
    examId: string,
    dto: UpdatePaperExamDto,
  ): Promise<PaperExamDetail> {
    const exam = await this.findOwned(user, examId);
    if (exam.status === 'PUBLISHED')
      throw new AppError(
        'PAPER_EXAM_PUBLISHED',
        'Bài đã công bố điểm, không sửa được nữa.',
      );

    const altersStructure =
      dto.layout !== undefined ||
      dto.versionCount !== undefined ||
      dto.shuffleQuestions !== undefined ||
      dto.shuffleOptions !== undefined;

    if (altersStructure) {
      this.policy.assertDraft(exam);
    }

    const nextLayout = dto.layout ?? exam.layout;
    const questions = exam.questions as unknown as AnyQuestionSnapshot[];
    const capacity = PAPER_LIMITS.capacity[nextLayout];
    if (questions.length > capacity)
      throw new AppError(
        'PAPER_EXAM_TOO_MANY_QUESTIONS',
        `Số câu (${questions.length}) vượt quá sức chứa của bố cục ${nextLayout} (${capacity} câu).`,
      );

    let versions: NewPaperExamVersion[] | undefined;
    if (altersStructure) {
      const nextVersionCount = dto.versionCount ?? exam.versionCount;
      const nextShuffleQuestions =
        dto.shuffleQuestions ?? exam.shuffleQuestions;
      const nextShuffleOptions = dto.shuffleOptions ?? exam.shuffleOptions;
      versions = this.buildVersions(
        questions,
        nextVersionCount,
        nextShuffleQuestions,
        nextShuffleOptions,
      );
    }

    const updated = await this.repo.updateExam(examId, {
      ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
      ...(dto.layout !== undefined ? { layout: dto.layout } : {}),
      ...(dto.versionCount !== undefined
        ? { versionCount: dto.versionCount }
        : {}),
      ...(dto.shuffleQuestions !== undefined
        ? { shuffleQuestions: dto.shuffleQuestions }
        : {}),
      ...(dto.shuffleOptions !== undefined
        ? { shuffleOptions: dto.shuffleOptions }
        : {}),
      ...(versions ? { versions } : {}),
    });

    return toPaperExamDetail(updated);
  }

  /** POST /paper-exams/{id}/versions — trộn lại mọi mã đề (F21). Chỉ khi DRAFT (policy.assertDraft). */
  async regenerateVersions(
    user: AuthUser,
    examId: string,
  ): Promise<PaperExamDetail> {
    const exam = await this.findOwned(user, examId);
    this.policy.assertDraft(exam);
    const questions = exam.questions as unknown as AnyQuestionSnapshot[];
    const versions = this.buildVersions(
      questions,
      exam.versionCount,
      exam.shuffleQuestions,
      exam.shuffleOptions,
    );
    const updated = await this.repo.updateExam(examId, { versions });
    return toPaperExamDetail(updated);
  }

  /**
   * POST /paper-exams/{id}/lock — chốt đề trước khi in và quét (F21, RB-48).
   * Quy tắc: DRAFT → SCANNING, lockedAt = clock.now(); gọi lặp khi đã SCANNING trả cùng kết quả; PUBLISHED thì
   * PAPER_EXAM_PUBLISHED. Sau khi chốt không đổi mã đề nữa (phiếu đã in dựa vào mã đề).
   */
  async lock(user: AuthUser, examId: string): Promise<PaperExamDetail> {
    const exam = await this.findOwned(user, examId);
    if (exam.status === 'PUBLISHED')
      throw new AppError('PAPER_EXAM_PUBLISHED', 'Bài đã công bố điểm.');
    if (exam.status === 'SCANNING') return toPaperExamDetail(exam);

    const updated = await this.repo.updateExam(examId, {
      status: 'SCANNING',
      lockedAt: this.clock.now(),
    });
    return toPaperExamDetail(updated);
  }

  /** DELETE /paper-exams/{id} — xoá bài chưa có phiếu (F21). Có phiếu thì PAPER_EXAM_LOCKED. Trả 204. */
  async remove(user: AuthUser, examId: string): Promise<void> {
    const exam = await this.findOwned(user, examId);
    if (exam._count.sheets > 0)
      throw new AppError(
        'PAPER_EXAM_LOCKED',
        'Bài đã có phiếu làm bài, không thể xoá.',
      );
    await this.repo.deleteExam(examId);
  }

  /**
   * GET /paper-exams/{id}/pdf — PDF đề theo mã đề, phiếu trống hoặc phiếu in sẵn tên cả lớp (F21).
   * Quy tắc: kind = exam cần version thuộc bài (VALIDATION_FAILED nếu thiếu, NOT_FOUND nếu không có);
   * roster-sheets lấy repo.listRoster(classId); bài gắn buổi thi thì mỗi phiếu ghi phòng, ghế, mã đề và phiếu
   * xếp theo buổi rồi theo ghế để phát theo chỗ (F46, RB-90); in được cả khi DRAFT (in thử) để kiểm tra bố cục.
   */
  async pdf(
    user: AuthUser,
    examId: string,
    query: PdfQueryDto,
  ): Promise<Buffer> {
    const exam = await this.findOwned(user, examId);
    const input: PaperExamPdfInput = {
      examId: exam.id,
      title: exam.title,
      className: exam.classroom.name,
      layout: exam.layout,
      questions: exam.questions as unknown as AnyQuestionSnapshot[],
    };

    if (query.kind === 'exam') {
      if (!query.version)
        throw new AppError(
          'VALIDATION_FAILED',
          'Cần mã đề khi xuất PDF đề thi.',
        );
      const version = exam.versions.find((v) => v.code === query.version);
      if (!version)
        throw new AppError(
          'NOT_FOUND',
          `Không tìm thấy mã đề ${query.version}.`,
        );
      return this.renderer.renderExam(input, toPaperExamVersionView(version));
    }

    if (query.kind === 'sheet') {
      return this.renderer.renderSheets(input, null);
    }

    // roster-sheets
    const [students, seats] = await Promise.all([
      this.repo.listRoster(exam.classId),
      this.repo.listSeatAssignments(exam.id),
    ]);
    return this.renderer.renderSheets(input, withSeats(students, seats));
  }

  /**
   * Sinh mã đề (F21, RB-48). Mã đề là "101", "102"… theo thứ tự. shuffleQuestions trộn thứ tự câu; shuffleOptions
   * trộn lựa chọn của SINGLE_CHOICE và MULTIPLE_CHOICE (TRUE_FALSE giữ Đúng ở A, Sai ở B). Dùng shuffledIndexes
   * ở common/questions.ts. versionCount 1 và không trộn thì questionOrder, optionOrders là thứ tự gốc.
   */
  buildVersions(
    questions: readonly AnyQuestionSnapshot[],
    versionCount: number,
    shuffleQuestions: boolean,
    shuffleOptions: boolean,
  ): NewPaperExamVersion[] {
    const versions: NewPaperExamVersion[] = [];
    for (let v = 0; v < versionCount; v++) {
      const code = String(101 + v);
      const questionOrder = shuffleQuestions
        ? shuffledIndexes(questions.length)
        : Array.from({ length: questions.length }, (_, i) => i);

      const optionOrders = questionOrder.map((qIdx) => {
        const q = questions[qIdx];
        const type = questionTypeOf(q);
        if (type === 'TRUE_FALSE') {
          return [0, 1];
        }
        const optCount =
          'options' in q && Array.isArray(q.options) ? q.options.length : 4;
        return shuffleOptions
          ? shuffledIndexes(optCount)
          : Array.from({ length: optCount }, (_, j) => j);
      });

      versions.push({
        code,
        questionOrder,
        optionOrders,
      });
    }
    return versions;
  }

  /**
   * PATCH /paper-exams/{id}/questions/{index} — sửa đáp án đúng của một câu rồi chấm lại mọi phiếu (F23, RB-52).
   * Quy tắc: policy.assertScanning; index ngoài khoảng thì NOT_FOUND; chỉ nhận trường đúng dạng câu (SINGLE_CHOICE:
   * correctIndex; MULTIPLE_CHOICE: correctIndexes ≥ 1; TRUE_FALSE: correct), sai thì VALIDATION_FAILED;
   * chấm lại bằng gradePaperSheet (@classail/contracts) và repo.updateSheetResults trong cùng lượt.
   */
  async updateAnswerKey(
    user: AuthUser,
    examId: string,
    index: number,
    dto: UpdatePaperAnswerKeyDto,
  ): Promise<PaperExamDetail> {
    const exam = await this.findOwned(user, examId);
    this.policy.assertScanning(exam);

    const questions = exam.questions as unknown as AnyQuestionSnapshot[];
    if (index < 0 || index >= questions.length)
      throw new AppError('NOT_FOUND', 'Không tìm thấy câu hỏi.');

    const question = questions[index];
    const type = questionTypeOf(question);
    const errors: { field: string; message: string }[] = [];

    if (type === 'SINGLE_CHOICE') {
      const optCount =
        'options' in question && Array.isArray(question.options)
          ? question.options.length
          : 4;
      if (
        dto.correctIndex === undefined ||
        dto.correctIndexes !== undefined ||
        dto.correct !== undefined
      ) {
        errors.push({
          field: 'correctIndex',
          message: 'Câu một đáp án cần correctIndex.',
        });
      } else if (dto.correctIndex < 0 || dto.correctIndex >= optCount) {
        errors.push({
          field: 'correctIndex',
          message: `Đáp án đúng từ A đến ${String.fromCharCode(64 + optCount)}.`,
        });
      }
    } else if (type === 'MULTIPLE_CHOICE') {
      const optCount =
        'options' in question && Array.isArray(question.options)
          ? question.options.length
          : 4;
      if (
        !Array.isArray(dto.correctIndexes) ||
        dto.correctIndexes.length === 0 ||
        dto.correctIndex !== undefined ||
        dto.correct !== undefined
      ) {
        errors.push({
          field: 'correctIndexes',
          message:
            'Câu nhiều đáp án cần danh sách correctIndexes ít nhất 1 đáp án.',
        });
      } else if (dto.correctIndexes.some((k) => k < 0 || k >= optCount)) {
        errors.push({
          field: 'correctIndexes',
          message: `Các đáp án đúng phải từ A đến ${String.fromCharCode(64 + optCount)}.`,
        });
      }
    } else if (type === 'TRUE_FALSE') {
      if (
        typeof dto.correct !== 'boolean' ||
        dto.correctIndex !== undefined ||
        dto.correctIndexes !== undefined
      ) {
        errors.push({
          field: 'correct',
          message: 'Câu Đúng/Sai cần correct là true hoặc false.',
        });
      }
    }

    if (errors.length > 0) {
      throw new AppError(
        'VALIDATION_FAILED',
        'Trường đáp án không khớp dạng câu.',
        errors,
      );
    }

    const updated: AnyQuestionSnapshot = { ...question };
    if (type === 'SINGLE_CHOICE') {
      (updated as { correctIndex: number }).correctIndex = dto.correctIndex!;
    } else if (type === 'MULTIPLE_CHOICE') {
      (updated as { correctIndexes: number[] }).correctIndexes = [
        ...dto.correctIndexes!,
      ].sort((a, b) => a - b);
    } else if (type === 'TRUE_FALSE') {
      (updated as { correct: boolean }).correct = dto.correct!;
    }

    const newQuestions = questions.map((q, i) => (i === index ? updated : q));

    // Ghi đáp án mới và chấm lại mọi phiếu có mã đề trong một giao dịch: ô tô của từng phiếu đọc ngay trong giao dịch
    // (giảng viên có thể vừa sửa ô tô), nên không có phiếu chấm theo ô cũ hay đáp án ghi mà phiếu chưa chấm lại.
    const saved = await this.repo.regradeExam(
      exam.id,
      newQuestions as unknown as Prisma.InputJsonValue,
      ({ marks, version }) => {
        if (!version || !Array.isArray(marks)) return null;
        return gradePaperSheet(
          newQuestions,
          toOriginalAnswers(
            {
              questionOrder: version.questionOrder,
              optionOrders: version.optionOrders as number[][],
            },
            marks as unknown as number[][],
          ),
        ) as unknown as Prisma.InputJsonValue;
      },
    );

    return toPaperExamDetail(saved);
  }

  /**
   * GET /paper-exams/{id}/results — kết quả và thống kê từng câu (F23).
   * Quy tắc: chỉ phiếu CONFIRMED vào rows và thống kê; missingStudents là sinh viên trong listRoster chưa có phiếu
   * CONFIRMED; thống kê theo câu và lựa chọn gốc (toOriginalAnswers); averageGrade10 làm tròn 2 chữ số.
   */
  async results(user: AuthUser, examId: string): Promise<PaperExamResults> {
    const exam = await this.findOwned(user, examId);
    const questions = exam.questions as unknown as AnyQuestionSnapshot[];

    const [allSheets, roster] = await Promise.all([
      this.repo.listAllSheets(exam.id),
      this.repo.listRoster(exam.classId),
    ]);

    const confirmed = allSheets.filter((s) => s.status === 'CONFIRMED');

    // Duplicate detection among CONFIRMED sheets (G6)
    const studentIdCounts = new Map<string, number>();
    const accountIdCounts = new Map<string, number>();
    for (const s of confirmed) {
      if (s.studentId)
        studentIdCounts.set(
          s.studentId,
          (studentIdCounts.get(s.studentId) ?? 0) + 1,
        );
      if (s.accountId)
        accountIdCounts.set(
          s.accountId,
          (accountIdCounts.get(s.accountId) ?? 0) + 1,
        );
    }

    const rows: PaperResultRow[] = confirmed.map((sheet) => {
      const version = sheet.versionId
        ? sheet.exam.versions.find((v) => v.id === sheet.versionId)
        : null;
      const isDuplicate = Boolean(
        (sheet.studentId && (studentIdCounts.get(sheet.studentId) ?? 0) > 1) ||
        (sheet.accountId && (accountIdCounts.get(sheet.accountId) ?? 0) > 1),
      );
      return {
        sheetId: sheet.id,
        studentId: sheet.studentId,
        accountId: sheet.accountId,
        name: sheet.account?.name ?? null,
        versionCode: version?.code ?? null,
        status: sheet.status,
        result: sheet.result as unknown as PaperScore | null,
        duplicate: isDuplicate,
      };
    });

    // Thống kê từng câu theo câu và lựa chọn gốc (toOriginalAnswers)
    const questionStats: PaperQuestionStat[] = questions.map((q, qi) => {
      const type = questionTypeOf(q);
      const optCount =
        type === 'TRUE_FALSE'
          ? 2
          : 'options' in q && Array.isArray(q.options)
            ? q.options.length
            : 4;
      const optionCounts = new Array<number>(optCount).fill(0);
      let answeredCount = 0;
      let correctCount = 0;

      for (const sheet of confirmed) {
        const version = sheet.versionId
          ? sheet.exam.versions.find((v) => v.id === sheet.versionId)
          : null;
        if (!version || !sheet.marks) continue;
        const originalAnswers = toOriginalAnswers(
          {
            questionOrder: version.questionOrder,
            optionOrders: version.optionOrders as number[][],
          },
          sheet.marks as unknown as number[][],
        );
        const ans = originalAnswers[qi] ?? [];
        if (ans.length > 0) {
          answeredCount++;
          ans.forEach((k) => {
            if (k >= 0 && k < optCount) optionCounts[k]++;
          });
          const grade = gradeAnswer(q, paperAnswerValue(q, ans));
          if (grade === 'CORRECT') correctCount++;
        }
      }

      const accuracy =
        answeredCount > 0
          ? Math.round((correctCount / answeredCount) * 100) / 100
          : 0;

      // mostChosenWrong: lựa chọn sai bị tô nhiều nhất
      let mostChosenWrong: number | null = null;
      let maxWrongCount = 0;
      if (type === 'SINGLE_CHOICE') {
        const correctIdx = (q as { correctIndex: number }).correctIndex;
        optionCounts.forEach((cnt, k) => {
          if (k !== correctIdx && cnt > maxWrongCount) {
            maxWrongCount = cnt;
            mostChosenWrong = k;
          }
        });
      } else if (type === 'MULTIPLE_CHOICE') {
        const correctSet = new Set(
          (q as { correctIndexes: number[] }).correctIndexes ?? [],
        );
        optionCounts.forEach((cnt, k) => {
          if (!correctSet.has(k) && cnt > maxWrongCount) {
            maxWrongCount = cnt;
            mostChosenWrong = k;
          }
        });
      } else if (type === 'TRUE_FALSE') {
        const correctIdx = (q as { correct: boolean }).correct ? 0 : 1;
        const wrongIdx = correctIdx === 0 ? 1 : 0;
        if (optionCounts[wrongIdx] > 0) {
          mostChosenWrong = wrongIdx;
        }
      }

      return {
        index: qi,
        text: q.text,
        type,
        answeredCount,
        correctCount,
        accuracy,
        optionCounts,
        mostChosenWrong,
      };
    });

    const validScores = confirmed
      .map((s) => s.result as unknown as PaperScore | null)
      .filter((r): r is PaperScore => r !== null);
    const averageGrade10 =
      validScores.length > 0
        ? Math.round(
            (validScores.reduce((sum, s) => sum + s.grade10, 0) /
              validScores.length) *
              100,
          ) / 100
        : 0;
    const averageAccuracy =
      validScores.length > 0
        ? Math.round(
            (validScores.reduce((sum, s) => sum + s.accuracy, 0) /
              validScores.length) *
              100,
          ) / 100
        : 0;

    const confirmedAccountIds = new Set(
      confirmed
        .map((s) => s.accountId)
        .filter((id): id is string => Boolean(id)),
    );
    const confirmedStudentIds = new Set(
      confirmed
        .map((s) => s.studentId)
        .filter((id): id is string => Boolean(id)),
    );
    const missingStudents = roster
      .filter(
        (r) =>
          !confirmedAccountIds.has(r.accountId) &&
          (!r.studentId || !confirmedStudentIds.has(r.studentId)),
      )
      .map((r) => ({
        accountId: r.accountId,
        name: r.name,
        studentId: r.studentId,
      }));

    return {
      examId: exam.id,
      title: exam.title,
      questionCount: questions.length,
      sheetCount: allSheets.length,
      confirmedCount: confirmed.length,
      averageGrade10,
      averageAccuracy,
      rows,
      questions: questionStats,
      missingStudents,
    };
  }

  /** GET /paper-exams/{id}/results.xlsx — xuất Excel: MSSV, họ tên, mã đề, số câu đúng, điểm thang 10 (F23). */
  async exportResults(user: AuthUser, examId: string): Promise<Buffer> {
    const data = await this.results(user, examId);
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Kết quả');

    worksheet.columns = [
      { header: 'MSSV', key: 'studentId', width: 14 },
      { header: 'Họ tên', key: 'name', width: 28 },
      { header: 'Mã đề', key: 'versionCode', width: 10 },
      { header: 'Số câu đúng', key: 'correctCount', width: 14 },
      { header: 'Điểm (thang 10)', key: 'grade10', width: 16 },
    ];

    // Cột MSSV kiểu chữ để giữ số 0 đầu
    worksheet.getColumn('studentId').numFmt = '@';

    for (const row of data.rows) {
      worksheet.addRow({
        studentId: row.studentId ?? '',
        name: row.name ?? '',
        versionCode: row.versionCode ?? '',
        correctCount: row.result?.correctCount ?? '',
        grade10: row.result?.grade10 ?? '',
      });
    }

    worksheet.getRow(1).font = { bold: true };

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
  }

  /**
   * POST /paper-exams/{id}/publish — công bố điểm vào bảng điểm lớp (F23, RB-51; cần bảng điểm lớp của F16).
   * Quy tắc: policy.assertScanning; còn phiếu NEEDS_REVIEW thì PAPER_SHEETS_NEED_REVIEW; chỉ phiếu CONFIRMED có
   * accountId mới vào bảng điểm; SCANNING → PUBLISHED, publishedAt = clock.now(); gọi lặp khi đã công bố trả
   * cùng kết quả.
   */
  async publish(
    user: AuthUser,
    examId: string,
  ): Promise<PublishPaperExamResponse> {
    const exam = await this.findOwned(user, examId);

    // Idempotent khi đã PUBLISHED
    if (exam.status === 'PUBLISHED') {
      const allSheets = await this.repo.listAllSheets(exam.id);
      const gradedCount = allSheets.filter(
        (s) => s.status === 'CONFIRMED' && s.accountId !== null,
      ).length;
      return {
        publishedAt: exam.publishedAt!.toISOString(),
        gradedCount,
      };
    }

    this.policy.assertScanning(exam);

    const allSheets = await this.repo.listAllSheets(exam.id);

    // G15: cần ít nhất một phiếu CONFIRMED
    const confirmed = allSheets.filter((s) => s.status === 'CONFIRMED');
    if (confirmed.length === 0) {
      throw new AppError(
        'PAPER_SHEETS_NEED_REVIEW',
        'Chưa có phiếu nào được xác nhận. Cần ít nhất một phiếu CONFIRMED để công bố.',
      );
    }

    // Còn phiếu NEEDS_REVIEW thì chặn
    const needsReview = allSheets.filter((s) => s.status === 'NEEDS_REVIEW');
    if (needsReview.length > 0) {
      throw new AppError(
        'PAPER_SHEETS_NEED_REVIEW',
        `Còn ${needsReview.length} phiếu chờ xem lại. Xử lý hết trước khi công bố.`,
        needsReview.map((s) => ({
          field: s.id,
          message: 'Phiếu chờ xem lại.',
        })),
      );
    }

    // G6: phát hiện 2+ phiếu không bị loại cùng studentId hoặc accountId
    const nonRejected = allSheets.filter((s) => s.status !== 'REJECTED');
    const studentIdCounts = new Map<string, number>();
    const accountIdCounts = new Map<string, number>();
    for (const s of nonRejected) {
      if (s.studentId)
        studentIdCounts.set(
          s.studentId,
          (studentIdCounts.get(s.studentId) ?? 0) + 1,
        );
      if (s.accountId)
        accountIdCounts.set(
          s.accountId,
          (accountIdCounts.get(s.accountId) ?? 0) + 1,
        );
    }
    const duplicateSheets = nonRejected.filter(
      (s) =>
        (s.studentId && (studentIdCounts.get(s.studentId) ?? 0) > 1) ||
        (s.accountId && (accountIdCounts.get(s.accountId) ?? 0) > 1),
    );
    if (duplicateSheets.length > 0) {
      throw new AppError(
        'PAPER_SHEETS_NEED_REVIEW',
        'Có phiếu trùng MSSV chưa được xử lý. Giữ lại một phiếu, loại các phiếu còn lại.',
        duplicateSheets.map((s) => ({
          field: s.id,
          message: `Trùng MSSV ${s.studentId ?? ''} với phiếu khác.`,
        })),
      );
    }

    const now = this.clock.now();
    await this.repo.updateExam(exam.id, {
      status: 'PUBLISHED',
      publishedAt: now,
    });

    this.audit(user.id, 'paper_exam.publish', exam.id, exam.classroom.orgId);
    const gradedCount = confirmed.filter((s) => s.accountId !== null).length;
    return {
      publishedAt: now.toISOString(),
      gradedCount,
    };
  }

  /** Khung dựng sẵn: không có thì PAPER_EXAM_NOT_FOUND; không phải chủ bài thì NOT_OWNER (RB-19). */
  private async findOwned(
    user: AuthUser,
    examId: string,
  ): Promise<PaperExamWithVersions> {
    const exam = await this.repo.findExamById(examId);
    if (!exam)
      throw new AppError(
        'PAPER_EXAM_NOT_FOUND',
        'Không tìm thấy bài kiểm tra giấy.',
      );
    this.policy.assertRegular(user, exam.classroom.orgId);
    this.policy.assertOwner(user, exam);
    return exam;
  }

  /** Phát sau khi ghi thành công; không đưa thông tin cá nhân hoặc nội dung bài vào audit. */
  private audit(
    actorId: string | null,
    action: AuditAction,
    targetId: string,
    orgId: string | null,
  ): void {
    const event: AuditActionEvent = { actorId, action, targetId, orgId };
    this.events?.emit(EVENTS.auditAction, event);
  }
}

/**
 * Ghép phòng, nhãn ghế (seatLabels của bản sao sơ đồ) và mã đề vào danh sách lớp (F46). Người có chỗ xếp theo thứ
 * tự repo trả về (buổi tạo trước, rồi ghế); người không thuộc buổi thi nào xếp cuối, giữ thứ tự tên.
 */
export function withSeats(
  students: RosterStudent[],
  seats: SeatAssignment[],
): RosterStudent[] {
  if (seats.length === 0) return students;
  const labels = new Map<string, (string | null)[]>();
  const rank = new Map<string, { order: number; seat: SeatAssignment }>();
  seats.forEach((seat, order) => {
    if (rank.has(seat.accountId)) return;
    rank.set(seat.accountId, { order, seat });
    if (!labels.has(seat.seatingId))
      labels.set(
        seat.seatingId,
        seatLabels(seat.layout as unknown as RoomLayout),
      );
  });
  return students
    .map((student, index) => {
      const found = rank.get(student.accountId);
      if (!found) return { student, order: seats.length + index };
      const { seat, order } = found;
      return {
        order,
        student: {
          ...student,
          room: seat.roomName,
          seat:
            seat.seatIndex === null
              ? null
              : (labels.get(seat.seatingId)?.[seat.seatIndex] ?? null),
          versionCode: seat.versionCode,
        },
      };
    })
    .sort((a, b) => a.order - b.order)
    .map((x) => x.student);
}
