import { Injectable, NotImplementedException } from '@nestjs/common';
import {
  QUESTION_IMPORT_LIMITS,
  type QuestionImportFormat,
  type QuestionImportPreview,
  type QuizDetail,
} from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { QuestionImportParser } from './quiz-import.parser';
import { QuizzesService } from './quizzes.service';

/** Tệp nhận từ multipart (FileInterceptor của @nestjs/platform-express). */
export interface UploadedImportFile {
  buffer: Buffer;
  mimetype: string;
  size: number;
  originalname: string;
}

/**
 * Use case nhập câu hỏi từ file (F9, SCRUM-144; BRD v0.7 BR-TEA-14, RB-61). Đọc bằng QuestionImportParser,
 * ghi qua QuizzesService (create, save) để dùng chung kiểm tra quyền, version và RB-43. Mẫu viết hàm: readFile().
 */
@Injectable()
export class QuizImportService {
  constructor(
    private readonly parser: QuestionImportParser,
    private readonly quizzes: QuizzesService,
  ) {}

  /** POST /quizzes/import/preview — đọc và kiểm tra, chưa ghi gì. */
  async preview(
    user: AuthUser,
    file: UploadedImportFile | undefined,
  ): Promise<QuestionImportPreview> {
    const { buffer, format } = this.readFile(file);
    throw new NotImplementedException(
      `TODO(SCRUM-144): xem trước ${buffer.length} byte (${format}) cho ${user.id} bằng parser.parse`,
    );
  }

  /**
   * POST /quizzes/import — tạo quiz nháp mới từ file.
   * Quy tắc: parse; còn issue thì QUIZ_INVALID kèm errors (field "row 12", message), không tạo gì (RB-61);
   * tạo bằng quizzes.create rồi quizzes.save với câu đã đọc; title mặc định là tên file bỏ phần mở rộng.
   */
  async importAsNewQuiz(
    user: AuthUser,
    file: UploadedImportFile | undefined,
    title: string | undefined,
  ): Promise<QuizDetail> {
    const { buffer, format } = this.readFile(file);
    throw new NotImplementedException(
      `TODO(SCRUM-144): tạo quiz "${title ?? file?.originalname}" từ ${buffer.length} byte (${format}) qua ${this.quizzes.constructor.name}`,
    );
  }

  /**
   * POST /quizzes/{id}/import — thêm câu vào cuối quiz nháp đang mở.
   * Quy tắc: quiz phải là nháp của người gọi (quizzes.get); tổng số câu không vượt giới hạn RB-01; còn issue thì
   * không thêm câu nào; lưu bằng quizzes.save kèm version gửi lên (VERSION_CONFLICT nếu lệch).
   */
  async importIntoQuiz(
    user: AuthUser,
    quizId: string,
    version: number,
    file: UploadedImportFile | undefined,
  ): Promise<QuizDetail> {
    const { buffer, format } = this.readFile(file);
    throw new NotImplementedException(
      `TODO(SCRUM-144): thêm câu từ ${buffer.length} byte (${format}) vào quiz ${quizId} version ${version} của ${user.id}`,
    );
  }

  /** GET /quizzes/import/templates/{format} — file mẫu. */
  template(format: QuestionImportFormat): Promise<Buffer> {
    return this.parser.template(format);
  }

  /** Khung dựng sẵn: thiếu file hoặc sai định dạng thì IMPORT_FILE_INVALID; quá 2 MB thì IMPORT_FILE_TOO_LARGE. */
  private readFile(file: UploadedImportFile | undefined): {
    buffer: Buffer;
    format: QuestionImportFormat;
  } {
    if (!file)
      throw new AppError(
        'IMPORT_FILE_INVALID',
        'Chọn một file .json, .csv hoặc .xlsx.',
      );
    if (file.size > QUESTION_IMPORT_LIMITS.maxBytes)
      throw new AppError('IMPORT_FILE_TOO_LARGE', 'File tối đa 2 MB.');
    const format = this.parser.detectFormat(file.originalname, file.mimetype);
    if (!format)
      throw new AppError(
        'IMPORT_FILE_INVALID',
        'Chỉ nhận file .json, .csv hoặc .xlsx.',
      );
    return { buffer: file.buffer, format };
  }
}
