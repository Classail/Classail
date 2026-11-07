import { Inject, Injectable, NotImplementedException } from '@nestjs/common';
import type {
  Paginated,
  PracticeAnswerResponse,
  PublicQuizDetail,
  PublicQuizSummary,
} from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { ClockService } from '../../infrastructure/clock/clock.service';
import type {
  PracticeAnswerDto,
  PublicQuizQueryDto,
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
    private readonly clock: ClockService,
  ) {}

  /**
   * GET /public-quizzes — danh sách quiz công khai (C-01, P-01, BR-GST-06).
   * Quy tắc:
   * - chỉ quiz PUBLISHED và PUBLIC (RB-45); tắt công khai thì biến khỏi danh sách ngay;
   * - `q` tìm theo tên quiz hoặc tên tác giả; sort mặc định "-plays", cho phép plays, updatedAt, title
   *   (toOrderBy ở common/http/paginated.ts), phân trang bằng toSkipTake và paginate;
   * - chỉ tên hiển thị của tác giả, không email (RB-45) — toPublicQuizSummary.
   */
  async list(query: PublicQuizQueryDto): Promise<Paginated<PublicQuizSummary>> {
    throw new NotImplementedException(
      `TODO(SCRUM-91): liệt kê quiz công khai (q "${query.q ?? ''}", sort ${query.sort ?? '-plays'}, trang ${query.page ?? 1})`,
    );
  }

  /**
   * GET /public-quizzes/{id} — thông tin và câu hỏi để tự chơi (P-02).
   * Quy tắc:
   * - không có quiz, hoặc quiz không PUBLISHED và PUBLIC thì QUIZ_NOT_PUBLIC (findPlayable, RB-45);
   * - câu hỏi không có correctIndex (RB-16) — toPublicQuizDetail.
   */
  async get(quizId: string): Promise<PublicQuizDetail> {
    const quiz = await this.findPlayable(quizId);
    throw new NotImplementedException(
      `TODO(SCRUM-91): trả toPublicQuizDetail cho quiz ${quiz.id}, không kèm correctIndex`,
    );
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
    throw new NotImplementedException(
      `TODO(SCRUM-91): chấm câu ${dto.questionIndex} (chọn ${dto.choice}) của quiz ${quiz.id} cho ${user?.id ?? 'khách'}`,
    );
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
    throw new NotImplementedException(
      `TODO(SCRUM-91): tăng plays của quiz ${quiz.id} cho ${user?.id ?? 'khách'} lúc ${this.clock.now().toISOString()}`,
    );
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
