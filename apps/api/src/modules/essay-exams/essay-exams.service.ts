import { Inject, Injectable, NotImplementedException } from '@nestjs/common';
import {
  ESSAY_LIMITS,
  PAPER_LIMITS,
  essayLayout,
  type ApproveConfidentResponse,
  type EssayExamDetail,
  type EssayExamSummary,
  type EssayPageReceipt,
  type EssayScriptDetail,
  type EssayScriptView,
  type Paginated,
} from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { paginate, toOrderBy, toSkipTake } from '../../common/http/paginated';
import type { EssayPage } from '../../generated/prisma/client';
import { ClockService } from '../../infrastructure/clock/clock.service';
import {
  PAPER_SHEET_IMAGE_STORE,
  type PaperSheetImageStore,
} from '../paper-exams/paper-exams.image-store';
import type {
  CreateEssayExamDto,
  EssayExamQueryDto,
  EssayPdfQueryDto,
  EssayQuestionDto,
  UpdateEssayExamDto,
  UploadEssayPageDto,
} from './essay-exams.dto';
import { EssayGradingQueue } from './essay-exams.grading';
import { toEssayExamDetail, toEssayExamSummary } from './essay-exams.mapper';
import {
  ESSAY_PAGE_READER,
  type EssayPageReader,
} from './essay-exams.page-reader';
import { ESSAY_SHEET_PDF, type EssaySheetPdfRenderer } from './essay-exams.pdf';
import { EssayExamsPolicy } from './essay-exams.policy';
import {
  ESSAY_EXAMS_REPOSITORY,
  type EssayExamsRepository,
  type EssayExamWithQuestions,
  type EssayQuestionData,
} from './essay-exams.repository';

type EssayPageRow = Pick<
  EssayPage,
  'id' | 'scriptId' | 'studentIdRead' | 'pageNumber' | 'status'
>;

/** Tệp ảnh trang nhận qua multipart (Multer). */
export interface UploadedEssayPage {
  buffer: Buffer;
  mimetype: string;
  size: number;
  originalname: string;
}

const isStep = (n: number) =>
  Math.abs(
    n / ESSAY_LIMITS.pointsStep - Math.round(n / ESSAY_LIMITS.pointsStep),
  ) < 1e-9;

/**
 * Use case của bài tự luận trên giấy (E13, BRD v0.9 BR-17, BR-TEA-15, RB-75 đến RB-82). Đặc tả:
 * docs/backend/essay-exams.md.
 * - F28 (SCRUM-164, đã làm): tạo, sửa, chốt bài, rubric, PDF phiếu, đọc trang và cắt vùng câu (page-reader).
 * - F29 (SCRUM-165): nhận ảnh trang, gom bài làm, gợi ý điểm bằng AI, nhật ký gọi AI.
 * - F30 (SCRUM-166): danh sách bài làm, duyệt, duyệt hàng loạt, công bố vào bảng điểm.
 */
@Injectable()
export class EssayExamsService {
  constructor(
    @Inject(ESSAY_EXAMS_REPOSITORY)
    private readonly repo: EssayExamsRepository,
    private readonly policy: EssayExamsPolicy,
    @Inject(ESSAY_SHEET_PDF)
    private readonly renderer: EssaySheetPdfRenderer,
    @Inject(ESSAY_PAGE_READER)
    private readonly reader: EssayPageReader,
    @Inject(PAPER_SHEET_IMAGE_STORE)
    private readonly images: PaperSheetImageStore,
    private readonly grading: EssayGradingQueue,
    private readonly clock: ClockService,
  ) {}

  /** GET /essay-exams — bài tôi tạo; lọc classId, status, q; mới tạo trước. */
  async list(
    user: AuthUser,
    query: EssayExamQueryDto,
  ): Promise<Paginated<EssayExamSummary>> {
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
    return paginate(items.map(toEssayExamSummary), total, query);
  }

