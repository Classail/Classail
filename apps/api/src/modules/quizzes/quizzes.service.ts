import { Inject, Injectable } from '@nestjs/common';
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
    this.policy.assertCanAuthor(user);
    const quiz = await this.repo.createDraft(user.id, {
      title: 'Quiz chưa đặt tên',
      description: '',
      questions: [{ text: '', options: ['', '', '', ''], correctIndex: null }],
    });
    return toQuizDetail(quiz);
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
    this.policy.assertCanAuthor(user);
    const quiz = await this.findOwned(user, quizId);
    if (quiz.status !== 'DRAFT')
      throw new AppError(
        'VERSION_CONFLICT',
        'Quiz đã xuất bản; hãy tạo bản sửa.',
      );
    const saved = await this.repo.saveDraft(quizId, dto.version, {
      title: dto.title,
      description: dto.description,
      questions: dto.questions,
    });
    if (!saved)
      throw new AppError(
        'VERSION_CONFLICT',
        'Quiz đã thay đổi. Hãy tải lại trước khi lưu.',
      );
    return toQuizDetail(saved);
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
    this.policy.assertCanAuthor(user);
    const quiz = await this.findOwned(user, quizId);
    if (dto.visibility === 'PUBLIC' && quiz.status !== 'PUBLISHED')
      throw new AppError(
        'QUIZ_NOT_PUBLISHED',
        'Chỉ quiz đã xuất bản mới được công khai.',
      );
    await this.repo.setVisibility(quizId, dto.visibility);
    return this.get(user, quizId);
  }

  /**
   * DELETE /quizzes/{id}.
   * Quy tắc: chủ sở hữu; quiz đã có live hay bài giao thì không xoá (QUIZ_HAS_ACTIVITIES) để giữ báo cáo.
   */
  async remove(user: AuthUser, quizId: string): Promise<void> {
    this.policy.assertCanAuthor(user);
    await this.findOwned(user, quizId);
    if ((await this.repo.countActivities(quizId)) > 0)
      throw new AppError(
        'QUIZ_HAS_ACTIVITIES',
        'Không thể xoá quiz đã có hoạt động.',
      );
    await this.repo.delete(quizId);
  }

  /**
   * GET /quizzes/{id}/validation — danh sách lỗi trước khi xuất bản (T-03).
   * Quy tắc (RB-01, RB-02): có tên; ít nhất 1 câu; mỗi câu có nội dung, đủ 4 lựa chọn không rỗng,
   * đúng một đáp án (correctIndex 0..3). Giống apps/web/src/screens/teacher/validate.ts.
   */
  async validate(user: AuthUser, quizId: string): Promise<QuizValidation> {
    this.policy.assertCanAuthor(user);
    const quiz = await this.findOwned(user, quizId);
    return this.validateContent(quiz);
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
    this.policy.assertCanAuthor(user);
    const quiz = await this.findOwned(user, quizId);
    if (quiz.revisionOfId !== null)
      throw new AppError(
        'VERSION_CONFLICT',
        'Bản sửa phải được xuất bản qua quiz gốc.',
      );
    this.assertValidContent(quiz);
    await this.repo.publish(quizId, dto.visibility, this.clock.now());
    return this.get(user, quizId);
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
    this.policy.assertCanAuthor(user);
    const quiz = await this.repo.findById(quizId);
    if (!quiz) throw new AppError('QUIZ_NOT_FOUND', 'Không tìm thấy quiz.');
    this.policy.assertCanDuplicate(user, quiz);
    const copy = await this.repo.createDraft(user.id, {
      title: dto.title ?? `${quiz.title} (bản sao)`,
      description: quiz.description,
      questions: quiz.questions.map((question) => ({
        text: question.text,
        options: [...question.options],
        correctIndex: question.correctIndex,
      })),
    });
    return toQuizDetail(copy);
  }

  /** GET /quizzes/{id}/revision — bản sửa đang có; không có thì REVISION_NOT_FOUND. Chủ sở hữu. */
  async getRevision(user: AuthUser, quizId: string): Promise<QuizDetail> {
    this.policy.assertCanAuthor(user);
    await this.findOwned(user, quizId);
    const revision = await this.repo.findRevisionOf(quizId);
    if (!revision)
      throw new AppError('REVISION_NOT_FOUND', 'Chưa có bản sửa của quiz.');
    return toQuizDetail(revision);
  }

  /**
   * POST /quizzes/{id}/revision — tạo bản sửa của quiz đã xuất bản (T-02, RB-04).
   * Quy tắc: chủ sở hữu; quiz phải PUBLISHED (QUIZ_NOT_PUBLISHED); đã có bản sửa thì trả bản đó.
   */
  async createRevision(user: AuthUser, quizId: string): Promise<QuizDetail> {
    this.policy.assertCanAuthor(user);
    const quiz = await this.findOwned(user, quizId);
    if (quiz.status !== 'PUBLISHED')
      throw new AppError(
        'QUIZ_NOT_PUBLISHED',
        'Chỉ tạo bản sửa cho quiz đã xuất bản.',
      );
    const existing = await this.repo.findRevisionOf(quizId);
    if (existing) return toQuizDetail(existing);
    const revision = await this.repo.createDraft(
      user.id,
      {
        title: quiz.title,
        description: quiz.description,
        questions: quiz.questions.map((question) => ({
          text: question.text,
          options: [...question.options],
          correctIndex: question.correctIndex,
        })),
      },
      quizId,
    );
    return toQuizDetail(revision);
  }

  /**
   * POST /quizzes/{id}/revision/publish — xuất bản bản sửa (T-03, RB-04).
   * Quy tắc: chủ sở hữu; bản sửa hợp lệ như publish(); repo.applyRevision chép nội dung vào quiz gốc.
   * Live và bài giao đã mở giữ bản chụp cũ nên không bị ảnh hưởng.
   */
  async publishRevision(user: AuthUser, quizId: string): Promise<QuizDetail> {
    this.policy.assertCanAuthor(user);
    const quiz = await this.findOwned(user, quizId);
    if (quiz.status !== 'PUBLISHED' || quiz.revisionOfId !== null)
      throw new AppError(
        'QUIZ_NOT_PUBLISHED',
        'Chỉ áp dụng bản sửa cho quiz gốc đã xuất bản.',
      );
    const revision = await this.repo.findRevisionOf(quizId);
    if (!revision)
      throw new AppError('REVISION_NOT_FOUND', 'Chưa có bản sửa của quiz.');
    this.policy.assertOwner(user, revision);
    if (
      revision.status !== 'DRAFT' ||
      revision.revisionOfId !== quizId ||
      revision.id === quizId
    )
      throw new AppError(
        'VERSION_CONFLICT',
        'Bản sửa không còn đúng trạng thái hoặc không thuộc quiz gốc.',
      );
    this.assertValidContent(revision);
    await this.repo.applyRevision(revision.id, quizId, this.clock.now());
    return this.get(user, quizId);
  }

  private assertValidContent(quiz: QuizWithQuestions): void {
    const validation = this.validateContent(quiz);
    if (!validation.valid)
      throw new AppError(
        'QUIZ_INVALID',
        'Quiz chưa hợp lệ. Hãy sửa các lỗi trước khi xuất bản.',
        validation.issues.map((issue) => ({
          field:
            issue.questionIndex === null
              ? issue.field
              : `questions[${issue.questionIndex}].${issue.field}`,
          message: issue.message,
        })),
      );
  }

  private validateContent(quiz: QuizWithQuestions): QuizValidation {
    const issues: QuizValidation['issues'] = [];
    if (!quiz.title.trim())
      issues.push({
        questionIndex: null,
        field: 'title',
        message: 'Quiz chưa có tên.',
      });
    if (quiz.questions.length < 1 || quiz.questions.length > 100)
      issues.push({
        questionIndex: null,
        field: 'questions',
        message: 'Quiz phải có từ 1 đến 100 câu hỏi.',
      });
    quiz.questions.forEach((question, questionIndex) => {
      if (!question.text.trim())
        issues.push({
          questionIndex,
          field: 'text',
          message: 'Thiếu nội dung câu hỏi.',
        });
      if (
        question.options.length !== 4 ||
        question.options.some((option) => !option.trim())
      )
        issues.push({
          questionIndex,
          field: 'options',
          message: 'Mỗi câu có đúng 4 lựa chọn không trống.',
        });
      if (
        question.correctIndex === null ||
        !Number.isInteger(question.correctIndex) ||
        question.correctIndex < 0 ||
        question.correctIndex > 3
      )
        issues.push({
          questionIndex,
          field: 'correctIndex',
          message: 'Chọn một đáp án đúng từ 0 đến 3.',
        });
    });
    return { valid: issues.length === 0, issues };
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
