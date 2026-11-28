import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  Paginated,
  PracticeAnswerResponse,
  PublicQuizDetail,
  PublicQuizSummary,
  QuizReportReceipt,
} from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { paginate, toOrderBy, toSkipTake } from '../../common/http/paginated';
import type { Env } from '../../config/env.validation';
import { ClockService } from '../../infrastructure/clock/clock.service';
import {
  toPublicQuizDetail,
  toPublicQuizSummary,
} from './public-quizzes.mapper';
import type {
  PracticeAnswerDto,
  PublicQuizQueryDto,
  ReportQuizDto,
} from './public-quizzes.dto';
import { PublicQuizzesPolicy } from './public-quizzes.policy';
import {
  PUBLIC_QUIZZES_REPOSITORY,
  type PublicQuizWithQuestions,
  type PublicQuizzesRepository,
} from './public-quizzes.repository';

/**
 * Use case của quiz công khai và tự chơi (BR-GST-06, RB-45). Mọi route mở: khách cũng gọi được.
 * Đặc tả sống: usePublicQuizzes, recordPractice ở apps/web/src/mock/store.ts; màn tự chơi
 * apps/web/src/screens/common/Practice.tsx. Mẫu viết hàm: list() và get() ở mô-đun quizzes.
 *
 * Tự chơi không phải hoạt động: không tạo lượt làm, không vào báo cáo hay bảng xếp hạng, kết quả không lưu;
 * chỉ tăng plays (RB-45). Không gửi cả bộ đáp án cho trình duyệt: máy chủ chấm từng câu (ADR-0002 mục 7).
 */
@Injectable()
export class PublicQuizzesService {
  constructor(
    @Inject(PUBLIC_QUIZZES_REPOSITORY)
    private readonly repo: PublicQuizzesRepository,
    private readonly policy: PublicQuizzesPolicy,
    // `protected` thay cho `private`: mô-đun không đọc giờ trực tiếp, nhưng giữ chữ ký tiêm;
    // tsc (noUnusedLocals) báo lỗi thuộc tính private chưa đọc.
    protected readonly clock: ClockService,
    protected readonly config: ConfigService<Env, true>,
  ) {}

  /**
   * GET /public-quizzes — danh sách quiz công khai (C-01, P-01, BR-GST-06).
   * Quy tắc:
   * - chỉ quiz PUBLISHED và PUBLIC (RB-45); tắt công khai thì biến khỏi danh sách ngay;
   * - `q` (bỏ khoảng trắng hai đầu, rỗng thì như không tìm) tìm trong tên quiz, mô tả và tên tác giả, không phân
   *   biệt hoa thường và dấu tiếng Việt (repository); sort mặc định "-plays", cho phép plays, updatedAt, title
   *   (toOrderBy ở common/http/paginated.ts), phân trang bằng toSkipTake và paginate, thứ tự ổn định giữa các trang;
   * - chỉ tên hiển thị của tác giả, không email (RB-45) — toPublicQuizSummary.
   */
  async list(query: PublicQuizQueryDto): Promise<Paginated<PublicQuizSummary>> {
    const { items, total } = await this.repo.listPublic({
      q: query.q?.trim() || undefined,
      ...toSkipTake(query),
      orderBy: toOrderBy(query.sort, ['plays', 'updatedAt', 'title'], {
        plays: 'desc',
      }),
    });
    return paginate(items.map(toPublicQuizSummary), total, query);
  }

  /**
   * GET /public-quizzes/{id} — thông tin và câu hỏi để tự chơi (P-02).
   * Quy tắc:
   * - không có quiz, hoặc quiz không PUBLISHED và PUBLIC thì QUIZ_NOT_PUBLIC (findPlayable, RB-45);
   * - câu hỏi không có correctIndex (RB-16) — toPublicQuizDetail.
   */
  async get(quizId: string): Promise<PublicQuizDetail> {
    const quiz = await this.findPlayable(quizId);
    return toPublicQuizDetail(quiz);
  }