  /**
   * POST /essay-exams — tạo bài tự luận cho một lớp (BR-TEA-15, RB-75).
   * Quy tắc: lớp tồn tại và chưa lưu trữ; người gọi là Giảng viên trong tổ chức của lớp và là chủ lớp; câu hợp lệ
   * theo validateQuestions; số trang tính bằng essayLayout.
   */
  async create(
    user: AuthUser,
    dto: CreateEssayExamDto,
  ): Promise<EssayExamDetail> {
    const classroom = await this.repo.findClassById(dto.classId);
    if (!classroom)
      throw new AppError('CLASS_NOT_FOUND', 'Không tìm thấy lớp.');
    this.policy.assertTeacherIn(user, classroom.orgId);
    this.policy.assertOwner(user, classroom);
    if (classroom.archivedAt)
      throw new AppError(
        'CLASS_ARCHIVED',
        'Lớp đã lưu trữ, không tạo bài mới được.',
      );
    const questions = this.validateQuestions(dto.questions);
    const exam = await this.repo.createExam({
      ownerId: user.id,
      classId: classroom.id,
      title: dto.title,
      pageCount: essayLayout(questions.map((q) => q.answerLines)).pageCount,
      questions,
    });
    return toEssayExamDetail(exam);
  }

  /** GET /essay-exams/{id} — chi tiết cho chủ bài, có đáp án mẫu, rubric và vùng trả lời từng câu. */
  async get(user: AuthUser, examId: string): Promise<EssayExamDetail> {
    return toEssayExamDetail(await this.findOwned(user, examId));
  }

  /**
   * PATCH /essay-exams/{id} (RB-75).
   * Quy tắc:
   * - Đã công bố: ESSAY_EXAM_PUBLISHED.
   * - NHÁP: sửa tên, câu (thay toàn bộ, tính lại số trang), bật tắt AI.
   * - ĐANG NHẬN BÀI: sửa tên, bật tắt AI, rubric và đáp án mẫu; số câu, nội dung câu, điểm tối đa, số dòng phải giữ
   *   nguyên, khác thì ESSAY_EXAM_LOCKED (phiếu đã in). F29 gợi ý lại các câu đã có điểm AI khi rubric đổi.
   */
  async update(
    user: AuthUser,
    examId: string,
    dto: UpdateEssayExamDto,
  ): Promise<EssayExamDetail> {
    const exam = await this.findOwned(user, examId);
    this.policy.assertNotPublished(exam);
    let questions: EssayQuestionData[] | undefined;
    if (dto.questions) {
      questions = this.validateQuestions(dto.questions);
      if (exam.status !== 'DRAFT' && !this.sameStructure(exam, questions))
        this.policy.assertDraft(exam);
    }
    const rubricChanged =
      exam.status === 'COLLECTING' &&
      questions !== undefined &&
      questions.some(
        (q, k) =>
          JSON.stringify(q.rubric) !==
            JSON.stringify(exam.questions[k]?.rubric) ||
          q.sampleAnswer !== exam.questions[k]?.sampleAnswer,
      );
    const updated = await this.repo.updateExam(exam.id, {
      title: dto.title,
      aiEnabled: dto.aiEnabled,
      ...(questions
        ? {
            questions,
            pageCount: essayLayout(questions.map((q) => q.answerLines))
              .pageCount,
          }
        : {}),
    });
    // Rubric hay đáp án mẫu đổi khi đang nhận bài: gợi ý lại các câu chưa duyệt (RB-75).
    if (rubricChanged)
      for (const scriptId of await this.repo.resetSuggestions(exam.id))
        this.grading.enqueue(scriptId);
    return toEssayExamDetail(updated);
  }

  /** DELETE /essay-exams/{id} — chỉ bài NHÁP chưa có trang nào. */
  async remove(user: AuthUser, examId: string): Promise<void> {
    const exam = await this.findOwned(user, examId);
    this.policy.assertDraft(exam);
    await this.repo.deleteExam(exam.id);
  }

