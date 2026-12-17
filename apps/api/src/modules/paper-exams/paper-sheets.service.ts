import { createHash } from 'node:crypto';
import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import {
  PAPER_LIMITS,
  PAPER_SHEET_IMAGE_RETENTION_DAYS,
  PAPER_SHEET_SPEC_VERSION,
  gradePaperSheet,
  parsePaperSheetQr,
  questionTypeOf,
  toOriginalAnswers,
  type AnyQuestionSnapshot,
  type Paginated,
  type PaperPdfPageResult,
  type PaperRecognition,
  type PaperSheetDetail,
  type PaperSheetIssue,
  type PaperSheetSource,
  type PaperSheetStatus,
  type PaperSheetView,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { paginate, toOrderBy, toSkipTake } from '../../common/http/paginated';
import type { PaperExamVersion, Prisma } from '../../generated/prisma/client';
import { ClockService } from '../../infrastructure/clock/clock.service';
import type {
  PaperSheetQueryDto,
  UpdatePaperSheetDto,
  UploadedSheetFile,
  UploadPaperSheetDto,
} from './paper-exams.dto';
import {
  PAPER_SHEET_IMAGE_STORE,
  type PaperSheetImageStore,
} from './paper-exams.image-store';
import { toPaperSheetDetail, toPaperSheetView } from './paper-exams.mapper';
import { PaperExamsPolicy } from './paper-exams.policy';
import {
  isAmbiguous,
  SHEET_RECOGNIZER,
  type SheetRecognizer,
} from './paper-exams.recognizer';
import {
  PAPER_EXAMS_REPOSITORY,
  type PaperExamsRepository,
  type PaperExamWithVersions,
  type PaperSheetWithExam,
} from './paper-exams.repository';
import { extractScannedPages } from './paper-exams.scan-pdf';

/** Số ô có nghĩa của một câu trên phiếu: Đúng/Sai 2 ô (A Đúng, B Sai), trắc nghiệm 4 ô. */
export function optionCountOf(
  question: AnyQuestionSnapshot | undefined,
): number {
  if (!question) return PAPER_LIMITS.bubblesPerQuestion;
  return questionTypeOf(question) === 'TRUE_FALSE' ? 2 : 4;
}

/** Dữ liệu đầu vào để đánh giá một phiếu: từ ảnh (upload) hoặc từ giảng viên sửa (update). */
interface SheetInput {
  studentId: string | null;
  versionCode: string | null;
  /** Ô đã tô theo vị trí in, chưa lọc theo số lựa chọn. */
  marks: number[][];
  /** Độ đậm từng ô: có thì tính ô mờ (LOW_CONFIDENCE); giảng viên tự sửa ô thì bỏ. */
  fill: number[][] | null;
  qrPayload: string | null;
  /** Lý do có sẵn từ phần nhận dạng (MSSV, mã đề không đọc được, chữ số mờ). */
  recognitionIssues: PaperSheetIssue[];
}

interface SheetEvaluation {
  studentId: string | null;
  accountId: string | null;
  version: PaperExamVersion | null;
  marks: number[][];
  issues: PaperSheetIssue[];
  result: ReturnType<typeof gradePaperSheet> | null;
}

/**
 * Use case của phiếu đã quét (F22, SCRUM-157; BRD v0.7 RB-49, RB-50, RB-53). Đặc tả: docs/backend/paper-exams.md
 * mục 4. Ảnh vào từ app giảng viên (chụp) hoặc web (tải lên); nhận dạng bằng SheetRecognizer, lưu ảnh bằng
 * PaperSheetImageStore, chấm bằng gradePaperSheet của @classail/contracts.
 */
/** Chu kỳ dọn ảnh phiếu của bài đã công bố quá hạn giữ ảnh (RB-53). */
const PURGE_INTERVAL_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class PaperSheetsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PaperSheetsService.name);
  private purgeTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    @Inject(PAPER_EXAMS_REPOSITORY)
    private readonly repo: PaperExamsRepository,
    private readonly policy: PaperExamsPolicy,
    @Inject(SHEET_RECOGNIZER)
    private readonly recognizer: SheetRecognizer,
    @Inject(PAPER_SHEET_IMAGE_STORE)
    private readonly images: PaperSheetImageStore,
    private readonly clock: ClockService,
  ) {}

  /** Dọn ảnh khi API khởi động và mỗi 6 giờ; lỗi (chưa nối database khi chạy dev) không chặn API. */
  async onModuleInit(): Promise<void> {
    const purge = () =>
      this.purgeExpiredImages().catch((error) =>
        this.logger.warn(`Không dọn được ảnh phiếu: ${String(error)}`),
      );
    await purge();
    this.purgeTimer = setInterval(() => void purge(), PURGE_INTERVAL_MS);
    this.purgeTimer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.purgeTimer) clearInterval(this.purgeTimer);
    this.purgeTimer = null;
  }

  /**
   * Xoá ảnh mọi phiếu của bài đã công bố quá PAPER_SHEET_IMAGE_RETENTION_DAYS ngày (RB-53, đã chốt ở v0.9): ảnh có MSSV
   * và chữ viết của sinh viên. Phiếu, điểm và kết quả giữ nguyên; ghi mốc đã xoá. Trả số bài đã dọn.
   */
  async purgeExpiredImages(): Promise<number> {
    const now = this.clock.now();
    const before = new Date(
      now.getTime() - PAPER_SHEET_IMAGE_RETENTION_DAYS * DAY_MS,
    );
    const examIds = await this.repo.listExamsToPurge(before);
    for (const examId of examIds) {
      await this.images.remove(await this.repo.listSheetImagePaths(examId));
      await this.repo.markImagesPurged(examId, now);
    }
    return examIds.length;
  }

  /**
   * POST /paper-exams/{id}/sheets — nhận một ảnh phiếu, nhận dạng, chấm và lưu.
   * Quy tắc:
   * - Chỉ chủ bài; bài phải đang nhận phiếu (PAPER_EXAM_NOT_LOCKED, PAPER_EXAM_PUBLISHED).
   * - Ảnh JPEG hoặc PNG, tối đa 10 MB (PAPER_SHEET_IMAGE_INVALID). Không thấy mốc góc thì PAPER_SHEET_UNREADABLE,
   *   không lưu gì: giảng viên chụp lại.
   * - Đánh giá (evaluate): khớp mã đề, MSSV với danh sách lớp, ô mờ, tô nhiều ô, chấm. Có lý do thì NEEDS_REVIEW,
   *   không có thì CONFIRMED (RB-50).
   * - Có clientUploadId (app gửi từ hàng đợi, RB-73): đã có phiếu cùng mã thì trả phiếu đó, không nhận dạng lại;
   *   hai lần gửi đồng thời thì lần thua (P2002) xoá ảnh vừa lưu và trả phiếu của lần thắng.
   */
  async upload(
    user: AuthUser,
    examId: string,
    file: UploadedSheetFile | undefined,
    dto: UploadPaperSheetDto,
  ): Promise<PaperSheetView> {
    const exam = await this.findOwnedExam(user, examId);
    this.policy.assertScanning(exam);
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
      const existing = await this.repo.findSheetByClientUploadId(
        exam.id,
        clientUploadId,
      );
      if (existing) return toPaperSheetView(existing);
    }
    const questions = this.questionsOf(exam);
    const recognition = await this.recognizer.recognize(
      file.buffer,
      exam.layout,
      questions.length,
    );
    return this.saveSheet(
      exam,
      file.buffer,
      dto.source,
      recognition,
      clientUploadId,
    );
  }

  /**
   * POST /paper-exams/{id}/sheet-files — PDF quét từ máy scan, mỗi trang một phiếu.
   * Quy tắc:
   * - Tối đa 100 trang; trang đọc được xử lý như upload(); trang không đọc được vẫn tạo phiếu NEEDS_REVIEW kèm ảnh để
   *   giảng viên nhập tay; trang không có ảnh JPEG thì cả tệp bị từ chối, báo số trang.
   * - Mỗi trang một kết quả: lỗi ở một trang (kho ảnh, đọc ảnh) ghi vào `error` của trang đó, các trang còn lại vẫn
   *   lưu. Mã tải lên của trang suy từ sha256 của tệp và số trang nên gửi lại cùng tệp thì trang đã lưu được trả lại,
   *   không tạo phiếu trùng (unique examId + clientUploadId).
   */
  async uploadPdf(
    user: AuthUser,
    examId: string,
    file: UploadedSheetFile | undefined,
  ): Promise<PaperPdfPageResult[]> {
    const exam = await this.findOwnedExam(user, examId);
    this.policy.assertScanning(exam);
    if (!file || file.mimetype !== 'application/pdf')
      throw new AppError(
        'PAPER_SHEET_IMAGE_INVALID',
        'Gửi một tệp PDF quét từ máy scan.',
      );
    const pages = await extractScannedPages(file.buffer);
    const missing = pages.flatMap((p, i) => (p ? [] : [i + 1]));
    if (missing.length)
      throw new AppError(
        'PAPER_SHEET_IMAGE_INVALID',
        `Không lấy được ảnh ở trang ${missing.join(', ')}. Quét lại ở chế độ ảnh màu hoặc xám (JPEG), hoặc tải từng ảnh.`,
      );
    const questions = this.questionsOf(exam);
    const fileDigest = createHash('sha256').update(file.buffer).digest('hex');
    const results: PaperPdfPageResult[] = [];
    for (const [index, image] of (pages as Buffer[]).entries()) {
      const page = index + 1;
      const clientUploadId = pdfPageUploadId(fileDigest, index);
      try {
        const existing = await this.repo.findSheetByClientUploadId(
          exam.id,
          clientUploadId,
        );
        if (existing) {
          results.push({
            page,
            sheet: toPaperSheetView(existing),
            error: null,
          });
          continue;
        }
        let recognition: PaperRecognition;
        try {
          recognition = await this.recognizer.recognize(
            image,
            exam.layout,
            questions.length,
          );
        } catch (error) {
          if (
            !(error instanceof AppError) ||
            error.code !== 'PAPER_SHEET_UNREADABLE'
          )
            throw error;
          recognition = this.unreadableRecognition(questions.length);
        }
        const sheet = await this.saveSheet(
          exam,
          image,
          'UPLOAD',
          recognition,
          clientUploadId,
        );
        results.push({ page, sheet, error: null });
      } catch (error) {
        // Lỗi riêng một trang không bỏ các trang còn lại; không ghi nội dung ảnh hay MSSV vào log.
        const pageError =
          error instanceof AppError
            ? { code: error.code, message: error.message }
            : {
                code: 'INTERNAL_ERROR' as const,
                message: 'Không xử lý được trang này. Gửi lại tệp để thử lại.',
              };
        this.logger.warn(
          `Trang ${page} của PDF phiếu bài ${exam.id} lỗi ${pageError.code}: ${String(error)}`,
        );
        results.push({ page, sheet: null, error: pageError });
      }
    }
    return results;
  }

  /** GET /paper-exams/{id}/sheets — phiếu của bài, lọc status. Mặc định mới quét trước. */
  async list(
    user: AuthUser,
    examId: string,
    query: PaperSheetQueryDto,
  ): Promise<Paginated<PaperSheetView>> {
    const exam = await this.findOwnedExam(user, examId);
    const { items, total } = await this.repo.listSheets({
      examId: exam.id,
      status: query.status,
      ...toSkipTake(query),
      orderBy: toOrderBy(query.sort, ['scannedAt', 'studentId'], {
        scannedAt: 'desc',
      }),
    });
    return paginate(items.map(toPaperSheetView), total, query);
  }

  /**
   * GET /paper-sheets/{id} — phiếu kèm URL ảnh có hạn 10 phút và kết quả nhận dạng thô (RB-53). Ảnh đã xoá theo hạn
   * giữ ảnh thì imageUrl null.
   */
  async get(user: AuthUser, sheetId: string): Promise<PaperSheetDetail> {
    const sheet = await this.findOwnedSheet(user, sheetId);
    return toPaperSheetDetail(
      sheet,
      sheet.exam.imagesPurgedAt
        ? null
        : await this.images.signedUrl(sheet.imagePath),
    );
  }

  /**
   * PATCH /paper-sheets/{id} — giảng viên sửa MSSV, mã đề, ô tô rồi xác nhận hoặc loại (RB-50).
   * Quy tắc:
   * - Bài đang nhận phiếu (assertScanning). marks theo vị trí in: tối đa số câu, mỗi ô 0 đến 4, không trùng.
   * - Đánh giá lại như upload(); giảng viên đã sửa ô thì bỏ lý do ô mờ.
   * - CONFIRMED cần mã đề hợp lệ, MSSV, không trùng phiếu khác và không phải phiếu của bài khác (VALIDATION_FAILED nếu
   *   thiếu; phiếu của bài khác chỉ loại được); ngoài danh sách lớp vẫn xác nhận được nhưng không vào bảng điểm. Không gửi status thì tự chọn theo lý do còn lại.
   * - REJECTED giữ phiếu, không tính điểm. Ghi reviewedAt, reviewedBy.
   */
  async update(
    user: AuthUser,
    sheetId: string,
    dto: UpdatePaperSheetDto,
  ): Promise<PaperSheetView> {
    const sheet = await this.findOwnedSheet(user, sheetId);
    const exam = await this.findOwnedExam(user, sheet.examId);
    this.policy.assertScanning(exam);
    const questions = this.questionsOf(exam);
    if (dto.marks) this.assertMarks(dto.marks, questions.length);
    const recognition = sheet.recognition as unknown as PaperRecognition;
    const currentVersion =
      exam.versions.find((v) => v.id === sheet.versionId)?.code ?? null;

    const evaluation = await this.evaluate(
      exam,
      {
        studentId: dto.studentId ?? sheet.studentId,
        versionCode: dto.versionCode ?? currentVersion,
        marks: dto.marks ?? (sheet.marks as number[][]),
        fill: dto.marks ? null : recognition.fill,
        qrPayload: recognition.qrPayload,
        // Giảng viên đã xem phiếu: chỉ giữ lý do chưa được giải quyết, tính lại ở evaluate.
        recognitionIssues: [],
      },
      sheet.id,
    );

    let status: PaperSheetStatus;
    if (dto.status === 'REJECTED') status = 'REJECTED';
    else if (dto.status === 'CONFIRMED') {
      const blocking = evaluation.issues.filter(
        (i) => i !== 'NOT_IN_ROSTER' && i !== 'LOW_CONFIDENCE',
      );
      // Phiếu của bài khác bị chấm theo đáp án của bài này nếu xác nhận; QR không sửa được nên chỉ loại (RB-50).
      if (blocking.includes('WRONG_EXAM'))
        throw new AppError(
          'VALIDATION_FAILED',
          'Phiếu này thuộc bài kiểm tra khác, không xác nhận được. Hãy loại phiếu.',
          [
            {
              field: 'status',
              message: 'Phiếu của bài khác chỉ loại được.',
            },
          ],
        );
      if (
        !evaluation.version ||
        !evaluation.studentId ||
        blocking.includes('DUPLICATE_STUDENT')
      )
        throw new AppError(
          'VALIDATION_FAILED',
          'Cần mã đề, MSSV và không trùng phiếu khác trước khi xác nhận.',
          [
            ...(!evaluation.version
              ? [{ field: 'versionCode', message: 'Chọn mã đề của phiếu.' }]
              : []),
            ...(!evaluation.studentId
              ? [{ field: 'studentId', message: 'Nhập MSSV 8 chữ số.' }]
              : []),
            ...(blocking.includes('DUPLICATE_STUDENT')
              ? [
                  {
                    field: 'studentId',
                    message:
                      'Đã có phiếu khác của MSSV này; loại một phiếu trước.',
                  },
                ]
              : []),
          ],
        );
      status = 'CONFIRMED';
    } else status = evaluation.issues.length ? 'NEEDS_REVIEW' : 'CONFIRMED';

    const updated = await this.repo.updateSheet(sheet.id, {
      studentId: evaluation.studentId,
      accountId: evaluation.accountId,
      versionId: evaluation.version?.id ?? null,
      marks: evaluation.marks,
      result: evaluation.result as unknown as Prisma.InputJsonValue | null,
      issues: evaluation.issues,
      status,
      reviewedAt: this.clock.now(),
      reviewedBy: user.id,
    });
    return toPaperSheetView(updated);
  }

  /** DELETE /paper-sheets/{id} — xoá phiếu rồi xoá ảnh. Bài đã công bố thì PAPER_EXAM_PUBLISHED. Trả 204. */
  async remove(user: AuthUser, sheetId: string): Promise<void> {
    const sheet = await this.findOwnedSheet(user, sheetId);
    this.policy.assertScanning(sheet.exam);
    await this.repo.deleteSheet(sheet.id);
    await this.images.remove([sheet.imagePath]);
  }

  /**
   * Đánh giá một phiếu (RB-49, RB-50, RB-51):
   * - QR thuộc bài khác: WRONG_EXAM. Phiếu in sẵn tên có MSSV trong QR: dùng khi vùng tô MSSV đọc không được.
   * - Mã đề: tìm theo mã; bài một mã đề thì dùng luôn mã đó khi vùng mã đề trống. Không có: VERSION_UNREADABLE.
   * - MSSV: khớp sinh viên đang trong lớp (NOT_IN_ROSTER); trùng phiếu khác chưa bị loại (DUPLICATE_STUDENT).
   * - Ô tô: chỉ tính các ô có nghĩa của câu (Đúng/Sai 2 ô); ô mờ: LOW_CONFIDENCE; câu chọn một tô nhiều ô: MULTIPLE_MARKS.
   * - Chấm khi có mã đề: toOriginalAnswers rồi gradePaperSheet.
   */
  private async evaluate(
    exam: PaperExamWithVersions,
    input: SheetInput,
    excludeSheetId?: string,
  ): Promise<SheetEvaluation> {
    const issues = new Set<PaperSheetIssue>(input.recognitionIssues);
    const questions = this.questionsOf(exam);

    let studentId = input.studentId;
    const qr = input.qrPayload ? parsePaperSheetQr(input.qrPayload) : null;
    if (qr && qr.examId !== exam.id) issues.add('WRONG_EXAM');
    if (!studentId && qr?.examId === exam.id && qr.studentId) {
      studentId = qr.studentId;
      issues.delete('STUDENT_ID_UNREADABLE');
    }

    let version = input.versionCode
      ? (exam.versions.find((v) => v.code === input.versionCode) ?? null)
      : null;
    if (!version && exam.versions.length === 1 && !input.versionCode) {
      version = exam.versions[0];
      issues.delete('VERSION_UNREADABLE');
    }
    if (!version) issues.add('VERSION_UNREADABLE');

    let accountId: string | null = null;
    if (!studentId) issues.add('STUDENT_ID_UNREADABLE');
    else {
      issues.delete('STUDENT_ID_UNREADABLE');
      const roster = await this.repo.listRoster(exam.classId);
      accountId =
        roster.find((s) => s.studentId === studentId)?.accountId ?? null;
      if (!accountId) issues.add('NOT_IN_ROSTER');
      const others = (
        await this.repo.findSheetsByStudentId(exam.id, studentId)
      ).filter((s) => s.id !== excludeSheetId);
      if (others.length) issues.add('DUPLICATE_STUDENT');
    }

    const marks = input.marks.slice(0, questions.length).map((row, p) => {
      const question = version
        ? questions[version.questionOrder[p]]
        : undefined;
      const options = optionCountOf(question);
      const kept = [...new Set(row)]
        .filter((j) => j < options)
        .sort((a, b) => a - b);
      if (input.fill?.[p]?.slice(0, options).some(isAmbiguous))
        issues.add('LOW_CONFIDENCE');
      if (
        question &&
        kept.length > 1 &&
        questionTypeOf(question) !== 'MULTIPLE_CHOICE'
      )
        issues.add('MULTIPLE_MARKS');
      return kept;
    });

    const result = version
      ? gradePaperSheet(
          questions,
          toOriginalAnswers(
            {
              questionOrder: version.questionOrder,
              optionOrders: version.optionOrders as number[][],
            },
            marks,
          ),
        )
      : null;
    return {
      studentId,
      accountId,
      version,
      marks,
      issues: [...issues],
      result,
    };
  }

  private async saveSheet(
    exam: PaperExamWithVersions,
    image: Buffer,
    source: PaperSheetSource,
    recognition: PaperRecognition,
    clientUploadId: string | null,
  ): Promise<PaperSheetView> {
    const evaluation = await this.evaluate(exam, {
      studentId: recognition.studentId,
      versionCode: recognition.versionCode,
      marks: recognition.marks,
      fill: recognition.fill,
      qrPayload: recognition.qrPayload,
      recognitionIssues: recognition.issues,
    });
    const imagePath = await this.images.put(exam.id, image);
    let sheet: PaperSheetWithExam;
    try {
      sheet = await this.repo.createSheet({
        examId: exam.id,
        versionId: evaluation.version?.id ?? null,
        studentId: evaluation.studentId,
        accountId: evaluation.accountId,
        source,
        imagePath,
        status: evaluation.issues.length ? 'NEEDS_REVIEW' : 'CONFIRMED',
        recognition: recognition as unknown as Prisma.InputJsonValue,
        marks: evaluation.marks,
        result: evaluation.result as unknown as Prisma.InputJsonValue | null,
        issues: evaluation.issues,
        scannedAt: this.clock.now(),
        clientUploadId,
      });
    } catch (error) {
      // Không lưu được phiếu thì ảnh vừa đẩy lên kho thành mồ côi: xoá rồi mới báo lỗi.
      await this.images.remove([imagePath]);
      if (!clientUploadId || !isUniqueViolation(error)) throw error;
      // Lần gửi khác cùng mã vừa tạo phiếu trước (RB-73): trả phiếu đã có.
      const existing = await this.repo.findSheetByClientUploadId(
        exam.id,
        clientUploadId,
      );
      if (!existing) throw error;
      return toPaperSheetView(existing);
    }
    return toPaperSheetView(sheet);
  }

  /** Kết quả nhận dạng rỗng cho trang PDF không đọc được: giảng viên nhập tay ở hàng chờ. */
  private unreadableRecognition(questionCount: number): PaperRecognition {
    return {
      spec: PAPER_SHEET_SPEC_VERSION,
      studentId: null,
      versionCode: null,
      qrPayload: null,
      marks: Array.from({ length: questionCount }, () => []),
      fill: Array.from({ length: questionCount }, () => [0, 0, 0, 0, 0]),
      confidence: 0,
      issues: ['STUDENT_ID_UNREADABLE', 'VERSION_UNREADABLE', 'LOW_CONFIDENCE'],
    };
  }

  private assertMarks(marks: number[][], questionCount: number): void {
    const ok =
      marks.length <= questionCount &&
      marks.every(
        (row) =>
          Array.isArray(row) &&
          row.every(
            (j) =>
              Number.isInteger(j) &&
              j >= 0 &&
              j < PAPER_LIMITS.bubblesPerQuestion,
          ) &&
          new Set(row).size === row.length,
      );
    if (!ok)
      throw new AppError('VALIDATION_FAILED', 'Ô tô không hợp lệ.', [
        {
          field: 'marks',
          message: `Tối đa ${questionCount} câu; mỗi câu là các ô 0 (A) đến 4 (E), không trùng.`,
        },
      ]);
  }

  private questionsOf(exam: PaperExamWithVersions): AnyQuestionSnapshot[] {
    return exam.questions as unknown as AnyQuestionSnapshot[];
  }

  /** Bài không có thì PAPER_EXAM_NOT_FOUND; không phải chủ bài thì NOT_OWNER. */
  private async findOwnedExam(
    user: AuthUser,
    examId: string,
  ): Promise<PaperExamWithVersions> {
    const exam = await this.repo.findExamById(examId);
    if (!exam)
      throw new AppError(
        'PAPER_EXAM_NOT_FOUND',
        'Không tìm thấy bài kiểm tra giấy.',
      );
    this.policy.assertTeacherIn(user, exam.classroom.orgId);
    this.policy.assertOwner(user, exam);
    return exam;
  }

  /** Phiếu không có thì PAPER_SHEET_NOT_FOUND; không phải chủ bài thì NOT_OWNER. */
  private async findOwnedSheet(
    user: AuthUser,
    sheetId: string,
  ): Promise<PaperSheetWithExam> {
    const sheet = await this.repo.findSheetById(sheetId);
    if (!sheet)
      throw new AppError('PAPER_SHEET_NOT_FOUND', 'Không tìm thấy phiếu.');
    this.policy.assertTeacherIn(user, sheet.exam.classroom.orgId);
    this.policy.assertOwner(user, sheet.exam);
    return sheet;
  }
}

/**
 * Mã tải lên của một trang PDF, dạng UUID (cột client_upload_id là uuid): sha256 của `<sha256 tệp>:<chỉ số trang>`,
 * đặt chữ số phiên bản 4 và biến thể 8 cho đúng cú pháp UUID. Cùng tệp, cùng trang thì cùng mã.
 */
export function pdfPageUploadId(fileDigest: string, pageIndex: number): string {
  const h = createHash('sha256')
    .update(`${fileDigest}:${pageIndex}`)
    .digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** Lỗi Prisma vi phạm unique (P2002), không import lớp lỗi của Prisma vào service. */
function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: unknown }).code === 'P2002'
  );
}
