import { Inject, Injectable } from '@nestjs/common';
import {
  ESSAY_LIMITS,
  PAPER_LIMITS,
  essayLayout,
  type ApproveConfidentResponse,
  type EssayCriterion,
  type EssayCriterionScore,
  type EssayExamDetail,
  type EssayExamSummary,
  type EssayPageIssue,
  type EssayPageReceipt,
  type EssayPageView,
  type EssayScriptDetail,
  type EssayScriptView,
  type MyEssayResult,
  type Paginated,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { paginate, toOrderBy, toSkipTake } from '../../common/http/paginated';
import type {
  EssayAnswer,
  EssayPage,
  EssayQuestion,
} from '../../generated/prisma/client';
import { ClockService } from '../../infrastructure/clock/clock.service';
import {
  PAPER_SHEET_IMAGE_STORE,
  type PaperSheetImageStore,
} from '../paper-exams/paper-exams.image-store';
import { PlansService } from '../platform-system/plans.service';
import type {
  CreateEssayExamDto,
  EssayExamQueryDto,
  EssayPageQueryDto,
  EssayPdfQueryDto,
  EssayQuestionDto,
  ResolveEssayPageDto,
  ReviewEssayScriptDto,
  UpdateEssayExamDto,
  UploadEssayPageDto,
} from './essay-exams.dto';
import { EssayGradingQueue } from './essay-exams.grading';
import {
  sumScores,
  toEssayAnswerViews,
  toEssayExamDetail,
  toEssayExamSummary,
  toEssayPageView,
  toEssayScriptView,
  toGrade10,
  toMyEssayResult,
} from './essay-exams.mapper';
import {
  ESSAY_PAGE_READER,
  type EssayAnswerCrop,
  type EssayPageReader,
} from './essay-exams.page-reader';
import { ESSAY_SHEET_PDF, type EssaySheetPdfRenderer } from './essay-exams.pdf';
import { EssayExamsPolicy } from './essay-exams.policy';
import {
  ESSAY_EXAMS_REPOSITORY,
  type EssayExamsRepository,
  type EssayExamWithQuestions,
  type EssayFinalAnswer,
  type EssayQuestionData,
  type EssayScriptFull,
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

/** Bộ điểm đủ mọi tiêu chí của rubric, mỗi tiêu chí một lần, không vượt điểm tiêu chí. */
const fitsRubric = (
  scores: readonly EssayCriterionScore[],
  rubric: readonly EssayCriterion[],
) =>
  scores.length === rubric.length &&
  rubric.every((c, i) => {
    const s = scores.filter((x) => x.criterion === i);
    return s.length === 1 && s[0].points >= 0 && s[0].points <= c.points + 1e-9;
  });

const isStep = (n: number) =>
  Math.abs(
    n / ESSAY_LIMITS.pointsStep - Math.round(n / ESSAY_LIMITS.pointsStep),
  ) < 1e-9;

/**
 * Use case của bài tự luận trên giấy (E13, BRD v0.9 BR-17, BR-TEA-15, RB-75 đến RB-82). Đặc tả:
 * docs/backend/essay-exams.md.
 * - F28 (SCRUM-164, đã làm): tạo, sửa, chốt bài, rubric, PDF phiếu, đọc trang và cắt vùng câu (page-reader).
 * - F29 (SCRUM-165): nhận ảnh trang, gom bài làm, gợi ý điểm bằng AI, nhật ký gọi AI.
 * - F30 (SCRUM-166): danh sách bài làm, duyệt, duyệt hàng loạt, xử lý trang chờ, công bố, kết quả của sinh viên.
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
    private readonly plans: PlansService,
  ) {}

  /** GET /essay-exams — mọi tài khoản thường (RB-46); bài tôi tạo; lọc classId, status, q; mới tạo trước. */
  async list(
    user: AuthUser,
    query: EssayExamQueryDto,
  ): Promise<Paginated<EssayExamSummary>> {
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
    return paginate(items.map(toEssayExamSummary), total, query);
  }

  /**
   * POST /essay-exams — tạo bài tự luận cho một lớp (BR-TEA-15, RB-75).
   * Quy tắc: lớp tồn tại và chưa lưu trữ; người gọi là chủ lớp; câu hợp lệ
   * theo validateQuestions; số trang tính bằng essayLayout.
   * Gói của chỗ chứa lớp có PAPER_EXAMS, không thì PLAN_FEATURE_REQUIRED (RB-134); bài đã tạo vẫn chấm được khi gói hết hạn.
   */
  async create(
    user: AuthUser,
    dto: CreateEssayExamDto,
  ): Promise<EssayExamDetail> {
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
   *   nguyên, khác thì ESSAY_EXAM_LOCKED (phiếu đã in). Rubric đổi điểm tiêu chí thì xoá điểm chốt câu đó ở mọi bài làm
   *   (bài đã duyệt về chờ duyệt); rubric hay đáp án mẫu đổi thì gợi ý lại các câu chưa có điểm chốt.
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
    // Điểm tiêu chí đổi (số tiêu chí hay điểm từng tiêu chí): điểm chốt theo rubric cũ không còn đúng, xoá ở mọi bài
    // làm chưa công bố, kể cả bài đã duyệt (RB-75, RB-78). Chỉ đổi mô tả thì giữ điểm chốt.
    if (exam.status === 'COLLECTING' && questions) {
      const changed = questions.flatMap((q, k) => {
        const before = exam.questions[k]?.rubric as unknown as
          EssayCriterion[] | undefined;
        const same =
          before?.length === q.rubric.length &&
          before.every((c, i) => c.points === q.rubric[i].points);
        return same ? [] : [k];
      });
      if (changed.length) await this.repo.resetFinalScores(exam.id, changed);
    }
    // Rubric hay đáp án mẫu đổi khi đang nhận bài: gợi ý lại các câu chưa có điểm chốt (RB-75).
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
   * - Lưu ảnh trang ở kho riêng tư (RB-53); gom vào bài làm theo MSSV (tạo EssayScript nếu chưa có) chỉ khi MSSV có
   *   trong danh sách lớp, ô MSSV không mờ và bài làm chưa duyệt. Thiếu QR, MSSV, trang của bài khác, MSSV ngoài lớp
   *   (`NOT_IN_ROSTER`), ô MSSV mờ, bài làm đã duyệt (`SCRIPT_APPROVED`) thì trang NEEDS_REVIEW (RB-77).
   * - Lưu ảnh vùng trả lời (crops) cho từng câu; đủ trang thì bài làm sang AI_PENDING và xếp hàng gợi ý (chạy nền).
   * - Gợi ý: grader.suggest với ảnh vùng trả lời, nội dung câu, đáp án mẫu, rubric (RB-80); ghi AiCall mỗi lần gọi
   *   (RB-81); độ tin cậy dưới ESSAY_LIMITS.confidenceThreshold hoặc lỗi thì needsManual (RB-79); chạm hạn mức chi
   *   phí thì dừng, báo chủ bài, câu còn lại chuyển chấm tay (lý do BUDGET); aiEnabled = false thì không gọi AI.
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

    const read = await this.reader.read(
      file.buffer,
      exam.id,
      this.regionsOf(exam),
    );
    const studentId = read.reading.studentId;
    const issues: EssayPageIssue[] = [...read.issues];

    // Chỉ gom khi biết số trang (QR đọc được) và MSSV đáng tin (QR hoặc ô tô rõ), có trong danh sách lớp, bài làm chưa
    // duyệt; còn lại trang chờ giảng viên xử lý, không tạo bài làm (bài làm rỗng chặn công bố), không đụng ảnh của bài
    // khác (RB-76, RB-77).
    let scriptId: string | null = null;
    if (
      studentId !== null &&
      read.reading.page !== null &&
      !issues.includes('WRONG_EXAM') &&
      !issues.includes('LOW_CONFIDENCE')
    ) {
      const roster = await this.repo.listRoster(exam.classId);
      const student = roster.find((s) => s.studentId === studentId);
      if (!student) issues.push('NOT_IN_ROSTER');
      else {
        const script = await this.repo.findOrCreateScript(
          exam.id,
          studentId,
          student.accountId,
        );
        if (script.status === 'APPROVED') issues.push('SCRIPT_APPROVED');
        else scriptId = script.id;
      }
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
        issues,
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

    if (matched && scriptId) await this.attachCrops(exam, scriptId, read.crops);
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

  /** GET /essay-exams/{id}/scripts — bài làm của bài theo MSSV, kèm số trang đã nhận và điểm đã duyệt. */
  async listScripts(
    user: AuthUser,
    examId: string,
  ): Promise<EssayScriptView[]> {
    const exam = await this.findOwned(user, examId);
    const [rows, roster] = await Promise.all([
      this.repo.listScripts(exam.id),
      this.repo.listRoster(exam.classId),
    ]);
    const names = new Map(roster.map((r) => [r.studentId, r.name]));
    return rows.map((r) =>
      toEssayScriptView(r, names.get(r.studentId) ?? null),
    );
  }

  /** GET /essay-scripts/{id} — từng câu: chữ AI chép, điểm gợi ý, độ tin cậy, URL ảnh vùng trả lời 10 phút (RB-53). */
  async getScript(
    user: AuthUser,
    scriptId: string,
  ): Promise<EssayScriptDetail> {
    const script = await this.findOwnedScript(user, scriptId);
    let rosterName: string | null = null;
    if (!script.account) {
      const roster = await this.repo.listRoster(script.exam.classId);
      rosterName =
        roster.find((r) => r.studentId === script.studentId)?.name ?? null;
    }
    const answers = toEssayAnswerViews(script);
    const answerImageUrls = await Promise.all(
      script.exam.questions.map(async (q) => {
        const path = script.answers.find(
          (a) => a.questionIndex === q.position,
        )?.regionPath;
        return path ? (await this.images.signedUrl(path)).url : null;
      }),
    );
    return {
      ...toEssayScriptView(script, rosterName),
      answers,
      answerImageUrls,
    };
  }

  /**
   * PATCH /essay-scripts/{id} — sửa điểm từng tiêu chí (đủ mọi tiêu chí của câu, không vượt điểm tiêu chí, bước 0,25),
   * nhận xét; approve = true thì duyệt.
   * Quy tắc:
   * - Bài đã công bố thì ESSAY_EXAM_PUBLISHED; bài làm đang chờ AI gợi ý thì ESSAY_SCRIPT_NOT_READY.
   * - Duyệt: câu chưa có điểm chốt lấy điểm AI gợi ý; câu "Cần chấm tay" chưa có điểm chốt thì ESSAY_SCORES_INVALID
   *   (RB-79). Ghi người duyệt, thời điểm, điểm thang 10; giữ điểm AI gợi ý làm lịch sử (RB-78, RB-82).
   * - Sửa điểm bài đã duyệt mà không duyệt lại thì bài quay về chờ duyệt.
   */
  async reviewScript(
    user: AuthUser,
    scriptId: string,
    dto: ReviewEssayScriptDto,
  ): Promise<EssayScriptDetail> {
    const script = await this.findOwnedScript(user, scriptId);
    this.policy.assertCollecting(script.exam);
    if (script.status === 'AI_PENDING')
      throw new AppError(
        'ESSAY_SCRIPT_NOT_READY',
        'AI đang gợi ý điểm cho bài này. Chờ gợi ý xong rồi duyệt.',
      );
    const questions = script.exam.questions;
    const edits = this.validateReview(questions, dto.answers ?? []);
    if (!edits.length && !dto.approve) return this.getScript(user, scriptId);

    const answers: EssayFinalAnswer[] = [...edits];
    let approval: { grade10: number } | null = null;
    if (dto.approve) {
      const missing: { field: string; message: string }[] = [];
      let points = 0;
      for (const q of questions) {
        const edited = edits.find((e) => e.questionIndex === q.position);
        const final = edited
          ? edited.finalScores
          : this.acceptedScores(q, script.answers, false);
        if (!final) {
          missing.push({
            field: `answers[${q.position}]`,
            message: `Câu ${q.position + 1} cần chấm tay trước khi duyệt.`,
          });
          continue;
        }
        points += sumScores(final);
        const saved = script.answers.find(
          (a) => a.questionIndex === q.position,
        );
        if (!edited && !Array.isArray(saved?.finalScores))
          answers.push({
            questionIndex: q.position,
            finalScores: final,
            finalComment: saved?.aiComment ?? null,
          });
      }
      if (missing.length)
        throw new AppError(
          'ESSAY_SCORES_INVALID',
          'Còn câu chưa có điểm.',
          missing,
        );
      approval = { grade10: toGrade10(points, this.totalPoints(questions)) };
    }

    await this.repo.saveReview(script.id, {
      answers,
      reviewerId: user.id,
      at: this.clock.now(),
      status: approval
        ? 'APPROVED'
        : script.status === 'APPROVED'
          ? 'NEEDS_REVIEW'
          : script.status,
      approval,
    });
    return this.getScript(user, scriptId);
  }

  /**
   * POST /essay-exams/{id}/approve-confident — duyệt hàng loạt bài chờ duyệt mà mọi câu có gợi ý AI, không "Cần chấm
   * tay" và độ tin cậy từ ngưỡng trở lên (RB-79). Câu giảng viên đã sửa giữ điểm đã sửa.
   */
  async approveConfident(
    user: AuthUser,
    examId: string,
  ): Promise<ApproveConfidentResponse> {
    const exam = await this.findOwned(user, examId);
    this.policy.assertCollecting(exam);
    const scripts = await this.repo.listScriptsForApproval(exam.id);
    const total = this.totalPoints(exam.questions);
    let approvedCount = 0;
    for (const script of scripts) {
      const finals = exam.questions.map((q) => ({
        q,
        scores: this.acceptedScores(q, script.answers, true),
      }));
      if (finals.some((f) => !f.scores)) continue;
      const answers: EssayFinalAnswer[] = [];
      let points = 0;
      for (const { q, scores } of finals) {
        const s = scores as EssayCriterionScore[];
        points += sumScores(s);
        const saved = script.answers.find(
          (a) => a.questionIndex === q.position,
        );
        if (!Array.isArray(saved?.finalScores))
          answers.push({
            questionIndex: q.position,
            finalScores: s,
            finalComment: saved?.aiComment ?? null,
          });
      }
      await this.repo.saveReview(script.id, {
        answers,
        reviewerId: user.id,
        at: this.clock.now(),
        status: 'APPROVED',
        approval: { grade10: toGrade10(points, total) },
      });
      approvedCount++;
    }
    return { approvedCount, skippedCount: scripts.length - approvedCount };
  }

  /**
   * POST /essay-exams/{id}/publish — chưa có bài làm, còn bài chưa duyệt hoặc còn trang chờ xử lý thì
   * ESSAY_SCRIPTS_NEED_REVIEW; công bố thì PUBLISHED, bảng điểm lớp có thêm cột theo thang 10 (RB-60, RB-82), ảnh xoá
   * sau ESSAY_LIMITS.imageRetentionDays ngày (RB-53, EssayGradingQueue.purgeExpiredImages).
   */
  async publish(user: AuthUser, examId: string): Promise<EssayExamDetail> {
    const exam = await this.findOwned(user, examId);
    this.policy.assertCollecting(exam);
    if (exam._count.scripts === 0)
      throw new AppError(
        'ESSAY_SCRIPTS_NEED_REVIEW',
        'Chưa có bài làm nào để công bố.',
      );
    const pending = await this.repo.countPending(exam.id);
    if (pending.scripts > 0 || pending.pages > 0) {
      const parts = [
        pending.scripts > 0 ? `${pending.scripts} bài làm chưa duyệt` : null,
        pending.pages > 0 ? `${pending.pages} trang chờ xử lý` : null,
      ].filter(Boolean);
      throw new AppError(
        'ESSAY_SCRIPTS_NEED_REVIEW',
        `Còn ${parts.join(' và ')}. Xử lý hết rồi công bố.`,
      );
    }
    const updated = await this.repo.updateExam(exam.id, {
      status: 'PUBLISHED',
      publishedAt: this.clock.now(),
    });
    return toEssayExamDetail(updated);
  }

  /** GET /essay-exams/{id}/pages — trang ảnh đã nhận (lọc status), kèm URL ảnh 10 phút khi ảnh còn (RB-53, RB-77). */
  async listPages(
    user: AuthUser,
    examId: string,
    query: EssayPageQueryDto,
  ): Promise<EssayPageView[]> {
    const exam = await this.findOwned(user, examId);
    const pages = await this.repo.listPages(exam.id, query.status);
    return Promise.all(
      pages.map(async (p) =>
        toEssayPageView(
          p,
          exam.imagesPurgedAt
            ? null
            : (await this.images.signedUrl(p.imagePath)).url,
        ),
      ),
    );
  }

  /**
   * PATCH /essay-pages/{id} — xử lý trang chờ (RB-77).
   * Quy tắc:
   * - Chỉ chủ bài, bài đang nhận bài. Trang đã khớp (MATCHED) cũng chuyển hay bỏ được (gom nhầm sinh viên): gỡ vùng
   *   trả lời khỏi bài làm cũ, bài cũ rỗng thì xoá; bài làm cũ đã duyệt thì ESSAY_SCRIPT_NOT_READY.
   * - reject = true: bỏ trang (REJECTED), không gom vào bài làm nào.
   * - Gán: MSSV phải có trong danh sách lớp, số trang từ 1 đến số trang in; bài làm của MSSV đã duyệt thì
   *   ESSAY_SCRIPT_NOT_READY. Cắt vùng câu theo số trang đã gán như trang đọc được; đủ trang thì xếp hàng gợi ý.
   */
  async resolvePage(
    user: AuthUser,
    pageId: string,
    dto: ResolveEssayPageDto,
  ): Promise<EssayPageView> {
    const page = await this.repo.findPageById(pageId);
    if (!page)
      throw new AppError('ESSAY_PAGE_NOT_FOUND', 'Không tìm thấy trang ảnh.');
    const exam = page.exam;
    this.policy.assertRegular(user, exam.classroom.orgId);
    this.policy.assertOwner(user, exam);
    this.policy.assertCollecting(exam);
    // Trang đang gắn bài làm thì chuyển hay bỏ phải gỡ khỏi bài đó: trang đã khớp (có thể gom nhầm sinh viên) gỡ cả
    // vùng trả lời; trang chờ còn giữ scriptId (dữ liệu cũ, chưa có số trang) chỉ gỡ liên kết để bài làm rỗng không
    // chặn công bố. Trang đã khớp của bài làm đã duyệt thì không chuyển được.
    const attached = page.scriptId
      ? {
          scriptId: page.scriptId,
          pageNumber: page.status === 'MATCHED' ? page.pageNumber : null,
        }
      : null;
    if (attached?.pageNumber !== null && attached) {
      const owner = await this.repo.findScriptById(attached.scriptId);
      if (owner?.status === 'APPROVED')
        throw new AppError(
          'ESSAY_SCRIPT_NOT_READY',
          'Trang thuộc bài làm đã duyệt. Sửa điểm để bỏ duyệt trước khi chuyển hay bỏ trang.',
        );
    }

    if (dto.reject) {
      const rejected = await this.repo.updatePage(page.id, {
        scriptId: null,
        pageNumber: page.pageNumber,
        studentIdRead: page.studentIdRead,
        status: 'REJECTED',
      });
      if (attached) await this.detachPage(exam, attached);
      return this.pageView(rejected, exam);
    }

    const errors: { field: string; message: string }[] = [];
    const roster = await this.repo.listRoster(exam.classId);
    const student = dto.studentId
      ? roster.find((r) => r.studentId === dto.studentId)
      : undefined;
    if (!dto.studentId)
      errors.push({ field: 'studentId', message: 'Nhập MSSV của trang này.' });
    else if (!student)
      errors.push({
        field: 'studentId',
        message: 'MSSV không có trong danh sách lớp.',
      });
    if (!dto.page || dto.page > exam.pageCount)
      errors.push({
        field: 'page',
        message: `Số trang từ 1 đến ${exam.pageCount}.`,
      });
    if (errors.length)
      throw new AppError('VALIDATION_FAILED', 'Chưa gán được trang.', errors);

    const studentId = dto.studentId as string;
    const pageNumber = dto.page as number;
    const script = await this.repo.findOrCreateScript(
      exam.id,
      studentId,
      student?.accountId ?? null,
    );
    if (script.status === 'APPROVED')
      throw new AppError(
        'ESSAY_SCRIPT_NOT_READY',
        'Bài làm của sinh viên này đã duyệt. Sửa điểm để bỏ duyệt trước khi thêm trang.',
      );
    const read = await this.reader.read(
      await this.images.get(page.imagePath),
      exam.id,
      this.regionsOf(exam),
      pageNumber,
    );
    const updated = await this.repo.updatePage(page.id, {
      scriptId: script.id,
      pageNumber,
      studentIdRead: studentId,
      status: 'MATCHED',
    });
    if (
      attached &&
      (attached.scriptId !== script.id || attached.pageNumber !== pageNumber)
    )
      await this.detachPage(exam, attached);
    await this.attachCrops(exam, script.id, read.crops);
    return this.pageView(updated, exam);
  }

  /**
   * Gỡ một trang khỏi bài làm cũ (trang bị chuyển hay bỏ). Bài còn một ảnh khác đã khớp cùng số trang (chụp lại) thì
   * cắt lại vùng trả lời từ ảnh đó (gợi ý cũ bỏ, chấm lại); không còn thì gỡ ảnh vùng trả lời và gợi ý của các câu trên
   * trang đó. Rồi xoá bài làm nếu không còn trang và chưa có điểm chốt, còn thiếu trang thì về INCOMPLETE. `pageNumber`
   * null: trang chờ chỉ gắn liên kết, không có vùng trả lời nào để gỡ.
   */
  private async detachPage(
    exam: EssayExamWithQuestions,
    from: { scriptId: string; pageNumber: number | null },
  ): Promise<void> {
    if (from.pageNumber !== null) {
      const remaining = await this.repo.findMatchedPage(
        from.scriptId,
        from.pageNumber,
      );
      if (remaining) {
        const read = await this.reader.read(
          await this.images.get(remaining.imagePath),
          exam.id,
          this.regionsOf(exam),
          from.pageNumber,
        );
        await this.attachCrops(exam, from.scriptId, read.crops);
        return;
      }
      const questionIndexes = this.regionsOf(exam)
        .filter((r) => r.page === from.pageNumber)
        .map((r) => r.questionIndex);
      const old = await this.repo.clearAnswerRegions(
        from.scriptId,
        questionIndexes,
      );
      if (old.length) await this.images.remove(old);
    }
    if (await this.repo.deleteScriptIfEmpty(from.scriptId)) return;
    if (
      from.pageNumber !== null &&
      (await this.repo.countMatchedPages(from.scriptId)) < exam.pageCount
    )
      await this.repo.setScriptStatus(from.scriptId, 'INCOMPLETE');
  }

  /**
   * GET /essay-exams/{id}/my-result — điểm và nhận xét đã duyệt của tôi (RB-78, AC-27).
   * Quy tắc: bài chưa công bố thì ESSAY_EXAM_NOT_FOUND (không lộ bài đang chấm); tôi không có bài làm đã duyệt trong
   * bài thì ESSAY_SCRIPT_NOT_FOUND. Không trả độ tin cậy, điểm AI gợi ý hay chữ AI chép.
   */
  async myResult(user: AuthUser, examId: string): Promise<MyEssayResult> {
    const exam = await this.repo.findExamById(examId);
    if (!exam || exam.status !== 'PUBLISHED')
      throw new AppError('ESSAY_EXAM_NOT_FOUND', 'Không tìm thấy bài tự luận.');
    const script = await this.repo.findScriptByAccount(exam.id, user.id);
    if (!script || script.status !== 'APPROVED')
      throw new AppError(
        'ESSAY_SCRIPT_NOT_FOUND',
        'Bạn chưa có điểm bài tự luận này.',
      );
    return toMyEssayResult(script);
  }

  /**
   * Điểm từng câu sẽ chốt khi duyệt: điểm giảng viên đã sửa, nếu không thì điểm AI gợi ý khi câu không "Cần chấm tay".
   * `confidentOnly` (duyệt hàng loạt): mọi câu phải có gợi ý AI trên ngưỡng, kể cả câu đã sửa (RB-79).
   */
  private acceptedScores(
    q: EssayQuestion,
    answers: EssayAnswer[],
    confidentOnly: boolean,
  ): EssayCriterionScore[] | null {
    const a = answers.find((x) => x.questionIndex === q.position);
    if (!a) return null;
    const confident =
      !a.needsManual &&
      Array.isArray(a.aiScores) &&
      (a.aiConfidence ?? 0) >= ESSAY_LIMITS.confidenceThreshold;
    if (confidentOnly && !confident) return null;
    const rubric = q.rubric as unknown as EssayCriterion[];
    if (Array.isArray(a.finalScores)) {
      const final = a.finalScores as unknown as EssayCriterionScore[];
      // Điểm chốt theo rubric cũ (khác số tiêu chí hay vượt điểm tiêu chí) không dùng được: phải chấm lại.
      return fitsRubric(final, rubric) ? final : null;
    }
    if (a.needsManual || !Array.isArray(a.aiScores)) return null;
    return a.aiScores as unknown as EssayCriterionScore[];
  }

  /** Kiểm tra điểm giảng viên nhập; sai thì ESSAY_SCORES_INVALID kèm từng trường. */
  private validateReview(
    questions: EssayQuestion[],
    answers: ReviewEssayScriptDto['answers'] & object,
  ): EssayFinalAnswer[] {
    const errors: { field: string; message: string }[] = [];
    const seen = new Set<number>();
    answers.forEach((a, i) => {
      const q = questions.find((x) => x.position === a.questionIndex);
      if (!q || seen.has(a.questionIndex)) {
        errors.push({
          field: `answers[${i}].questionIndex`,
          message: q ? 'Câu bị lặp.' : 'Không có câu này trong bài.',
        });
        return;
      }
      seen.add(a.questionIndex);
      const rubric = q.rubric as unknown as EssayCriterion[];
      const given = new Map(a.scores.map((s) => [s.criterion, s.points]));
      if (given.size !== a.scores.length || given.size !== rubric.length)
        errors.push({
          field: `answers[${i}].scores`,
          message: `Chấm đủ ${rubric.length} tiêu chí của câu ${q.position + 1}, mỗi tiêu chí một lần.`,
        });
      a.scores.forEach((s, j) => {
        const c = rubric[s.criterion];
        if (!c)
          errors.push({
            field: `answers[${i}].scores[${j}].criterion`,
            message: 'Không có tiêu chí này.',
          });
        else if (s.points > c.points + 1e-9 || !isStep(s.points))
          errors.push({
            field: `answers[${i}].scores[${j}].points`,
            message: `Điểm từ 0 đến ${c.points}, theo bước 0,25.`,
          });
      });
    });
    if (errors.length)
      throw new AppError('ESSAY_SCORES_INVALID', 'Điểm chưa hợp lệ.', errors);
    return answers.map((a) => ({
      questionIndex: a.questionIndex,
      finalScores: [...a.scores]
        .sort((x, y) => x.criterion - y.criterion)
        .map((s) => ({ criterion: s.criterion, points: s.points })),
      finalComment: a.comment ? a.comment : null,
    }));
  }

  private totalPoints(questions: EssayQuestion[]): number {
    return questions.reduce((sum, q) => sum + q.maxPoints, 0);
  }

  private regionsOf(exam: EssayExamWithQuestions) {
    return essayLayout(exam.questions.map((q) => q.answerLines)).regions;
  }

  private async pageView(
    page: EssayPage,
    exam: EssayExamWithQuestions,
  ): Promise<EssayPageView> {
    return toEssayPageView(
      page,
      exam.imagesPurgedAt
        ? null
        : (await this.images.signedUrl(page.imagePath)).url,
    );
  }

  /** Lưu ảnh vùng trả lời từng câu của trang; bài làm đủ trang thì xếp hàng gợi ý điểm (chạy nền, không chờ). */
  private async attachCrops(
    exam: EssayExamWithQuestions,
    scriptId: string,
    crops: EssayAnswerCrop[],
  ): Promise<void> {
    for (const crop of crops) {
      const regionPath = await this.images.put(exam.id, crop.image);
      const old = await this.repo.upsertAnswerRegion(
        scriptId,
        crop.questionIndex,
        regionPath,
      );
      if (old) await this.images.remove([old]);
    }
    if ((await this.repo.countMatchedPages(scriptId)) >= exam.pageCount) {
      await this.repo.setScriptStatus(scriptId, 'AI_PENDING');
      this.grading.enqueue(scriptId);
    }
  }

  private async findOwnedScript(
    user: AuthUser,
    scriptId: string,
  ): Promise<EssayScriptFull> {
    const script = await this.repo.findScriptById(scriptId);
    if (!script)
      throw new AppError('ESSAY_SCRIPT_NOT_FOUND', 'Không tìm thấy bài làm.');
    this.policy.assertRegular(user, script.exam.classroom.orgId);
    this.policy.assertOwner(user, script.exam);
    return script;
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
    this.policy.assertRegular(user, exam.classroom.orgId);
    this.policy.assertOwner(user, exam);
    return exam;
  }
}