  /** POST /essay-exams/{id}/lock — chốt đề, sang ĐANG NHẬN BÀI; gọi lại khi đã chốt thì trả bài như cũ. */
  async lock(user: AuthUser, examId: string): Promise<EssayExamDetail> {
    const exam = await this.findOwned(user, examId);
    this.policy.assertNotPublished(exam);
    if (exam.status === 'COLLECTING') return toEssayExamDetail(exam);
    const updated = await this.repo.updateExam(exam.id, {
      status: 'COLLECTING',
      lockedAt: this.clock.now(),
    });
    return toEssayExamDetail(updated);
  }

  /**
   * GET /essay-exams/{id}/pdf — phiếu tự luận (RB-76). kind=sheet: một bộ phiếu trống; kind=roster-sheets: mỗi sinh
   * viên trong danh sách lớp một bộ, in sẵn họ tên và MSSV trong QR. Bài NHÁP vẫn in được để xem thử.
   */
  async pdf(
    user: AuthUser,
    examId: string,
    query: EssayPdfQueryDto,
  ): Promise<{ filename: string; data: Buffer }> {
    const exam = await this.findOwned(user, examId);
    const students =
      query.kind === 'roster-sheets'
        ? (await this.repo.listRoster(exam.classId)).map((s) => ({
            name: s.name,
            studentId: s.studentId,
          }))
        : [];
    const data = await this.renderer.render({
      examId: exam.id,
      title: exam.title,
      className: exam.classroom.name,
      questions: exam.questions.map((q) => ({
        maxPoints: q.maxPoints,
        answerLines: q.answerLines,
      })),
      students,
    });
    return { filename: `phieu-tu-luan-${exam.id.slice(0, 8)}.pdf`, data };
  }

  // ---------- F29 (SCRUM-165): nhận ảnh trang và gợi ý điểm bằng AI ----------

