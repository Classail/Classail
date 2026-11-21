import { Inject, Injectable, NotImplementedException } from '@nestjs/common';
import type {
  AnyQuestionSnapshot,
  Paginated,
  PaperExamDetail,
  PaperExamResults,
  PaperExamSummary,
  PublishPaperExamResponse,
} from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { paginate, toOrderBy, toSkipTake } from '../../common/http/paginated';
import { ClockService } from '../../infrastructure/clock/clock.service';
import type {
  CreatePaperExamDto,
  PaperExamQueryDto,
  PdfQueryDto,
  UpdatePaperAnswerKeyDto,
  UpdatePaperExamDto,
} from './paper-exams.dto';
import { toPaperExamDetail, toPaperExamSummary } from './paper-exams.mapper';
import { PAPER_EXAM_PDF, type PaperExamPdfRenderer } from './paper-exams.pdf';
import { PaperExamsPolicy } from './paper-exams.policy';
import {
  PAPER_EXAMS_REPOSITORY,
  type NewPaperExamVersion,
  type PaperExamsRepository,
  type PaperExamWithVersions,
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
  ) {}

  /**
   * GET /paper-exams — bài kiểm tra giấy tôi tạo (mẫu đã làm).
   * Quy tắc: chỉ bài của user.id; lọc classId, status; `q` tìm theo tên; sort createdAt, title (mặc định "-createdAt").
   */
  async list(
    user: AuthUser,
    query: PaperExamQueryDto,
  ): Promise<Paginated<PaperExamSummary>> {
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
   * - Lớp phải tồn tại (CLASS_NOT_FOUND), chưa lưu trữ (CLASS_ARCHIVED), người gọi là Giảng viên trong tổ chức
   *   của lớp (policy.assertTeacherIn) và là chủ lớp (NOT_OWNER).
   * - Quiz của người gọi (NOT_OWNER), đã xuất bản (QUIZ_NOT_PUBLISHED, RB-03).
   * - Chụp câu bằng toQuestionSnapshot (common/questions.ts); chỉ giữ dạng trong PAPER_QUESTION_TYPES, câu khác
   *   ghi vào excluded { quizIndex, type, text } (RB-47). Không còn câu nào: PAPER_EXAM_NO_QUESTIONS; nhiều hơn
   *   PAPER_LIMITS.capacity[layout]: PAPER_EXAM_TOO_MANY_QUESTIONS (gợi ý chọn bố cục lớn hơn).
   * - title mặc định là tên quiz; mã đề sinh bằng buildVersions; trạng thái DRAFT.
   */
  async create(
    user: AuthUser,
    dto: CreatePaperExamDto,
  ): Promise<PaperExamDetail> {
    throw new NotImplementedException(
      `TODO(SCRUM-156): tạo bài kiểm tra giấy từ quiz ${dto.quizId} cho lớp ${dto.classId}, ${dto.versionCount} mã đề, bố cục ${dto.layout} (người tạo ${user.id})`,
    );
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
    throw new NotImplementedException(
      `TODO(SCRUM-156): cập nhật bài ${exam.id} với ${JSON.stringify(dto)}`,
    );
  }

  /** POST /paper-exams/{id}/versions — trộn lại mọi mã đề (F21). Chỉ khi DRAFT (policy.assertDraft). */
  async regenerateVersions(
    user: AuthUser,
    examId: string,
  ): Promise<PaperExamDetail> {
    const exam = await this.findOwned(user, examId);
    throw new NotImplementedException(
      `TODO(SCRUM-156): sinh lại ${exam.versionCount} mã đề cho bài ${exam.id}`,
    );
  }

  /**
   * POST /paper-exams/{id}/lock — chốt đề trước khi in và quét (F21, RB-48).
   * Quy tắc: DRAFT → SCANNING, lockedAt = clock.now(); gọi lặp khi đã SCANNING trả cùng kết quả; PUBLISHED thì
   * PAPER_EXAM_PUBLISHED. Sau khi chốt không đổi mã đề nữa (phiếu đã in dựa vào mã đề).
   */
  async lock(user: AuthUser, examId: string): Promise<PaperExamDetail> {
    const exam = await this.findOwned(user, examId);
    throw new NotImplementedException(
      `TODO(SCRUM-156): chốt đề bài ${exam.id} lúc ${this.clock.now().toISOString()}`,
    );
  }

  /** DELETE /paper-exams/{id} — xoá bài chưa có phiếu (F21). Có phiếu thì PAPER_EXAM_LOCKED. Trả 204. */
  async remove(user: AuthUser, examId: string): Promise<void> {
    const exam = await this.findOwned(user, examId);
    throw new NotImplementedException(
      `TODO(SCRUM-156): xoá bài ${exam.id} (${exam._count.sheets} phiếu)`,
    );
  }

  /**
   * GET /paper-exams/{id}/pdf — PDF đề theo mã đề, phiếu trống hoặc phiếu in sẵn tên cả lớp (F21).
   * Quy tắc: kind = exam cần version thuộc bài (VALIDATION_FAILED nếu thiếu, NOT_FOUND nếu không có);
   * roster-sheets lấy repo.listRoster(classId); in được cả khi DRAFT (in thử) để kiểm tra bố cục.
   */
  async pdf(
    user: AuthUser,
    examId: string,
    query: PdfQueryDto,
  ): Promise<Buffer> {
    const exam = await this.findOwned(user, examId);
    throw new NotImplementedException(
      `TODO(SCRUM-156): PDF ${query.kind}${query.version ? ` mã ${query.version}` : ''} của bài ${exam.id} qua ${this.renderer.constructor.name}`,
    );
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
    throw new NotImplementedException(
      `TODO(SCRUM-156): ${versionCount} mã đề cho ${questions.length} câu (trộn câu ${shuffleQuestions}, trộn lựa chọn ${shuffleOptions})`,
    );
  }

  /**
   * PATCH /paper-exams/{id}/questions/{index} — sửa đáp án đúng của một câu rồi chấm lại mọi phiếu (F23, RB-52).
   * Quy tắc: policy.assertScanning; index ngoài khoảng thì NOT_FOUND; chỉ nhận trường đúng dạng câu (SINGLE_CHOICE:
   * correctIndex; MULTIPLE_CHOICE: correctIndexes ≥ 1; TRUE_FALSE: correct), sai thì VALIDATION_FAILED;
   * chấm lại bằng gradePaperSheet (@aquora/contracts) và repo.updateSheetResults trong cùng lượt.
   */
  async updateAnswerKey(
    user: AuthUser,
    examId: string,
    index: number,
    dto: UpdatePaperAnswerKeyDto,
  ): Promise<PaperExamDetail> {
    const exam = await this.findOwned(user, examId);
    throw new NotImplementedException(
      `TODO(SCRUM-158): sửa đáp án câu ${index} của bài ${exam.id} thành ${JSON.stringify(dto)} và chấm lại`,
    );
  }

  /**
   * GET /paper-exams/{id}/results — kết quả và thống kê từng câu (F23).
   * Quy tắc: chỉ phiếu CONFIRMED vào rows và thống kê; missingStudents là sinh viên trong listRoster chưa có phiếu
   * CONFIRMED; thống kê theo câu và lựa chọn gốc (toOriginalAnswers); averageGrade10 làm tròn 2 chữ số.
   */
  async results(user: AuthUser, examId: string): Promise<PaperExamResults> {
    const exam = await this.findOwned(user, examId);
    throw new NotImplementedException(
      `TODO(SCRUM-158): tổng hợp kết quả bài ${exam.id}`,
    );
  }

  /** GET /paper-exams/{id}/results.xlsx — xuất Excel: MSSV, họ tên, mã đề, số câu đúng, điểm thang 10 (F23). */
  async exportResults(user: AuthUser, examId: string): Promise<Buffer> {
    const exam = await this.findOwned(user, examId);
    throw new NotImplementedException(
      `TODO(SCRUM-158): xuất Excel kết quả bài ${exam.id}`,
    );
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
    throw new NotImplementedException(
      `TODO(SCRUM-158): công bố điểm bài ${exam.id} vào bảng điểm lớp ${exam.classId}`,
    );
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
    this.policy.assertOwner(user, exam);
    return exam;
  }
}
