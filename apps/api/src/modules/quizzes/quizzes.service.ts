import { Inject, Injectable, NotImplementedException } from '@nestjs/common';
import type {
  Paginated,
  QuizDetail,
  QuizSummary,
  QuizValidation,
} from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { paginate, toOrderBy, toSkipTake } from '../../common/http/paginated';
import { ClockService } from '../../infrastructure/clock/clock.service';
import type {
  DuplicateQuizDto,
  PublishQuizDto,
  QuizQueryDto,
  SaveQuizDto,
  UpdateQuizVisibilityDto,
} from './quizzes.dto';
import { toQuizDetail, toQuizSummary } from './quizzes.mapper';
import { QuizzesPolicy } from './quizzes.policy';
import {
  QUIZZES_REPOSITORY,
  type QuizWithQuestions,
  type QuizzesRepository,
} from './quizzes.repository';

/**
 * Use case của thư viện và soạn quiz (E3, SCRUM-91). Đặc tả sống: hành động createQuiz, saveQuiz,
 * duplicateQuiz, publishQuiz, createRevision, publishRevision, setQuizVisibility ở apps/web/src/mock/store.ts.
 *
 * Mẫu đã làm: list() và get() — đọc phần này trước khi viết các hàm TODO.
 */
@Injectable()
export class QuizzesService {
  constructor(
    @Inject(QUIZZES_REPOSITORY) private readonly repo: QuizzesRepository,
    private readonly policy: QuizzesPolicy,
    private readonly clock: ClockService,
  ) {}

  /** GET /quizzes — thư viện của tôi (T-01, BR-TEA-02). Mẫu đã làm. */
  async list(
    user: AuthUser,
    query: QuizQueryDto,
  ): Promise<Paginated<QuizSummary>> {
    const { items, total } = await this.repo.listByOwner({
      ownerId: user.id,
      status: query.status,
      q: query.q,
      ...toSkipTake(query),
      orderBy: toOrderBy(query.sort, ['updatedAt', 'title', 'createdAt'], {
        updatedAt: 'desc',
      }),
    });
    return paginate(items.map(toQuizSummary), total, query);
  }

  /** GET /quizzes/{id} — nội dung đầy đủ cho chủ sở hữu (T-02). Mẫu đã làm. */
  async get(user: AuthUser, quizId: string): Promise<QuizDetail> {
    const quiz = await this.findOwned(user, quizId);
    return toQuizDetail(quiz);
  }

  /**
   * POST /quizzes — tạo quiz nháp (T-01).
   * Quy tắc: chỉ tài khoản thường (policy.assertCanAuthor, RB-43); quiz mới riêng tư, tên
   * "Quiz chưa đặt tên", một câu trống 4 lựa chọn rỗng, correctIndex null.
   */
  async create(user: AuthUser): Promise<QuizDetail> {
    throw new NotImplementedException(
      `TODO(SCRUM-91): tạo quiz nháp cho ${user.id}`,
    );
  }

  /**
   * PUT /quizzes/{id} — lưu bản nháp (T-02, BR-TEA-03).
   * Quy tắc: chủ sở hữu; chỉ sửa quiz DRAFT (quiz đã xuất bản sửa qua bản sửa, RB-04);
   * repo.saveDraft trả null thì ném VERSION_CONFLICT để giao diện báo có bản lưu mới hơn.
   */
  async save(
    user: AuthUser,
    quizId: string,
    dto: SaveQuizDto,
  ): Promise<QuizDetail> {
    throw new NotImplementedException(
      `TODO(SCRUM-91): lưu nháp quiz ${quizId} (version ${dto.version}) cho ${user.id}`,
    );
  }

  /**
   * PATCH /quizzes/{id} — bật hoặc tắt công khai (T-03, RB-45).
   * Quy tắc: chủ sở hữu; chỉ quiz PUBLISHED mới công khai được (QUIZ_NOT_PUBLISHED); tắt thì biến
   * khỏi trang chủ ngay.
   */
  async updateVisibility(
    user: AuthUser,
    quizId: string,
    dto: UpdateQuizVisibilityDto,
  ): Promise<QuizDetail> {
    throw new NotImplementedException(
      `TODO(SCRUM-91): đổi visibility quiz ${quizId} thành ${dto.visibility} cho ${user.id}`,
    );
  }