  /**
   * POST /essay-exams/{id}/pages — nhận một ảnh trang (multipart `image`, `clientUploadId`).
   * Quy tắc:
   * - Chỉ chủ bài, bài ĐANG NHẬN BÀI (policy.assertCollecting). Ảnh JPEG/PNG tối đa 10 MB như phiếu trắc nghiệm.
   * - Có clientUploadId đã nhận thì trả trang cũ (như RB-73).
   * - reader.read(image, exam.id, regions): không thấy mốc góc thì ESSAY_PAGE_UNREADABLE, không lưu.
   * - Lưu ảnh trang ở kho riêng tư (RB-53); gom vào bài làm theo MSSV (tạo EssayScript nếu chưa có, khớp sinh viên
   *   trong danh sách lớp); thiếu QR, MSSV, trang của bài khác thì trang NEEDS_REVIEW (RB-77).
   * - Lưu ảnh vùng trả lời (crops) cho từng câu; đủ trang thì bài làm sang AI_PENDING và xếp hàng gợi ý (chạy nền).
   * - Gợi ý: grader.suggest với ảnh vùng trả lời, nội dung câu, đáp án mẫu, rubric (RB-80); ghi AiCall mỗi lần gọi
   *   (RB-81); độ tin cậy dưới ESSAY_LIMITS.confidenceThreshold hoặc lỗi thì needsManual (RB-79); chạm hạn mức chi
   *   phí thì dừng, AI_BUDGET_EXCEEDED, câu còn lại chuyển chấm tay; aiEnabled = false thì không gọi AI.
   */
  async uploadPage(
    user: AuthUser,
    examId: string,
    file: UploadedEssayPage | undefined,
    dto: UploadEssayPageDto,
  ): Promise<EssayPageReceipt> {
    const exam = await this.findOwned(user, examId);
    this.policy.assertCollecting(exam);
    if (
      !file ||
      !PAPER_LIMITS.imageTypes.includes(file.mimetype) ||
      file.size > PAPER_LIMITS.maxImageBytes
    )
      throw new AppError(
        'PAPER_SHEET_IMAGE_INVALID',
        'Gửi một ảnh JPEG hoặc PNG, tối đa 10 MB.',
      );
    const clientUploadId = dto.clientUploadId ?? null;
    if (clientUploadId) {
      const existing = await this.repo.findPageByClientUploadId(
        exam.id,
        clientUploadId,
      );
      if (existing) return this.receipt(existing);
    }

    const regions = essayLayout(
      exam.questions.map((q) => q.answerLines),
    ).regions;
    const read = await this.reader.read(file.buffer, exam.id, regions);
    const studentId = read.reading.studentId;
    const usable = studentId !== null && !read.issues.includes('WRONG_EXAM');

    let scriptId: string | null = null;
    if (usable) {
      const roster = await this.repo.listRoster(exam.classId);
      const accountId =
        roster.find((s) => s.studentId === studentId)?.accountId ?? null;
      scriptId = (
        await this.repo.findOrCreateScript(
          exam.id,
          studentId as string,
          accountId,
        )
      ).id;
    }
    const matched = scriptId !== null && read.reading.page !== null;

    const imagePath = await this.images.put(exam.id, file.buffer);
    let page: EssayPageRow;
    try {
      page = await this.repo.createPage({
        examId: exam.id,
        scriptId,
        pageNumber: read.reading.page,
        imagePath,
        qrPayload: read.reading.qrPayload,
        studentIdRead: studentId,
        status: matched ? 'MATCHED' : 'NEEDS_REVIEW',
        issues: read.issues,
        clientUploadId,
        scannedAt: this.clock.now(),
      });
    } catch (error) {
      // Hai lần gửi cùng mã song song: lần thua bỏ ảnh của mình, trả trang của lần thắng (như RB-73).
      if (!clientUploadId || (error as { code?: unknown })?.code !== 'P2002')
        throw error;
      await this.images.remove([imagePath]);
      const existing = await this.repo.findPageByClientUploadId(
        exam.id,
        clientUploadId,
      );
      if (!existing) throw error;
      return this.receipt(existing);
    }

    if (matched && scriptId) {
      for (const crop of read.crops) {
        const regionPath = await this.images.put(exam.id, crop.image);
        const old = await this.repo.upsertAnswerRegion(
          scriptId,
          crop.questionIndex,
          regionPath,
        );
        if (old) await this.images.remove([old]);
      }
      // Đủ mọi trang in thì xếp hàng gợi ý điểm (chạy nền, không chờ).
      if ((await this.repo.countMatchedPages(scriptId)) >= exam.pageCount) {
        await this.repo.setScriptStatus(scriptId, 'AI_PENDING');
        this.grading.enqueue(scriptId);
      }
    }
    return this.receipt(page);
  }

  private receipt(page: EssayPageRow): EssayPageReceipt {
    return {
      pageId: page.id,
      scriptId: page.scriptId,
      studentId: page.studentIdRead,
      page: page.pageNumber,
      status: page.status === 'MATCHED' ? 'MATCHED' : 'NEEDS_REVIEW',
    };
  }

  // ---------- F30 (SCRUM-166): duyệt và công bố ----------

  /** GET /essay-exams/{id}/scripts — bài làm của bài (lọc status), kèm số trang đã nhận và điểm đã duyệt. */
  async listScripts(
    user: AuthUser,
    examId: string,
  ): Promise<EssayScriptView[]> {
    throw new NotImplementedException(
      `TODO(SCRUM-166): danh sách bài làm của bài ${examId} cho ${user.id}`,
    );
  }

  /** GET /essay-scripts/{id} — từng câu: chữ AI chép, điểm gợi ý, độ tin cậy, URL ảnh vùng trả lời 10 phút (RB-53). */
  async getScript(
    user: AuthUser,
    scriptId: string,
  ): Promise<EssayScriptDetail> {
    throw new NotImplementedException(
      `TODO(SCRUM-166): bài làm ${scriptId} cho ${user.id}`,
    );
  }

