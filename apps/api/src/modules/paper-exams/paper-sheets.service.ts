import { Inject, Injectable, NotImplementedException } from '@nestjs/common';
import type {
  Paginated,
  PaperSheetDetail,
  PaperSheetView,
} from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { paginate, toOrderBy, toSkipTake } from '../../common/http/paginated';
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
import { toPaperSheetView } from './paper-exams.mapper';
import { PaperExamsPolicy } from './paper-exams.policy';
import {
  SHEET_RECOGNIZER,
  type SheetRecognizer,
} from './paper-exams.recognizer';
import {
  PAPER_EXAMS_REPOSITORY,
  type PaperExamsRepository,
  type PaperExamWithVersions,
  type PaperSheetWithExam,
} from './paper-exams.repository';

/**
 * Use case của phiếu đã quét (F22, SCRUM-157; BRD v0.7 RB-49, RB-50, RB-53). Đặc tả: docs/backend/paper-exams.md
 * mục 4. Ảnh vào từ app giảng viên (chụp) hoặc web (tải lên); nhận dạng bằng SheetRecognizer, lưu ảnh bằng
 * PaperSheetImageStore, chấm bằng gradePaperSheet của @aquora/contracts. Mẫu viết hàm: list().
 */
@Injectable()
export class PaperSheetsService {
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

  /**
   * POST /paper-exams/{id}/sheets — nhận một ảnh phiếu, nhận dạng, chấm và lưu (F22).
   * Quy tắc:
   * - findOwnedExam; policy.assertScanning.
   * - Ảnh JPEG hoặc PNG, tối đa PAPER_LIMITS.maxImageBytes; sai thì PAPER_SHEET_IMAGE_INVALID.
   * - recognizer.recognize(ảnh, exam.layout); không đọc được thì PAPER_SHEET_UNREADABLE (không lưu gì).
   * - QR thuộc bài khác: issue WRONG_EXAM. Mã đề không có trong bài: VERSION_UNREADABLE.
   * - Khớp MSSV với repo.listRoster: không có thì NOT_IN_ROSTER; đã có phiếu khác cùng MSSV thì DUPLICATE_STUDENT.
   * - Câu SINGLE_CHOICE, TRUE_FALSE tô nhiều ô: MULTIPLE_MARKS. Có mã đề thì chấm: toOriginalAnswers rồi
   *   gradePaperSheet; không có mã đề thì result null.
   * - Có issue thì NEEDS_REVIEW, không có thì CONFIRMED; lưu ảnh bằng images.put rồi repo.createSheet.
   */
  async upload(
    user: AuthUser,
    examId: string,
    file: UploadedSheetFile | undefined,
    dto: UploadPaperSheetDto,
  ): Promise<PaperSheetView> {
    const exam = await this.findOwnedExam(user, examId);
    throw new NotImplementedException(
      `TODO(SCRUM-157): nhận dạng ảnh ${file?.size ?? 0} byte (${dto.source}) cho bài ${exam.id} bằng ${this.recognizer.constructor.name}, lúc ${this.clock.now().toISOString()}`,
    );
  }

  /**
   * POST /paper-exams/{id}/sheet-files — PDF quét từ máy scan, mỗi trang một phiếu (F22).
   * Quy tắc: tối đa PAPER_LIMITS.maxPdfPages trang; tách trang thành ảnh rồi xử lý từng trang như upload();
   * trang không đọc được tạo phiếu NEEDS_REVIEW kèm ảnh để giảng viên nhập tay, không làm hỏng cả tệp.
   */
  async uploadPdf(
    user: AuthUser,
    examId: string,
    file: UploadedSheetFile | undefined,
  ): Promise<PaperSheetView[]> {
    const exam = await this.findOwnedExam(user, examId);
    throw new NotImplementedException(
      `TODO(SCRUM-157): tách PDF ${file?.size ?? 0} byte thành phiếu cho bài ${exam.id}`,
    );
  }

  /** GET /paper-exams/{id}/sheets — phiếu của bài, lọc status (mẫu đã làm). Mặc định mới quét trước. */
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

  /** GET /paper-sheets/{id} — phiếu kèm URL ảnh có hạn và kết quả nhận dạng thô (F22). */
  async get(user: AuthUser, sheetId: string): Promise<PaperSheetDetail> {
    const sheet = await this.findOwnedSheet(user, sheetId);
    throw new NotImplementedException(
      `TODO(SCRUM-157): trả phiếu ${sheet.id} kèm images.signedUrl(${sheet.imagePath}) qua toPaperSheetDetail`,
    );
  }

  /**
   * PATCH /paper-sheets/{id} — giảng viên sửa MSSV, mã đề, ô tô rồi xác nhận hoặc loại (F22, RB-50).
   * Quy tắc: policy.assertScanning; sửa xong tính lại issues, khớp sinh viên và chấm như upload(); CONFIRMED
   * chỉ khi đã có mã đề và MSSV khớp danh sách lớp (còn issue NOT_IN_ROSTER thì vẫn xác nhận được nếu giảng
   * viên chọn, ghi rõ ở docs); REJECTED giữ phiếu nhưng không tính điểm; reviewedAt, reviewedBy = người gọi.
   */
  async update(
    user: AuthUser,
    sheetId: string,
    dto: UpdatePaperSheetDto,
  ): Promise<PaperSheetView> {
    const sheet = await this.findOwnedSheet(user, sheetId);
    throw new NotImplementedException(
      `TODO(SCRUM-157): sửa phiếu ${sheet.id} với ${JSON.stringify(dto)}`,
    );
  }

  /** DELETE /paper-sheets/{id} — xoá phiếu và ảnh (F22). Bài đã công bố thì PAPER_EXAM_PUBLISHED. Trả 204. */
  async remove(user: AuthUser, sheetId: string): Promise<void> {
    const sheet = await this.findOwnedSheet(user, sheetId);
    throw new NotImplementedException(
      `TODO(SCRUM-157): xoá phiếu ${sheet.id} và ảnh ${sheet.imagePath} (${this.images.constructor.name})`,
    );
  }

  /** Khung dựng sẵn: bài không có thì PAPER_EXAM_NOT_FOUND; không phải chủ bài thì NOT_OWNER. */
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
    this.policy.assertOwner(user, exam);
    return exam;
  }

  /** Khung dựng sẵn: phiếu không có thì PAPER_SHEET_NOT_FOUND; không phải chủ bài thì NOT_OWNER. */
  private async findOwnedSheet(
    user: AuthUser,
    sheetId: string,
  ): Promise<PaperSheetWithExam> {
    const sheet = await this.repo.findSheetById(sheetId);
    if (!sheet)
      throw new AppError('PAPER_SHEET_NOT_FOUND', 'Không tìm thấy phiếu.');
    this.policy.assertOwner(user, sheet.exam);
    return sheet;
  }
}
