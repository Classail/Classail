import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isUUID } from 'class-validator';
import {
  correctAnswerOf,
  displayRatingAverage,
  gradeAnswer,
  validateAnswerValue,
  type AnswerValue,
  type AnyQuestionSnapshot,
  type Paginated,
  type PracticeAnswerResponse,
  type PublicQuizDetail,
  type PublicQuizSummary,
  type QuizRatingState,
  type QuizReportReceipt,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { paginate, toOrderBy, toSkipTake } from '../../common/http/paginated';
import type { Env } from '../../config/env.validation';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { questionImageIds, toQuestionInput } from '../../common/questions';
import {
  toPracticeSnapshot,
  toPublicQuizDetail,
  toPublicQuizSummary,
} from './public-quizzes.mapper';
import type {
  PracticeAnswerDto,
  PublicQuizQueryDto,
  RateQuizDto,
  ReportQuizDto,
} from './public-quizzes.dto';
import { PublicQuizzesPolicy } from './public-quizzes.policy';
import { QuestionImagesService } from '../question-images/question-images.service';
import {
  QUIZ_COVER_IMAGE_STORE,
  type QuizCoverImageStore,
  type SignedCoverUrl,
} from '../quizzes/quiz-cover.image-store';
import {
  PUBLIC_QUIZZES_REPOSITORY,
  type PublicQuizWithQuestions,
  type PublicQuizzesRepository,
} from './public-quizzes.repository';

/** Dạng slug publicSlugOf tạo ra, kèm số khi trùng (RB-152); chuỗi khác dạng thì khỏi hỏi database. */
const SLUG_RE = /^(?=.{1,80}$)[a-z0-9]+(-[a-z0-9]+)*$/;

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
    // Ảnh bìa quiz (RB-101), cùng bucket `quiz-covers` với mô-đun quizzes.
    @Inject(QUIZ_COVER_IMAGE_STORE)
    private readonly covers: QuizCoverImageStore,
    private readonly images: QuestionImagesService,
  ) {}

  /**
   * GET /public-quizzes — danh sách quiz công khai (C-01, P-01, BR-GST-06).
   * Quy tắc:
   * - chỉ quiz PUBLISHED và PUBLIC (RB-45); tắt công khai thì biến khỏi danh sách ngay;
   * - `q` (bỏ khoảng trắng hai đầu, rỗng thì như không tìm) tìm trong tên quiz, mô tả và tên tác giả, không phân
   *   biệt hoa thường và dấu tiếng Việt (repository); sort mặc định "-plays", cho phép plays, updatedAt, title
   *   (toOrderBy ở common/http/paginated.ts), phân trang bằng toSkipTake và paginate, thứ tự ổn định giữa các trang;
   * - chỉ tên hiển thị của tác giả, không email (RB-45) — toPublicQuizSummary;
   * - mỗi thẻ có URL ảnh bìa có hạn (RB-101) và ratingAverage, ratingCount (RB-102; dưới 3 lượt thì ratingAverage
   *   null). Kho ảnh lỗi thì thẻ không có ảnh, danh sách vẫn trả.
   */
  async list(query: PublicQuizQueryDto): Promise<Paginated<PublicQuizSummary>> {
    const { items, total } = await this.repo.listPublic({
      q: query.q?.trim() || undefined,
      ...toSkipTake(query),
      orderBy: toOrderBy(query.sort, ['plays', 'updatedAt', 'title'], {
        plays: 'desc',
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
        toPublicQuizSummary(item, {
          cover: item.coverImagePath
            ? (covers.get(item.coverImagePath) ?? null)
            : null,
          rating: ratings.get(item.id),
        }),
      ),
      total,
      query,
    );
  }

  /**
   * GET /public-quizzes/{id hoặc slug} — thông tin và câu hỏi để tự chơi (P-02).
   * Quy tắc:
   * - nhận slug của trang tự chơi, hoặc id cho link gửi từ trước (RB-152); chuỗi không đúng dạng nào thì QUIZ_NOT_PUBLIC;
   * - không có quiz, hoặc quiz không PUBLISHED và PUBLIC thì QUIZ_NOT_PUBLIC (findPlayable, RB-45);
   * - câu hỏi không có đáp án (RB-16) — toPublicQuizDetail;
   * - ảnh của câu và lựa chọn có URL ký, không có imageId (RB-157), lấy một lượt cho cả quiz; kho ảnh lỗi thì trang vẫn mở
   *   (RB-156). Danh sách quiz và lượt chấm câu không lấy ảnh;
   * - URL ảnh bìa có hạn (RB-101), ratingAverage, ratingCount và `myRating` của tài khoản đang xem (RB-102; khách
   *   thì null). Route mở: `user` chỉ có khi request kèm token hợp lệ.
   */
  async get(quizRef: string, user?: AuthUser): Promise<PublicQuizDetail> {
    const quiz = await this.findPlayable(quizRef);
    const cover = await this.coverOf(quiz.coverImagePath);
    const [stats, mine, images] = await Promise.all([
      this.repo.ratingStats([quiz.id]),
      user ? this.repo.findRating(quiz.id, user.id) : Promise.resolve(null),
      this.images.resolve(questionImageIds(quiz.questions)),
    ]);
    return toPublicQuizDetail(quiz, images, {
      cover,
      rating: stats.get(quiz.id),
      myRating: mine?.stars ?? null,
    });
  }

  /**
   * POST /public-quizzes/{id}/practice-answers — chấm một câu khi tự chơi (P-02, RB-45).
   * Quy tắc:
   * - khách và tài khoản thường; tài khoản quản trị tổ chức thì REGULAR_ACCOUNT_ONLY (policy.assertCanPractice, RB-43);
   * - quiz phải chơi được, sai thì QUIZ_NOT_PUBLIC (findPlayable);
   * - questionIndex ngoài số câu thì VALIDATION_FAILED kèm fieldErrors [{ field: 'questionIndex' }];
   * - mọi dạng câu (SCRUM-283): câu trả lời là `response`, không có thì `{ choice }`; thiếu hoặc sai cấu trúc so với
   *   dạng câu (validateAnswerValue) thì VALIDATION_FAILED kèm fieldErrors [{ field: 'response' }];
   * - lựa chọn chỉ có ảnh (để trống chữ) chọn và chấm như lựa chọn khác: chấm theo vị trí, không theo chữ;
   * - chấm bằng gradeAnswer trên toPracticeSnapshot (cùng thứ tự trộn với GET /public-quizzes/{id}), giống bài giao
   *   và live; câu đã xuất bản mà thiếu đáp án thì QUIZ_INVALID, không chấm bừa;
   * - trả { correct, grade, correctIndex, correctAnswer, explanation } của đúng câu đó, không gửi đáp án hay giải
   *   thích câu khác; correctIndex chỉ có với câu chọn một và Đúng/Sai; giải thích hiện cùng lúc với đáp án đúng
   *   (RB-45, RB-103);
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
    if (!hasAnswerKey(question)) {
      throw new AppError('QUIZ_INVALID', 'Quiz chưa có đáp án cho câu này.');
    }
    const snapshot = toPracticeSnapshot(question);
    const answer = this.practiceAnswerOf(snapshot, dto);
    const grade = gradeAnswer(snapshot, answer);
    const correctAnswer = correctAnswerOf(snapshot);
    return {
      correct: grade === 'CORRECT',
      grade,
      correctIndex:
        correctAnswer && 'choice' in correctAnswer
          ? correctAnswer.choice
          : null,
      correctAnswer,
      // Chỉ câu vừa chấm được nhận giải thích; GET /public-quizzes/{id} vẫn đi qua toQuestionForPlayer.
      explanation: question.explanation ?? null,
    };
  }

  /**
   * POST /public-quizzes/{id}/plays — ghi một lượt chơi xong (P-02, RB-45, RB-102). Trả 204.
   * Web (Practice.tsx) gọi khi người chơi bấm qua câu cuối, tức lúc chơi xong, không phải lúc bắt đầu.
   * Quy tắc:
   * - khách và tài khoản thường; tài khoản quản trị tổ chức thì REGULAR_ACCOUNT_ONLY (policy.assertCanPractice, RB-43);
   * - quiz phải chơi được, sai thì QUIZ_NOT_PUBLIC (findPlayable);
   * - tăng plays thêm 1 (repo.incrementPlays) cho mọi người chơi, kể cả khách; không tạo lượt làm, không lưu điểm
   *   (RB-45);
   * - có tài khoản đăng nhập (route mở, `user` có khi request kèm token) thì thêm repo.recordAccountPlay({ quizId,
   *   accountId: user.id, at: clock.now() }) để tài khoản đó được đánh giá sao (RB-102); chủ quiz cũng được ghi (không
   *   ảnh hưởng gì vì chủ quiz không đánh giá). Khách không ghi gì thêm.
   */
  async recordPlay(user: AuthUser | undefined, quizId: string): Promise<void> {
    this.policy.assertCanPractice(user);
    const quiz = await this.findPlayable(quizId);
    await this.repo.incrementPlays(quiz.id);
    if (user)
      await this.repo.recordAccountPlay({
        quizId: quiz.id,
        accountId: user.id,
        at: this.clock.now(),
      });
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

  /**
   * PUT /public-quizzes/{quizId}/rating — chấm hoặc đổi số sao quiz công khai (P-02, BR-23, RB-102). Trả 200
   * QuizRatingState (myRating, ratingAverage, ratingCount sau khi ghi).
   * Quy tắc:
   * - Cần đăng nhập (controller không có @Public): khách nhận 401 UNAUTHENTICATED.
   * - Tài khoản quản trị tổ chức không tự chơi nên không đánh giá: policy.assertCanPractice(user) (REGULAR_ACCOUNT_ONLY,
   *   RB-43).
   * - Quiz phải đang chơi được: findPlayable(quizId) (PUBLISHED, PUBLIC, chưa bị ẩn); không thì QUIZ_NOT_PUBLIC. Quiz
   *   riêng tư, chờ duyệt, nháp hay bị ẩn (RB-68) không nhận đánh giá mới; đánh giá cũ giữ nguyên trong database.
   * - Chủ quiz đánh giá quiz của mình: QUIZ_RATING_NOT_ALLOWED "Không thể đánh giá quiz của chính bạn.".
   * - Chỉ tài khoản đã tự chơi xong quiz khi đang đăng nhập (repo.hasCompletedPlay, bảng quiz_plays do recordPlay
   *   ghi): chưa có thì QUIZ_RATING_NOT_ALLOWED "Hãy chơi hết quiz trước khi đánh giá.". Lượt chơi khi còn là khách
   *   không tính (không biết là ai).
   * - `stars` là số nguyên 1..5 (RateQuizDto; sai thì 400 VALIDATION_FAILED).
   * - repo.upsertRating({ quizId, accountId: user.id, stars, at: clock.now() }): mỗi tài khoản một đánh giá cho mỗi
   *   quiz, gửi lại thì thay số sao (gửi đồng thời không tạo hai dòng).
   * - Trả myRating = stars, ratingAverage = displayRatingAverage(trung bình, số lượt) (làm tròn 1 chữ số; dưới
   *   QUIZ_RATING_MIN_COUNT_TO_SHOW lượt thì null), ratingCount từ repo.ratingStats([quizId]).
   */
  async rate(
    user: AuthUser,
    quizId: string,
    dto: RateQuizDto,
  ): Promise<QuizRatingState> {
    this.policy.assertCanPractice(user);
    const quiz = await this.findPlayable(quizId);
    if (quiz.ownerId === user.id)
      throw new AppError(
        'QUIZ_RATING_NOT_ALLOWED',
        'Không thể đánh giá quiz của chính bạn.',
      );
    if (!(await this.repo.hasCompletedPlay(quiz.id, user.id)))
      throw new AppError(
        'QUIZ_RATING_NOT_ALLOWED',
        'Hãy chơi hết quiz trước khi đánh giá.',
      );
    const rating = await this.repo.upsertRating({
      quizId: quiz.id,
      accountId: user.id,
      stars: dto.stars,
      at: this.clock.now(),
    });
    return this.ratingState(quiz.id, rating.stars);
  }

  /**
   * DELETE /public-quizzes/{quizId}/rating — gỡ đánh giá của mình (P-02, RB-102). Trả 200 QuizRatingState với
   * myRating null.
   * Quy tắc:
   * - Cần đăng nhập; tài khoản quản trị tổ chức thì REGULAR_ACCOUNT_ONLY như rate().
   * - Quiz không còn công khai hay bị ẩn: vẫn gỡ được đánh giá của chính mình (chỉ chặn đánh giá mới), nên không gọi
   *   findPlayable; quiz không tồn tại thì QUIZ_NOT_PUBLIC (repo.findById null), cùng mã như các route khác để không
   *   lộ quiz riêng tư.
   * - repo.deleteRating(quizId, user.id); chưa có đánh giá thì vẫn trả 200 (gọi lặp an toàn).
   * - Trả myRating null cùng ratingAverage, ratingCount mới (repo.ratingStats, displayRatingAverage).
   */
  async removeRating(user: AuthUser, quizId: string): Promise<QuizRatingState> {
    this.policy.assertCanPractice(user);
    const quiz = await this.repo.findById(quizId);
    if (!quiz)
      throw new AppError('QUIZ_NOT_PUBLIC', 'Quiz không còn công khai.');
    await this.repo.deleteRating(quiz.id, user.id);
    return this.ratingState(quiz.id, null);
  }

  /** Câu trả lời tự chơi: `response` hoặc `{ choice }`, kiểm tra cấu trúc theo dạng câu như live (không lộ đáp án). */
  private practiceAnswerOf(
    snapshot: AnyQuestionSnapshot,
    dto: PracticeAnswerDto,
  ): AnswerValue {
    const answer =
      dto.response ??
      (dto.choice === undefined ? null : { choice: dto.choice });
    const issues = validateAnswerValue(snapshot, answer);
    if (!answer || issues.length)
      throw new AppError(
        'VALIDATION_FAILED',
        'Câu trả lời chưa hợp lệ.',
        issues.map((message) => ({ field: 'response', message })),
      );
    return answer;
  }

  /** Đánh giá của mình và số liệu mới của quiz sau khi ghi (RB-102). */
  private async ratingState(
    quizId: string,
    myRating: number | null,
  ): Promise<QuizRatingState> {
    const stats = (await this.repo.ratingStats([quizId])).get(quizId);
    return {
      myRating,
      ratingAverage: displayRatingAverage(
        stats?.average ?? null,
        stats?.count ?? 0,
      ),
      ratingCount: stats?.count ?? 0,
    };
  }

  /** URL ký ảnh bìa (RB-101); kho ảnh lỗi thì null để trang tự chơi vẫn mở được. */
  private async coverOf(path: string | null): Promise<SignedCoverUrl | null> {
    if (!path) return null;
    return (await this.covers.signedUrls([path])).get(path) ?? null;
  }

  /** Khung dựng sẵn: tìm quiz theo id hoặc slug, không có thì QUIZ_NOT_PUBLIC, không công khai thì policy ném QUIZ_NOT_PUBLIC. */
  private async findPlayable(
    quizRef: string,
  ): Promise<PublicQuizWithQuestions> {
    const quiz = isUUID(quizRef)
      ? await this.repo.findById(quizRef)
      : SLUG_RE.test(quizRef)
        ? await this.repo.findBySlug(quizRef)
        : null;
    if (!quiz)
      throw new AppError('QUIZ_NOT_PUBLIC', 'Quiz không còn công khai.');
    this.policy.assertPlayable(quiz);
    return quiz;
  }
}

/**
 * Câu có đủ đáp án để chấm. toQuestionSnapshot điền mặc định cho câu chọn một, Đúng/Sai thiếu đáp án nên phải kiểm
 * tra trên hàng gốc; quiz đã xuất bản luôn đủ (validateQuestion), đây chỉ là chốt chặn dữ liệu hỏng.
 */
function hasAnswerKey(question: PublicQuizWithQuestions['questions'][number]) {
  const input = toQuestionInput(question);
  switch (input.type) {
    case undefined:
    case 'SINGLE_CHOICE':
      return input.correctIndex !== null;
    case 'TRUE_FALSE':
      return input.correct !== null;
    case 'MULTIPLE_CHOICE':
      return input.correctIndexes.length > 0;
    case 'FILL_IN':
      return input.acceptedAnswers.length > 0;
    default:
      return true;
  }
}