  /**
   * POST /public-quizzes/{id}/practice-answers — chấm một câu khi tự chơi (P-02, RB-45).
   * Quy tắc:
   * - khách và tài khoản thường; tài khoản quản trị tổ chức thì REGULAR_ACCOUNT_ONLY (policy.assertCanPractice, RB-43);
   * - quiz phải chơi được, sai thì QUIZ_NOT_PUBLIC (findPlayable);
   * - questionIndex ngoài số câu thì VALIDATION_FAILED kèm fieldErrors [{ field: 'questionIndex' }];
   * - trả { correct: choice === correctIndex, correctIndex } của đúng câu đó, không gửi đáp án câu khác;
   * - không ghi gì vào database: không lượt làm, không báo cáo, không ảnh hưởng hoạt động đang mở (RB-45).
   */
  async answerPractice(
    user: AuthUser | undefined,
    quizId: string,
    dto: PracticeAnswerDto,
  ): Promise<PracticeAnswerResponse> {
    this.policy.assertCanPractice(user);
    const quiz = await this.findPlayable(quizId);
    const question = quiz.questions[dto.questionIndex];
    if (!question) {
      throw new AppError('VALIDATION_FAILED', 'Câu hỏi không nằm trong quiz.', [
        {
          field: 'questionIndex',
          message: 'Vị trí câu nằm ngoài số câu của quiz.',
        },
      ]);
    }
    if (question.correctIndex === null) {
      throw new AppError('QUIZ_INVALID', 'Quiz chưa có đáp án cho câu này.');
    }
    return {
      correct: dto.choice === question.correctIndex,
      correctIndex: question.correctIndex,
    };
  }

  /**
   * POST /public-quizzes/{id}/plays — ghi một lượt chơi xong (P-02, RB-45). Trả 204.
   * Quy tắc:
   * - khách và tài khoản thường; tài khoản quản trị tổ chức thì REGULAR_ACCOUNT_ONLY (policy.assertCanPractice, RB-43);
   * - quiz phải chơi được, sai thì QUIZ_NOT_PUBLIC (findPlayable);
   * - chỉ tăng plays thêm 1 (repo.incrementPlays); không tạo lượt làm, không lưu điểm (RB-45).
   */
  async recordPlay(user: AuthUser | undefined, quizId: string): Promise<void> {
    this.policy.assertCanPractice(user);
    const quiz = await this.findPlayable(quizId);
    await this.repo.incrementPlays(quiz.id);
  }

  /**
   * POST /public-quizzes/{quizId}/reports — báo cáo quiz công khai vi phạm (P-02, RB-67; F38, SCRUM-176).
   * Quy tắc:
   * - Cần đăng nhập (controller không có @Public); tài khoản quản trị tổ chức cũng báo cáo được.
   * - Quiz phải đang chơi được: findPlayable(quizId) (PUBLISHED, PUBLIC, chưa bị ẩn); không thì QUIZ_NOT_PUBLIC.
   *   F38 thêm điều kiện public_hidden_at null vào policy.assertPlayable và repo.listPublic (RB-68).
   * - Chủ quiz báo cáo quiz của mình thì QUIZ_REPORT_OWN (403).
   * - repo.createReport({ quizId, reporterId: user.id, reason, note: dto.note ?? '', createdAt: clock.now() });
   *   trả null thì QUIZ_ALREADY_REPORTED (409).
   * - Không gửi email (RB-95): báo cáo vào hàng chờ của quản trị nền tảng (RB-67, RB-98; màn và API ở F52).
   * - Trả { reportedAt }. Giới hạn tần suất RATE_LIMITS.reportQuiz (RB-70) do F37 gắn ở controller.
   */
  async report(
    user: AuthUser,
    quizId: string,
    dto: ReportQuizDto,
  ): Promise<QuizReportReceipt> {
    const quiz = await this.findPlayable(quizId);
    if (quiz.ownerId === user.id)
      throw new AppError(
        'QUIZ_REPORT_OWN',
        'Không thể báo cáo quiz của chính bạn.',
      );
    const report = await this.repo.createReport({
      quizId,
      reporterId: user.id,
      reason: dto.reason,
      note: dto.note?.trim() ?? '',
      createdAt: this.clock.now(),
    });
    if (!report)
      throw new AppError('QUIZ_ALREADY_REPORTED', 'Bạn đã báo cáo quiz này.');
    return { reportedAt: report.createdAt.toISOString() };
  }

  /** Khung dựng sẵn: tìm quiz, không có thì QUIZ_NOT_PUBLIC, không công khai thì policy ném QUIZ_NOT_PUBLIC. */
  private async findPlayable(quizId: string): Promise<PublicQuizWithQuestions> {
    const quiz = await this.repo.findById(quizId);
    if (!quiz)
      throw new AppError('QUIZ_NOT_PUBLIC', 'Quiz không còn công khai.');
    this.policy.assertPlayable(quiz);
    return quiz;
  }
}
