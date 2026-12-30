import { Injectable } from '@nestjs/common';
import {
  QUESTION_IMPORT_LIMITS,
  QUIZ_MAX_QUESTIONS,
  type QuestionDraft,
  type QuestionImportFormat,
  type QuestionImportPreview,
  type QuizDetail,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { questionImageIds } from '../../common/questions';
import { QuestionImportParser } from './quiz-import.parser';
import { QuizzesPolicy } from './quizzes.policy';
import { QuizzesService } from './quizzes.service';

/** Thông báo lỗi khi tệp nhập câu hỏi vượt quá 2 MB (RB-61). */
export const IMPORT_FILE_TOO_LARGE_MESSAGE = 'File tối đa 2 MB.';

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
    // Quyền soạn (RB-43) dùng chung policy của mô-đun, không gọi thẳng hàm ở common/access.
    private readonly policy: QuizzesPolicy,
  ) {}

  /**
   * POST /quizzes/import/preview — đọc và kiểm tra, chưa ghi gì.
   * Quy tắc: file nhiều hơn QUIZ_MAX_QUESTIONS câu trả issue ngay (parser), vì mỗi lần nhập chỉ ghi vào một quiz;
   * tổng số câu khi nhập nối vào quiz đang có được kiểm ở importIntoQuiz.
   */
  async preview(
    user: AuthUser,
    file: UploadedImportFile | undefined,
  ): Promise<QuestionImportPreview> {
    const { buffer, format } = this.readFile(file);
    this.policy.assertCanAuthor(user);
    return this.parser.parse(buffer, format);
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
    this.policy.assertCanAuthor(user);
    const preview = await this.parser.parse(buffer, format);
    this.assertValid(preview, preview.questions.length);
    const draft = await this.quizzes.create(user);
    try {
      return await this.quizzes.save(user, draft.id, {
        title: (
          title?.trim() || file!.originalname.replace(/\.[^.]+$/, '')
        ).slice(0, 120),
        description: '',
        questions: preview.questions,
        version: draft.version,
      });
    } catch (error) {
      await this.quizzes.remove(user, draft.id);
      throw error;
    }
  }

  /**
   * POST /quizzes/{id}/import — thêm câu vào cuối quiz nháp đang mở.
   * Quy tắc: quiz phải là nháp của người gọi (quizzes.get); tổng số câu không vượt giới hạn RB-01; còn issue thì
   * không thêm câu nào; lưu bằng quizzes.save kèm version gửi lên (VERSION_CONFLICT nếu lệch). Câu đang có giữ ảnh,
   * câu từ file không có ảnh (RB-155).
   */
  async importIntoQuiz(
    user: AuthUser,
    quizId: string,
    version: number,
    file: UploadedImportFile | undefined,
  ): Promise<QuizDetail> {
    const { buffer, format } = this.readFile(file);
    this.policy.assertCanAuthor(user);
    const quiz = await this.quizzes.get(user, quizId);
    const preview = await this.parser.parse(buffer, format);
    // Quiz mới tạo chỉ có một câu trống mặc định: thay câu đó bằng câu trong file thay vì nối sau nó.
    const kept =
      quiz.questions.length === 1 && isBlankDefaultQuestion(quiz.questions[0])
        ? []
        : quiz.questions;
    this.assertValid(preview, kept.length + preview.questions.length);
    return this.quizzes.save(user, quizId, {
      title: quiz.title,
      description: quiz.description,
      version,
      questions: [...kept, ...preview.questions],
    });
  }

  /** GET /quizzes/import/templates/{format} — file mẫu. */
  template(format: QuestionImportFormat): Promise<Buffer> {
    return this.parser.template(format);
  }

  private assertValid(preview: QuestionImportPreview, count: number): void {
    if (preview.issues.length)
      throw new AppError(
        'QUIZ_INVALID',
        'File có lỗi; chưa nhập câu nào.',
        preview.issues.map((i) => ({
          field: `row ${i.row}${i.field ? '.' + i.field : ''}`,
          message: i.message,
        })),
      );
    if (count > QUIZ_MAX_QUESTIONS)
      throw new AppError(
        'QUIZ_INVALID',
        `Một quiz tối đa ${QUIZ_MAX_QUESTIONS} câu.`,
      );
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
      throw new AppError(
        'IMPORT_FILE_TOO_LARGE',
        IMPORT_FILE_TOO_LARGE_MESSAGE,
      );
    const format = this.parser.detectFormat(file.originalname, file.mimetype);
    if (!format)
      throw new AppError(
        'IMPORT_FILE_INVALID',
        'Chỉ nhận file .json, .csv hoặc .xlsx.',
      );
    return { buffer: file.buffer, format };
  }
}

/** Câu mặc định do QuizzesService.create sinh ra: một đáp án, chưa nhập nội dung, lựa chọn, đáp án đúng hay gắn ảnh. */
function isBlankDefaultQuestion(question: QuestionDraft): boolean {
  if (question.type !== undefined && question.type !== 'SINGLE_CHOICE')
    return false;
  return (
    question.text.trim() === '' &&
    question.options.every((option) => option.trim() === '') &&
    question.correctIndex === null &&
    questionImageIds([question]).length === 0
  );
}
