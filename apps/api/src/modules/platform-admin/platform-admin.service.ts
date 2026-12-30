import { Inject, Injectable, Optional } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type {
  AuditLogEntry,
  ModerationQueueItem,
  Paginated,
  PlatformQuizView,
  ReportQueueItem,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import type { Locale } from '../../generated/prisma/client';
import { AppError } from '../../common/errors/app-error';
import { EVENTS, type AuditActionEvent } from '../../common/events';
import { paginate, toSkipTake } from '../../common/http/paginated';
import type { PageQueryDto } from '../../common/http/pagination.dto';
import { questionImageIds } from '../../common/questions';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { QuestionImagesService } from '../question-images/question-images.service';
import type {
  AuditLogQueryDto,
  PlatformDecisionDto,
} from './platform-admin.dto';
import {
  toAuditLogEntry,
  toModerationQueueItem,
  toPlatformQuizView,
  toReportQueueItem,
} from './platform-admin.mapper';
import {
  PLATFORM_ADMIN_REPOSITORY,
  type OwnerNotice,
  type PlatformAdminRepository,
} from './platform-admin.repository';

/**
 * Chữ thông báo gửi chủ quiz theo ngôn ngữ giao diện của chủ quiz (Account.locale). Tên quiz và lý do quản trị nhập
 * giữ nguyên văn.
 */
const NOTICE: Record<
  Locale,
  {
    approved: (title: string, publish: boolean) => OwnerNoticeText;
    rejected: (title: string, reason: string) => OwnerNoticeText;
    hidden: (title: string, reason: string) => OwnerNoticeText;
    unhidden: (title: string) => OwnerNoticeText;
  }
> = {
  VI: {
    approved: (title, publish) => ({
      title: 'Quiz đã được duyệt',
      text: publish
        ? `Quiz "${title}" đã được duyệt và hiện ở trang chủ.`
        : `Bản sửa của quiz "${title}" đã được duyệt.`,
    }),
    rejected: (title, reason) => ({
      title: 'Quiz chưa được công khai',
      text: `Quiz "${title}" chưa được công khai. Lý do: ${reason}`,
    }),
    hidden: (title, reason) => ({
      title: 'Quiz bị ẩn khỏi trang công khai',
      text: `Quiz "${title}" bị ẩn khỏi trang công khai và không bật Công khai lại được. Bạn vẫn dùng quiz cho lớp và live của mình. Lý do: ${reason}`,
    }),
    unhidden: (title) => ({
      title: 'Quiz được bỏ ẩn',
      text: `Quiz "${title}" đã được bỏ ẩn. Bạn có thể bật Công khai lại; quiz sẽ được kiểm duyệt trước khi hiện ở trang chủ.`,
    }),
  },
  EN: {
    approved: (title, publish) => ({
      title: 'Quiz approved',
      text: publish
        ? `Quiz "${title}" was approved and now appears on the home page.`
        : `The revision of quiz "${title}" was approved.`,
    }),
    rejected: (title, reason) => ({
      title: 'Quiz not made public',
      text: `Quiz "${title}" was not made public. Reason: ${reason}`,
    }),
    hidden: (title, reason) => ({
      title: 'Quiz hidden from public pages',
      text: `Quiz "${title}" was hidden from public pages and can't be made public again. You can still use it for your classes and live sessions. Reason: ${reason}`,
    }),
    unhidden: (title) => ({
      title: 'Quiz unhidden',
      text: `Quiz "${title}" was unhidden. You can turn Public on again; the quiz will be reviewed before it appears on the home page.`,
    }),
  },
};

type OwnerNoticeText = Omit<OwnerNotice, 'accountId'>;

/**
 * Use case của quản trị nền tảng (F52, BRD v1.0 BR-15, BR-21, RB-67, RB-68, RB-98, Q15).
 * Quy tắc chung:
 * - Chỉ tài khoản có cờ isPlatformAdmin (đội vận hành đặt bằng SQL); người khác, kể cả quản trị tổ chức, nhận
 *   403 PLATFORM_ADMIN_ONLY. Quản trị nền tảng vẫn là tài khoản thường ở các màn khác.
 * - Mỗi quyết định gửi thông báo trong ứng dụng cho chủ quiz (chữ theo ngôn ngữ của chủ quiz, NOTICE) và phát
 *   EVENTS.auditAction (RB-69).
 */
@Injectable()
export class PlatformAdminService {
  constructor(
    @Inject(PLATFORM_ADMIN_REPOSITORY)
    private readonly repo: PlatformAdminRepository,
    private readonly clock: ClockService,
    private readonly images: QuestionImagesService,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  /** GET /platform-admin/moderation-queue — lần kiểm PENDING, cũ nhất trước (RB-99). */
  async moderationQueue(
    user: AuthUser,
    query: PageQueryDto,
  ): Promise<Paginated<ModerationQueueItem>> {
    this.assertPlatformAdmin(user);
    const { skip, take } = toSkipTake(query);
    const { items, total } = await this.repo.listPendingModerations(skip, take);
    return paginate(items.map(toModerationQueueItem), total, query);
  }

  /** GET /platform-admin/report-queue — quiz có báo cáo chưa xử lý (RB-67). */
  async reportQueue(
    user: AuthUser,
    query: PageQueryDto,
  ): Promise<Paginated<ReportQueueItem>> {
    this.assertPlatformAdmin(user);
    const { skip, take } = toSkipTake(query);
    const { items, total } = await this.repo.listReportQueue(skip, take);
    return paginate(items.map(toReportQueueItem), total, query);
  }

  /**
   * GET /platform-admin/quizzes/{quizId} — nội dung, lịch sử kiểm duyệt, báo cáo (không có người báo cáo). Câu có ảnh trả
   * như QuizDetail, có imageId và URL ký (RB-155); mọi thao tác bên dưới trả quiz qua hàm này.
   */
  async getQuiz(user: AuthUser, quizId: string): Promise<PlatformQuizView> {
    this.assertPlatformAdmin(user);
    const quiz = await this.findQuiz(quizId);
    return toPlatformQuizView(
      quiz,
      await this.images.resolve(questionImageIds(quiz.questions)),
    );
  }

  /**
   * POST /platform-admin/moderations/{id}/approve — cho công khai (RB-98, RB-99).
   * Quy tắc:
   * - Lần kiểm phải PENDING (MODERATION_ALREADY_DECIDED).
   * - MAKE_PUBLIC: quiz phải còn PENDING_REVIEW và đúng phiên bản nội dung đã kiểm (MODERATION_OUTDATED); duyệt thì
   *   quiz sang PUBLIC. REVISION: quiz đang công khai, chỉ ghi APPROVED.
   * - Repository kiểm lại hai điều kiện trên ngay khi ghi: quản trị khác vừa quyết định thì 409
   *   MODERATION_ALREADY_DECIDED, quiz vừa đổi thì 409 MODERATION_OUTDATED; khi đó không ghi nhật ký thao tác.
   */
  async approve(
    user: AuthUser,
    moderationId: string,
  ): Promise<PlatformQuizView> {
    this.assertPlatformAdmin(user);
    const m = await this.findPending(moderationId);
    const publish = m.trigger === 'MAKE_PUBLIC';
    if (
      publish &&
      (m.quiz.visibility !== 'PENDING_REVIEW' ||
        m.quiz.version !== m.quizVersion)
    )
      throw new AppError(
        'MODERATION_OUTDATED',
        'Quiz đã đổi nội dung hoặc chủ quiz đã tắt Công khai; lần kiểm này không còn áp dụng.',
      );
    await this.repo.approve({
      moderationId,
      quizId: m.quizId,
      quizVersion: m.quizVersion,
      publish,
      adminId: user.id,
      at: this.clock.now(),
      notice: {
        accountId: m.quiz.ownerId,
        ...NOTICE[m.quiz.owner.locale].approved(m.quiz.title, publish),
      },
    });
    this.audit(user, 'quiz.moderation_approve', m.quizId);
    return this.getQuiz(user, m.quizId);
  }

  /**
   * POST /platform-admin/moderations/{id}/reject — từ chối kèm lý do (RB-98, RB-99).
   * Quy tắc: lần kiểm phải PENDING, kiểm lại ngay khi ghi (quản trị khác vừa quyết định thì 409
   * MODERATION_ALREADY_DECIDED, không ghi nhật ký); quiz về PRIVATE (cả khi đang công khai với bản sửa bị nghi ngờ);
   * chủ quiz nhận thông báo kèm lý do, sửa rồi bật Công khai lại để kiểm lần nữa.
   */
  async reject(
    user: AuthUser,
    moderationId: string,
    dto: PlatformDecisionDto,
  ): Promise<PlatformQuizView> {
    this.assertPlatformAdmin(user);
    const m = await this.findPending(moderationId);
    await this.repo.reject({
      moderationId,
      quizId: m.quizId,
      reason: dto.reason,
      adminId: user.id,
      at: this.clock.now(),
      notice: {
        accountId: m.quiz.ownerId,
        ...NOTICE[m.quiz.owner.locale].rejected(m.quiz.title, dto.reason),
      },
    });
    this.audit(user, 'quiz.moderation_reject', m.quizId);
    return this.getQuiz(user, m.quizId);
  }

  /**
   * POST /platform-admin/quizzes/{quizId}/hide — ẩn khỏi trang công khai (RB-68).
   * Quy tắc: quiz bị ẩn về PRIVATE, không bật Công khai lại được (QUIZ_PUBLIC_BLOCKED ở quizzes); báo cáo chưa xử lý
   * và lần kiểm đang chờ được đóng; chủ quiz vẫn dùng quiz cho lớp, live của mình. Lịch sử kiểm duyệt thêm một dòng
   * ADMIN_HIDE/HIDDEN có người ẩn, giờ, lý do (DR-28). Đã ẩn thì giữ nguyên (idempotent), kể cả khi quản trị khác vừa
   * ẩn trong lúc đang xử lý: repository không ghi, không gửi thông báo và service không ghi nhật ký lần nữa.
   */
  async hide(
    user: AuthUser,
    quizId: string,
    dto: PlatformDecisionDto,
  ): Promise<PlatformQuizView> {
    this.assertPlatformAdmin(user);
    const quiz = await this.findQuiz(quizId);
    if (quiz.publicHiddenAt === null) {
      const hidden = await this.repo.hide({
        quizId,
        quizVersion: quiz.version,
        adminId: user.id,
        reason: dto.reason,
        at: this.clock.now(),
        notice: {
          accountId: quiz.owner.id,
          ...NOTICE[quiz.owner.locale].hidden(quiz.title, dto.reason),
        },
      });
      if (hidden) this.audit(user, 'quiz.public_hide', quizId);
    }
    return this.getQuiz(user, quizId);
  }

  /**
   * POST /platform-admin/quizzes/{quizId}/unhide — bỏ ẩn; quiz vẫn riêng tư, chủ quiz bật lại thì kiểm duyệt lại.
   * Lịch sử kiểm duyệt thêm một dòng ADMIN_UNHIDE/UNHIDDEN có người bỏ ẩn, giờ. Chưa ẩn (hoặc quản trị khác vừa bỏ ẩn)
   * thì giữ nguyên, không ghi nhật ký.
   */
  async unhide(user: AuthUser, quizId: string): Promise<PlatformQuizView> {
    this.assertPlatformAdmin(user);
    const quiz = await this.findQuiz(quizId);
    if (quiz.publicHiddenAt !== null) {
      const shown = await this.repo.unhide({
        quizId,
        quizVersion: quiz.version,
        adminId: user.id,
        at: this.clock.now(),
        notice: {
          accountId: quiz.owner.id,
          ...NOTICE[quiz.owner.locale].unhidden(quiz.title),
        },
      });
      if (shown) this.audit(user, 'quiz.public_unhide', quizId);
    }
    return this.getQuiz(user, quizId);
  }

  /** POST /platform-admin/quizzes/{quizId}/reports/dismiss — báo cáo không vi phạm: ra khỏi hàng chờ, quiz giữ nguyên. */
  async dismissReports(
    user: AuthUser,
    quizId: string,
  ): Promise<PlatformQuizView> {
    this.assertPlatformAdmin(user);
    await this.findQuiz(quizId);
    const count = await this.repo.dismissReports(quizId, this.clock.now());
    if (count > 0) this.audit(user, 'quiz.reports_dismiss', quizId);
    return this.getQuiz(user, quizId);
  }

  /**
   * GET /platform-admin/audit-logs — nhật ký thao tác, mới nhất trước (RB-69, NFR-07).
   * Quy tắc:
   * - Chỉ quản trị nền tảng (PLATFORM_ADMIN_ONLY); quản trị tổ chức cũng không xem được, kể cả nhật ký tổ chức mình.
   * - Lọc theo hành động, tổ chức, khoảng from <= at < to; from sau hoặc bằng to thì VALIDATION_FAILED.
   * - Mỗi dòng chỉ có id chủ thể, hành động, id đối tượng, id tổ chức, thời điểm (toAuditLogEntry).
   */
  async auditLogs(
    user: AuthUser,
    query: AuditLogQueryDto,
  ): Promise<Paginated<AuditLogEntry>> {
    this.assertPlatformAdmin(user);
    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;
    if (from && to && from.getTime() >= to.getTime()) {
      const detail = 'Thời điểm bắt đầu phải trước thời điểm kết thúc.';
      throw new AppError('VALIDATION_FAILED', detail, [
        { field: 'to', message: detail },
      ]);
    }
    const { skip, take } = toSkipTake(query);
    const { items, total } = await this.repo.listAuditLogs({
      action: query.action,
      orgId: query.orgId,
      from,
      to,
      skip,
      take,
    });
    return paginate(items.map(toAuditLogEntry), total, query);
  }

  private assertPlatformAdmin(user: AuthUser): void {
    if (!user.isPlatformAdmin)
      throw new AppError(
        'PLATFORM_ADMIN_ONLY',
        'Chỉ quản trị nền tảng mới làm được việc này.',
      );
  }

  private async findQuiz(quizId: string) {
    const quiz = await this.repo.findQuiz(quizId);
    if (!quiz) throw new AppError('QUIZ_NOT_FOUND', 'Không tìm thấy quiz.');
    return quiz;
  }

  private async findPending(moderationId: string) {
    const m = await this.repo.findModeration(moderationId);
    if (!m)
      throw new AppError(
        'MODERATION_NOT_FOUND',
        'Không tìm thấy lần kiểm duyệt.',
      );
    if (m.status !== 'PENDING')
      throw new AppError(
        'MODERATION_ALREADY_DECIDED',
        'Lần kiểm duyệt này đã được xử lý hoặc đã rút.',
      );
    return m;
  }

  private audit(
    user: AuthUser,
    action: AuditActionEvent['action'],
    targetId: string,
  ) {
    const event: AuditActionEvent = {
      actorId: user.id,
      action,
      targetId,
      orgId: null,
    };
    this.events?.emit(EVENTS.auditAction, event);
  }
}
