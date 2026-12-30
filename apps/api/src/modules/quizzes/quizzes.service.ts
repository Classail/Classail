import { EventEmitter2 } from '@nestjs/event-emitter';
import { EVENTS, type AuditActionEvent } from '../../common/events';
import {
  mediaOf,
  questionImageIds,
  toQuestionData,
  toQuestionDraft,
  toQuestionInput,
} from '../../common/questions';
import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import {
  QUIZ_COVER_MAX_BYTES,
  QUIZ_COVER_MIME_TYPES,
  type AuditAction,
  type Paginated,
  type QuestionImageOwnerView,
  type QuizDetail,
  type QuizSummary,
  type QuizValidation,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { paginate, toOrderBy, toSkipTake } from '../../common/http/paginated';
import { ClockService } from '../../infrastructure/clock/clock.service';
import {
  QuestionImagesService,
  type UploadedQuestionImage,
} from '../question-images/question-images.service';
import type {
  DuplicateQuizDto,
  PublishQuizDto,
  QuizQueryDto,
  SaveQuizDto,
  UpdateQuizVisibilityDto,
  UploadedCoverFile,
} from './quizzes.dto';
import {
  toModerationInput,
  toQuizDetail,
  toQuizSummary,
  validateQuestionInput,
} from './quizzes.mapper';
import {
  QUIZ_MODERATOR,
  QuizModeratorError,
  type QuizModerator,
} from './quiz-moderator';
import {
  QUIZ_COVER_IMAGE_STORE,
  QUIZ_COVER_INVALID_MESSAGE,
  type QuizCoverImageStore,
  type SignedCoverUrl,
} from './quiz-cover.image-store';
import type { QuizModeration } from '../../generated/prisma/client';
import { QuizzesPolicy } from './quizzes.policy';
import {
  QUIZZES_REPOSITORY,
  type QuizWithQuestions,
  type NewQuizModeration,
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
  private readonly logger = new Logger('QuizzesService');

  constructor(
    @Inject(QUIZZES_REPOSITORY) private readonly repo: QuizzesRepository,
    private readonly policy: QuizzesPolicy,
    private readonly clock: ClockService,
    @Inject(QUIZ_MODERATOR) private readonly moderator: QuizModerator,
    @Inject(QUIZ_COVER_IMAGE_STORE)
    private readonly covers: QuizCoverImageStore,
    private readonly images: QuestionImagesService,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  /**
   * GET /quizzes — thư viện của tôi (T-01, BR-TEA-02). Mẫu đã làm.
   * Ảnh bìa (RB-101): ký một lượt cho cả trang; kho ảnh lỗi thì thẻ không có ảnh, danh sách vẫn trả.
   * Đánh giá (RB-102): chủ quiz thấy số liệu đánh giá quiz của mình (làm tròn, ngưỡng 3 lượt ở displayRatingAverage).
   */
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
    const covers = await this.covers.signedUrls(
      items.flatMap((item) =>
        item.coverImagePath ? [item.coverImagePath] : [],
      ),
    );
    const ratings = await this.repo.ratingStats(items.map((item) => item.id));
    return paginate(
      items.map((item) =>
        toQuizSummary(
          item,
          item.coverImagePath
            ? (covers.get(item.coverImagePath) ?? null)
            : null,
          ratings.get(item.id),
        ),
      ),
      total,
      query,
    );
  }

  /**
   * GET /quizzes/{id} — nội dung đầy đủ cho chủ sở hữu (T-02). Mẫu đã làm.
   * Ảnh bìa (RB-101): URL ký có hạn; bản sửa dùng ảnh bìa của quiz gốc.
   * Giải thích đáp án (RB-103): chủ quiz luôn thấy `explanation` của từng câu (toQuestionInput).
   * Ảnh câu hỏi (RB-155): như mọi thao tác trả QuizDetail, câu có ảnh kèm imageId và URL ký; kho ảnh lỗi vẫn đủ
   * imageId, alt để lưu lại không mất ảnh.
   * openActivityCount (RB-45): số bài giao OPEN cộng số phiên live chưa ENDED dùng quiz; bản sửa đếm theo quiz gốc vì
   * hoạt động gắn với quiz gốc. Web cảnh báo khi bật Công khai mà số này lớn hơn 0, không chặn; updateVisibility không
   * đổi hành vi.
   */
  async get(user: AuthUser, quizId: string): Promise<QuizDetail> {
    const quiz = await this.findOwned(user, quizId);
    const [moderation, cover, openActivityCount] = await Promise.all([
      this.repo.latestModeration(quizId),
      this.coverOf(quiz),
      this.repo.countOpenActivities(quiz.revisionOfId ?? quiz.id),
    ]);
    return this.detail(quiz, moderation, cover, openActivityCount);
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
      questions: [
        toQuestionData({
          text: '',
          options: ['', '', '', ''],
          correctIndex: null,
        }),
      ],
    });
    return toQuizDetail(quiz);
  }

  /**
   * PUT /quizzes/{id} — lưu bản nháp (T-02, BR-TEA-03).
   * Quy tắc: chủ sở hữu; chỉ sửa quiz DRAFT (quiz đã xuất bản sửa qua bản sửa, RB-04);
   * repo.saveDraft trả null thì ném VERSION_CONFLICT để giao diện báo có bản lưu mới hơn.
   * `explanation` được trim và lưu qua toQuestionData/saveDraft; DTO chặn quá QUESTION_EXPLANATION_MAX_LENGTH ký tự.
   * Giải thích không phải đáp án nên không
   *   ảnh hưởng điều kiện xuất bản (validateQuestionInput) và không gửi tới AI kiểm duyệt (RB-99 chỉ xét tên, mô tả,
   *   câu hỏi, lựa chọn) trừ khi chủ dự án đổi RB-99.
   * Ảnh (RB-155): chỉ lưu imageId, alt; ảnh không thuộc quiz gốc (kể cả khi đang lưu bản sửa) thì
   *   QUESTION_IMAGE_NOT_FOUND và không đổi gì, repo.saveDraft kiểm trong giao dịch. Không gửi ảnh tới AI kiểm duyệt.
   */
  async save(
    user: AuthUser,
    quizId: string,
    dto: SaveQuizDto,
  ): Promise<QuizDetail> {
    this.policy.assertCanAuthor(user);
    const quiz = await this.findOwned(user, quizId);
    this.assertDraft(quiz);
    const saved = await this.repo.saveDraft(quizId, dto.version, {
      title: dto.title,
      description: dto.description,
      questions: dto.questions.map(toQuestionData),
    });
    if (!saved)
      throw new AppError(
        'VERSION_CONFLICT',
        'Quiz đã thay đổi. Hãy tải lại trước khi lưu.',
      );
    return this.detail(saved);
  }

  /**
   * POST /quizzes/{id}/images — tải một ảnh cho câu hỏi (T-02, RB-155). Trả ảnh với `alt` rỗng.
   * Quy tắc:
   * - Tài khoản thường, chủ quiz; quiz phải DRAFT, không thì VERSION_CONFLICT như save (sửa trên bản sửa, RB-04).
   * - Ảnh ghi theo quiz gốc, kể cả khi tải lúc soạn bản sửa: xuất bản bản sửa xoá dòng quiz của bản sửa mà ảnh vẫn còn.
   * - Chưa đổi quiz, không tăng version: ảnh vào câu khi PUT /quizzes/{id} gửi imageId.
   * - Loại tệp, dung lượng, lỗi kho: QuestionImagesService.upload.
   */
  async uploadImage(
    user: AuthUser,
    quizId: string,
    file: UploadedQuestionImage | undefined,
  ): Promise<QuestionImageOwnerView> {
    this.policy.assertCanAuthor(user);
    const quiz = await this.findOwned(user, quizId);
    this.assertDraft(quiz);
    return this.images.upload(quiz.revisionOfId ?? quiz.id, file);
  }

  /**
   * PATCH /quizzes/{id} — bật hoặc tắt công khai (T-03, RB-45, RB-99).
   * Quy tắc:
   * - Chủ sở hữu; chỉ quiz gốc PUBLISHED mới công khai được (QUIZ_NOT_PUBLISHED); quiz bị quản trị nền tảng ẩn
   *   (publicHiddenAt) thì QUIZ_PUBLIC_BLOCKED (RB-68).
   * - Bật từ PRIVATE: AI kiểm duyệt; an toàn thì PUBLIC, nghi ngờ hoặc AI lỗi thì PENDING_REVIEW (chưa hiện ở trang
   *   chủ). Đang PUBLIC hay PENDING_REVIEW mà bật lại thì giữ nguyên, không gọi AI.
   * - Tắt: về PRIVATE ngay; đang chờ duyệt thì lần kiểm PENDING chuyển WITHDRAWN.
   */
  async updateVisibility(
    user: AuthUser,
    quizId: string,
    dto: UpdateQuizVisibilityDto,
  ): Promise<QuizDetail> {
    this.policy.assertCanAuthor(user);
    const quiz = await this.findOwned(user, quizId);
    if (dto.visibility === 'PUBLIC') {
      if (quiz.status !== 'PUBLISHED' || quiz.revisionOfId !== null)
        throw new AppError(
          'QUIZ_NOT_PUBLISHED',
          'Chỉ quiz đã xuất bản mới được công khai.',
        );
      this.assertNotHidden(quiz);
      if (quiz.visibility === 'PRIVATE')
        await this.moderateAndShow(quiz, 'MAKE_PUBLIC', user.id);
    } else {
      if (quiz.visibility === 'PENDING_REVIEW')
        await this.repo.withdrawPendingModerations(quizId);
      await this.repo.setVisibility(quizId, 'PRIVATE');
      if (quiz.visibility !== 'PRIVATE')
        this.audit(user.id, 'quiz.visibility_change', quizId, null);
    }
    return this.get(user, quizId);
  }

  /**
   * DELETE /quizzes/{id}.
   * Quy tắc: chủ sở hữu; quiz đã có live hay bài giao thì không xoá (QUIZ_HAS_ACTIVITIES) để giữ báo cáo.
   */
  async remove(user: AuthUser, quizId: string): Promise<void> {
    this.policy.assertCanAuthor(user);
    const quiz = await this.findOwned(user, quizId);
    if ((await this.repo.countActivities(quizId)) > 0)
      throw new AppError(
        'QUIZ_HAS_ACTIVITIES',
        'Không thể xoá quiz đã có hoạt động.',
      );
    await this.repo.delete(quizId);
    if (quiz.coverImagePath) await this.covers.remove([quiz.coverImagePath]);
    this.audit(user.id, 'quiz.delete', quizId, null);
  }

  /**
   * GET /quizzes/{id}/validation — danh sách lỗi trước khi xuất bản (T-03).
   * Quy tắc (RB-01, RB-02): có tên; ít nhất 1 câu; mỗi câu có nội dung, đủ 4 lựa chọn không rỗng,
   * đúng một đáp án (correctIndex 0..3). Lựa chọn có ảnh được để trống chữ; thiếu mô tả ảnh không phải lỗi (RB-155,
   * RB-156). Giống apps/web/src/screens/teacher/validate.ts.
   */
  async validate(user: AuthUser, quizId: string): Promise<QuizValidation> {
    this.policy.assertCanAuthor(user);
    const quiz = await this.findOwned(user, quizId);
    return this.validateContent(quiz);
  }

  /**
   * POST /quizzes/{id}/publish — xuất bản (T-03, RB-03, RB-45).
   * Quy tắc: chủ sở hữu; không phải bản sửa (bản sửa dùng publishRevision); chỉ quiz DRAFT: quiz đã xuất bản thì
   * VERSION_CONFLICT, không đổi gì (sửa quiz đã xuất bản đi qua bản sửa, RB-04; bật, tắt Công khai qua PATCH); còn lỗi
   * thì ném QUIZ_INVALID kèm fieldErrors từ validate(); đặt PUBLISHED, publishedAt = clock.now(), visibility theo dto.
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
    if (quiz.status !== 'DRAFT')
      throw new AppError(
        'VERSION_CONFLICT',
        'Quiz đã xuất bản. Hãy tải lại; muốn sửa nội dung thì tạo bản sửa.',
      );
    this.assertValidContent(quiz);
    if (dto.visibility === 'PUBLIC') this.assertNotHidden(quiz);
    // Xuất bản ở chế độ riêng tư trước; muốn công khai thì qua kiểm duyệt như bật Công khai (RB-99).
    await this.repo.publish(quizId, 'PRIVATE', this.clock.now());
    this.audit(user.id, 'quiz.publish', quizId, null);
    if (dto.visibility === 'PUBLIC') {
      const published = await this.findOwned(user, quizId);
      await this.moderateAndShow(published, 'MAKE_PUBLIC', user.id);
    }
    return this.get(user, quizId);
  }

  /**
   * POST /quizzes/{id}/duplicate — nhân bản (T-01, P-02, RB-45).
   * Quy tắc: policy.assertCanDuplicate; bản sao là nháp riêng tư của người gọi, plays 0, không liên kết
   * bản gốc; tên mặc định "<tên gốc> (bản sao)".
   * Ảnh bìa (RB-101): bản sao dùng lại ảnh bìa của bản gốc bằng một bản chép riêng trong bucket (xoá hay đổi ảnh ở
   * quiz này không ảnh hưởng quiz kia); chép lỗi thì bản sao không có ảnh bìa, nhân bản vẫn thành công. Không chép
   * đánh giá sao (RB-102).
   * Ảnh câu hỏi (RB-157): bản sao có bản ghi ảnh riêng dùng chung tệp với bản gốc, imageId trong câu là bản ghi mới, nên
   * lưu lại được và không phụ thuộc bản gốc. Ảnh nguồn không còn thì câu đó không có ảnh, nhân bản vẫn thành công.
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
      // Tên rỗng hay chỉ khoảng trắng thì dùng tên mặc định.
      title: dto.title?.trim() || `${quiz.title} (bản sao)`,
      description: quiz.description,
      questions: quiz.questions.map((question) =>
        toQuestionData(toQuestionDraft(question)),
      ),
    });
    if (!quiz.coverImagePath) return this.detail(copy);
    let copyPath: string;
    try {
      copyPath = await this.covers.copy(quiz.coverImagePath, copy.id);
    } catch {
      // Chép ảnh lỗi: bản sao không có ảnh bìa, nhân bản vẫn thành công (RB-101).
      return this.detail(copy);
    }
    const withCover = await this.repo.setCoverImagePath(copy.id, copyPath);
    return this.detail(withCover, null, await this.coverOf(withCover));
  }

  /**
   * PUT /quizzes/{id}/cover — tải ảnh bìa, thay ảnh cũ (BR-22, RB-101). Trả QuizDetail kèm URL ảnh có hạn.
   * Quy tắc:
   * - Tài khoản thường (policy.assertCanAuthor, RB-43); chủ quiz (findOwned: QUIZ_NOT_FOUND, NOT_OWNER).
   * - Bản sửa (revisionOfId khác null) không có ảnh bìa riêng: VERSION_CONFLICT "Bản sửa dùng ảnh bìa của quiz gốc.".
   * - Mọi trạng thái khác đều đổi được: nháp, đã xuất bản, đang công khai, chờ duyệt, bị ẩn (RB-68). Ảnh bìa không
   *   phải nội dung câu hỏi: không cần bản sửa (RB-04), không tăng version, không gọi AI kiểm duyệt (RB-99 chỉ xét
   *   chữ); quiz đang công khai hiện ảnh mới ngay, ảnh vi phạm xử lý qua báo cáo (RB-67, RB-68).
   * - Thiếu `file`, `mimetype` ngoài QUIZ_COVER_MIME_TYPES hay `size` lớn hơn QUIZ_COVER_MAX_BYTES:
   *   QUIZ_COVER_INVALID "Ảnh bìa phải là JPEG, PNG hoặc WebP, tối đa 2 MB.".
   * - covers.put(quiz.id, file.buffer) kiểm định dạng thật (`jpeg`, `png`, `webp`) trước khi xoay EXIF, thu về 1600 px,
   *   nén WebP, bỏ metadata. Định dạng ngoài danh sách (GIF, SVG, TIFF...) ném lại nguyên `AppError('QUIZ_COVER_INVALID')`;
   *   lỗi không phải AppError (sharp không đọc được, tệp hỏng dù đúng đuôi): QUIZ_COVER_INVALID "Không đọc được ảnh này.";
   *   AppError (FILE_STORAGE_UNAVAILABLE) ném lại nguyên.
   * - repo.setCoverImagePath(quiz.id, path); ghi database lỗi thì covers.remove([path]) rồi ném lại (không để ảnh
   *   mồ côi). Ghi xong mới covers.remove([đường dẫn cũ]) nếu có.
   * - Trả this.get(user, quizId) (kèm moderation và URL ký mới).
   */
  async putCover(
    user: AuthUser,
    quizId: string,
    file: UploadedCoverFile | undefined,
  ): Promise<QuizDetail> {
    const quiz = await this.findCoverOwner(user, quizId);
    if (
      !file ||
      !(QUIZ_COVER_MIME_TYPES as readonly string[]).includes(file.mimetype) ||
      file.size > QUIZ_COVER_MAX_BYTES
    )
      throw new AppError('QUIZ_COVER_INVALID', QUIZ_COVER_INVALID_MESSAGE);
    let path: string;
    try {
      path = await this.covers.put(quiz.id, file.buffer);
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError('QUIZ_COVER_INVALID', 'Không đọc được ảnh này.');
    }
    try {
      await this.repo.setCoverImagePath(quiz.id, path);
    } catch (error) {
      await this.covers.remove([path]);
      throw error;
    }
    if (quiz.coverImagePath) await this.covers.remove([quiz.coverImagePath]);
    return this.get(user, quizId);
  }

  /**
   * DELETE /quizzes/{id}/cover — gỡ ảnh bìa (RB-101). Trả QuizDetail (coverImageUrl null).
   * Quy tắc:
   * - Quyền và bản sửa như putCover.
   * - Chưa có ảnh bìa thì trả chi tiết luôn, không lỗi (gọi lặp an toàn).
   * - repo.setCoverImagePath(quiz.id, null) rồi covers.remove([đường dẫn cũ]); xoá trong bucket lỗi chỉ ghi log.
   */
  async removeCover(user: AuthUser, quizId: string): Promise<QuizDetail> {
    const quiz = await this.findCoverOwner(user, quizId);
    if (quiz.coverImagePath) {
      await this.repo.setCoverImagePath(quiz.id, null);
      await this.covers.remove([quiz.coverImagePath]);
    }
    return this.get(user, quizId);
  }

  /**
   * GET /quizzes/{id}/revision — bản sửa đang có; không có thì REVISION_NOT_FOUND. Chủ sở hữu.
   * Trả kèm URL ảnh bìa của quiz gốc (bản sửa không có ảnh bìa riêng, RB-101).
   */
  async getRevision(user: AuthUser, quizId: string): Promise<QuizDetail> {
    this.policy.assertCanAuthor(user);
    const quiz = await this.findOwned(user, quizId);
    const revision = await this.repo.findRevisionOf(quizId);
    if (!revision)
      throw new AppError('REVISION_NOT_FOUND', 'Chưa có bản sửa của quiz.');
    return this.detail(revision, null, await this.coverOf(quiz));
  }

  /**
   * POST /quizzes/{id}/revision — tạo bản sửa của quiz đã xuất bản (T-02, RB-04).
   * Quy tắc: chủ sở hữu; quiz phải PUBLISHED (QUIZ_NOT_PUBLISHED); đã có bản sửa thì trả bản đó.
   * Câu giữ nguyên ảnh (cùng imageId) vì bản sửa dùng chung ảnh của quiz gốc (RB-157).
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
    if (existing) return this.detail(existing);
    const revision = await this.repo.createDraft(
      user.id,
      {
        title: quiz.title,
        description: quiz.description,
        questions: quiz.questions.map((question) =>
          toQuestionData(toQuestionDraft(question)),
        ),
      },
      quizId,
    );
    return this.detail(revision);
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
    this.audit(user.id, 'quiz.publish', quizId, null);
    const updated = await this.findOwned(user, quizId);
    if (updated.visibility === 'PUBLIC') {
      // Quiz đang công khai: kiểm nội dung mới nhưng AI không tự ẩn (RB-99); nghi ngờ thì vào hàng chờ của quản
      // trị nền tảng, quiz vẫn hiện cho tới khi có quyết định.
      const result = await this.runModeration(updated);
      await this.repo.recordModeration(
        this.moderationRecord(updated, 'REVISION', result),
      );
    } else if (updated.visibility === 'PENDING_REVIEW') {
      // Đang chờ duyệt mà nội dung đổi: kiểm lại nội dung mới, lần chờ cũ chuyển WITHDRAWN.
      await this.moderateAndShow(updated, 'MAKE_PUBLIC', user.id);
      return this.get(user, quizId);
    }
    return this.detail(updated, await this.repo.latestModeration(quizId));
  }

  /** QuizDetail kèm URL ký của ảnh câu hỏi (RB-155). */
  private async detail(
    quiz: QuizWithQuestions,
    moderation: QuizModeration | null = null,
    cover: SignedCoverUrl | null = null,
    openActivityCount = 0,
  ): Promise<QuizDetail> {
    const images = await this.images.resolve(questionImageIds(quiz.questions));
    return toQuizDetail(quiz, moderation, cover, openActivityCount, images);
  }

  /** Nội dung và ảnh chỉ đổi được khi còn nháp (RB-04). */
  private assertDraft(quiz: QuizWithQuestions): void {
    if (quiz.status !== 'DRAFT')
      throw new AppError(
        'VERSION_CONFLICT',
        'Quiz đã xuất bản; hãy tạo bản sửa.',
      );
  }

  private assertNotHidden(quiz: QuizWithQuestions): void {
    if (quiz.publicHiddenAt !== null)
      throw new AppError(
        'QUIZ_PUBLIC_BLOCKED',
        'Quiz đã bị quản trị nền tảng ẩn khỏi trang công khai, không bật Công khai lại được.',
      );
  }

  /** Gọi AI kiểm duyệt; lỗi, hết hạn mức hay chưa cấu hình thành verdict ERROR (quiz chờ người duyệt). */
  private async runModeration(quiz: QuizWithQuestions): Promise<{
    verdict: NewQuizModeration['verdict'];
    categories: string[];
    reason: string;
    model: string | null;
  }> {
    try {
      const result = await this.moderator.check(toModerationInput(quiz));
      await this.repo
        .logModerationCall({
          model: result.model,
          units: result.units,
          costUsd: result.costUsd,
          ok: true,
          errorCode: null,
          accountId: quiz.ownerId,
          inputTokens: result.inputTokens,
          outputTokens: result.outputTokens,
          latencyMs: result.latencyMs,
        })
        .catch(() => undefined);
      return {
        verdict: result.verdict,
        categories: result.categories,
        reason: result.reason,
        model: result.model,
      };
    } catch (error) {
      const code =
        error instanceof QuizModeratorError ? error.code : 'API_ERROR';
      const model = error instanceof QuizModeratorError ? error.model : null;
      const usage = error instanceof QuizModeratorError ? error.usage : null;
      if (model)
        await this.repo
          .logModerationCall({
            model,
            units: usage?.units ?? 0,
            costUsd: usage?.costUsd ?? 0,
            ok: false,
            errorCode: code,
            accountId: quiz.ownerId,
            inputTokens: usage?.inputTokens ?? null,
            outputTokens: usage?.outputTokens ?? null,
            latencyMs: usage?.latencyMs ?? null,
          })
          .catch(() => undefined);
      return {
        verdict: 'ERROR',
        categories: [],
        reason:
          code === 'NOT_CONFIGURED'
            ? 'Chưa cấu hình AI kiểm duyệt.'
            : `AI kiểm duyệt lỗi (${code}).`,
        model,
      };
    }
  }

  private moderationRecord(
    quiz: QuizWithQuestions,
    trigger: NewQuizModeration['trigger'],
    result: Awaited<ReturnType<QuizzesService['runModeration']>>,
  ): NewQuizModeration {
    return {
      quizId: quiz.id,
      quizVersion: quiz.version,
      trigger,
      verdict: result.verdict,
      categories: result.categories,
      aiReason: result.reason,
      aiModel: result.model,
      checkedAt: this.clock.now(),
      status: result.verdict === 'SAFE' ? 'AUTO_APPROVED' : 'PENDING',
    };
  }

  /**
   * Kiểm duyệt rồi đặt PUBLIC (an toàn) hoặc PENDING_REVIEW (nghi ngờ, lỗi) và ghi lần kiểm (RB-99, DR-28).
   * Chỉ ghi khi quiz còn đúng như lúc đọc trước khi gọi AI; quiz đổi trong lúc AI chạy (chủ quiz sửa, tắt Công khai,
   * quản trị ẩn) thì bỏ kết quả, ghi log, không báo lỗi: response đọc lại trạng thái mới nhất.
   */
  private async moderateAndShow(
    quiz: QuizWithQuestions,
    trigger: NewQuizModeration['trigger'],
    actorId: string,
  ): Promise<void> {
    const result = await this.runModeration(quiz);
    const visibility = result.verdict === 'SAFE' ? 'PUBLIC' : 'PENDING_REVIEW';
    const applied = await this.repo.applyModerationResult({
      quizId: quiz.id,
      expected: {
        version: quiz.version,
        visibility: quiz.visibility,
        updatedAt: quiz.updatedAt,
      },
      visibility,
      moderation: this.moderationRecord(quiz, trigger, result),
    });
    if (!applied) {
      this.logger.warn(
        `Bỏ kết quả AI kiểm duyệt quiz ${quiz.id} (version ${quiz.version}): quiz đã đổi trong lúc AI chạy.`,
      );
      return;
    }
    if (quiz.visibility !== visibility)
      this.audit(actorId, 'quiz.visibility_change', quiz.id, null);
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
    quiz.questions.forEach((question, i) =>
      issues.push(
        ...validateQuestionInput(
          {
            ...toQuestionInput(question),
            ...(['SINGLE_CHOICE', 'MULTIPLE_CHOICE'].includes(question.type)
              ? { options: question.options }
              : {}),
          },
          i,
          mediaOf(question),
        ),
      ),
    );
    return { valid: issues.length === 0, issues };
  }

  /** Chủ quiz đổi ảnh bìa: tài khoản thường, chủ sở hữu, không phải bản sửa (RB-101). */
  private async findCoverOwner(
    user: AuthUser,
    quizId: string,
  ): Promise<QuizWithQuestions> {
    this.policy.assertCanAuthor(user);
    const quiz = await this.findOwned(user, quizId);
    if (quiz.revisionOfId !== null)
      throw new AppError(
        'VERSION_CONFLICT',
        'Bản sửa dùng ảnh bìa của quiz gốc.',
      );
    return quiz;
  }

  /**
   * URL ký của ảnh bìa (RB-101); bản sửa lấy ảnh của quiz gốc. Kho ảnh lỗi thì ghi log và trả null để chi tiết quiz
   * vẫn mở được (editor không hỏng vì kho ảnh).
   */
  private async coverOf(
    quiz: QuizWithQuestions,
  ): Promise<SignedCoverUrl | null> {
    let path = quiz.coverImagePath;
    if (quiz.revisionOfId !== null)
      path =
        (await this.repo.findById(quiz.revisionOfId))?.coverImagePath ?? null;
    if (!path) return null;
    try {
      return await this.covers.signedUrl(path);
    } catch (error) {
      this.logger.warn(
        `Không ký được ảnh bìa quiz ${quiz.id}: ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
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

  /** Phát sau khi ghi thành công; không đưa thông tin cá nhân hoặc nội dung bài vào audit. */
  private audit(
    actorId: string | null,
    action: AuditAction,
    targetId: string,
    orgId: string | null,
  ): void {
    const event: AuditActionEvent = { actorId, action, targetId, orgId };
    this.events?.emit(EVENTS.auditAction, event);
  }
}