  /**
   * PATCH /essay-scripts/{id} — sửa điểm từng tiêu chí (không vượt điểm tiêu chí), nhận xét; approve = true thì duyệt:
   * mọi câu phải có điểm chốt; ghi người duyệt, thời điểm, giữ điểm AI gợi ý để làm lịch sử (RB-78, RB-82).
   */
  async reviewScript(
    user: AuthUser,
    scriptId: string,
  ): Promise<EssayScriptDetail> {
    throw new NotImplementedException(
      `TODO(SCRUM-166): duyệt bài làm ${scriptId} bởi ${user.id}`,
    );
  }

  /** POST /essay-exams/{id}/approve-confident — duyệt hàng loạt bài mà mọi câu trên ngưỡng tin cậy (RB-79). */
  async approveConfident(
    user: AuthUser,
    examId: string,
  ): Promise<ApproveConfidentResponse> {
    throw new NotImplementedException(
      `TODO(SCRUM-166): duyệt hàng loạt bài ${examId} bởi ${user.id}`,
    );
  }

  /**
   * POST /essay-exams/{id}/publish — còn bài chưa duyệt thì ESSAY_SCRIPTS_NEED_REVIEW; công bố thì PUBLISHED, thêm cột
   * vào bảng điểm lớp theo thang 10 (RB-60, RB-82), hẹn xoá ảnh sau 30 ngày (RB-53).
   */
  async publish(user: AuthUser, examId: string): Promise<EssayExamDetail> {
    throw new NotImplementedException(
      `TODO(SCRUM-166): công bố bài ${examId} bởi ${user.id}`,
    );
  }

  // ---------- Hàm dùng chung ----------

  /**
   * Câu hợp lệ (RB-75): điểm tối đa và điểm tiêu chí theo bước 0,25; tổng điểm tiêu chí bằng điểm tối đa của câu.
   * Sai thì ESSAY_RUBRIC_INVALID kèm từng trường.
   */
  validateQuestions(questions: EssayQuestionDto[]): EssayQuestionData[] {
    const errors: { field: string; message: string }[] = [];
    questions.forEach((q, i) => {
      if (!isStep(q.maxPoints))
        errors.push({
          field: `questions[${i}].maxPoints`,
          message: 'Điểm tối đa theo bước 0,25.',
        });
      q.rubric.forEach((c, j) => {
        if (!isStep(c.points))
          errors.push({
            field: `questions[${i}].rubric[${j}].points`,
            message: 'Điểm tiêu chí theo bước 0,25.',
          });
      });
      const sum = q.rubric.reduce((s, c) => s + c.points, 0);
      if (Math.abs(sum - q.maxPoints) > 1e-9)
        errors.push({
          field: `questions[${i}].rubric`,
          message: `Tổng điểm các tiêu chí (${sum}) phải bằng điểm tối đa của câu (${q.maxPoints}).`,
        });
    });
    if (errors.length)
      throw new AppError('ESSAY_RUBRIC_INVALID', 'Rubric chưa hợp lệ.', errors);
    return questions.map((q) => ({
      text: q.text,
      maxPoints: q.maxPoints,
      sampleAnswer: q.sampleAnswer,
      rubric: q.rubric.map((c) => ({
        description: c.description,
        points: c.points,
      })),
      answerLines: q.answerLines,
    }));
  }

  /** Cùng số câu, nội dung, điểm tối đa, số dòng: chỉ rubric hoặc đáp án mẫu đổi. */
  private sameStructure(
    exam: EssayExamWithQuestions,
    next: EssayQuestionData[],
  ): boolean {
    return (
      exam.questions.length === next.length &&
      exam.questions.every(
        (q, i) =>
          q.text === next[i].text &&
          q.maxPoints === next[i].maxPoints &&
          q.answerLines === next[i].answerLines,
      )
    );
  }

  private async findOwned(
    user: AuthUser,
    examId: string,
  ): Promise<EssayExamWithQuestions> {
    const exam = await this.repo.findExamById(examId);
    if (!exam)
      throw new AppError('ESSAY_EXAM_NOT_FOUND', 'Không tìm thấy bài tự luận.');
    this.policy.assertOwner(user, exam);
    return exam;
  }
}