  /**
   * DELETE /quizzes/{id}.
   * Quy tắc: chủ sở hữu; quiz đã có live hay bài giao thì không xoá (QUIZ_HAS_ACTIVITIES) để giữ báo cáo.
   */
  async remove(user: AuthUser, quizId: string): Promise<void> {
    throw new NotImplementedException(
      `TODO(SCRUM-91): xoá quiz ${quizId} cho ${user.id}`,
    );
  }

  /**
   * GET /quizzes/{id}/validation — danh sách lỗi trước khi xuất bản (T-03).
   * Quy tắc (RB-01, RB-02): có tên; ít nhất 1 câu; mỗi câu có nội dung, đủ 4 lựa chọn không rỗng,
   * đúng một đáp án (correctIndex 0..3). Giống apps/web/src/screens/teacher/validate.ts.
   */
  async validate(user: AuthUser, quizId: string): Promise<QuizValidation> {
    throw new NotImplementedException(
      `TODO(SCRUM-91): kiểm tra quiz ${quizId} cho ${user.id}`,
    );
  }

  /**
   * POST /quizzes/{id}/publish — xuất bản (T-03, RB-03, RB-45).
   * Quy tắc: chủ sở hữu; không phải bản sửa (bản sửa dùng publishRevision); còn lỗi thì ném
   * QUIZ_INVALID kèm fieldErrors từ validate(); đặt PUBLISHED, publishedAt = clock.now(), visibility theo dto.
   */
  async publish(
    user: AuthUser,
    quizId: string,
    dto: PublishQuizDto,
  ): Promise<QuizDetail> {
    throw new NotImplementedException(
      `TODO(SCRUM-91): xuất bản quiz ${quizId} (${dto.visibility}) cho ${user.id}`,
    );
  }

  /**
   * POST /quizzes/{id}/duplicate — nhân bản (T-01, P-02, RB-45).
   * Quy tắc: policy.assertCanDuplicate; bản sao là nháp riêng tư của người gọi, plays 0, không liên kết
   * bản gốc; tên mặc định "<tên gốc> (bản sao)".
   */
  async duplicate(
    user: AuthUser,
    quizId: string,
    dto: DuplicateQuizDto,
  ): Promise<QuizDetail> {
    throw new NotImplementedException(
      `TODO(SCRUM-91): nhân bản quiz ${quizId} thành "${dto.title ?? '(bản sao)'}" cho ${user.id}`,
    );
  }

  /** GET /quizzes/{id}/revision — bản sửa đang có; không có thì REVISION_NOT_FOUND. Chủ sở hữu. */
  async getRevision(user: AuthUser, quizId: string): Promise<QuizDetail> {
    throw new NotImplementedException(
      `TODO(SCRUM-91): lấy bản sửa của quiz ${quizId} cho ${user.id}`,
    );
  }

  /**
   * POST /quizzes/{id}/revision — tạo bản sửa của quiz đã xuất bản (T-02, RB-04).
   * Quy tắc: chủ sở hữu; quiz phải PUBLISHED (QUIZ_NOT_PUBLISHED); đã có bản sửa thì trả bản đó.
   */
  async createRevision(user: AuthUser, quizId: string): Promise<QuizDetail> {
    throw new NotImplementedException(
      `TODO(SCRUM-91): tạo bản sửa cho quiz ${quizId} của ${user.id}`,
    );
  }

  /**
   * POST /quizzes/{id}/revision/publish — xuất bản bản sửa (T-03, RB-04).
   * Quy tắc: chủ sở hữu; bản sửa hợp lệ như publish(); repo.applyRevision chép nội dung vào quiz gốc.
   * Live và bài giao đã mở giữ bản chụp cũ nên không bị ảnh hưởng.
   */
  async publishRevision(user: AuthUser, quizId: string): Promise<QuizDetail> {
    throw new NotImplementedException(
      `TODO(SCRUM-91): xuất bản bản sửa của quiz ${quizId} cho ${user.id} lúc ${this.clock.now().toISOString()}`,
    );
  }

  /** Mẫu đã làm: tìm quiz, không có thì 404, không phải chủ sở hữu thì 403. */
  private async findOwned(
    user: AuthUser,
    quizId: string,
  ): Promise<QuizWithQuestions> {
    const quiz = await this.repo.findById(quizId);
    if (!quiz) throw new AppError('QUIZ_NOT_FOUND', 'Không tìm thấy quiz.');
    this.policy.assertOwner(user, quiz);
    return quiz;
  }
}
