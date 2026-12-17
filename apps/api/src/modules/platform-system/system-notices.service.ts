import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type {
  ActiveSystemNotice,
  SystemNoticeState,
  SystemNoticeView,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { EVENTS, type AuditActionEvent } from '../../common/events';
import { ClockService } from '../../infrastructure/clock/clock.service';
import type { SaveSystemNoticeDto } from './platform-system.dto';
import { assertPlatformAdmin } from './plan-state';
import {
  SYSTEM_NOTICES_REPOSITORY,
  type NoticeData,
  type NoticeRow,
  type SystemNoticesRepository,
} from './system-notices.repository';

/** Trạng thái của thông báo tại `now` (RB-120). */
export function noticeStateOf(
  n: { startsAt: Date; endsAt: Date; removedAt: Date | null },
  now: Date,
): SystemNoticeState {
  if (n.removedAt) return 'REMOVED';
  if (now < n.startsAt) return 'SCHEDULED';
  if (now < n.endsAt) return 'ACTIVE';
  return 'ENDED';
}

/**
 * Thông báo hệ thống (F72, BR-38, RB-120): dải thông báo bảo trì, sự cố trên web.
 *
 * Quy tắc:
 * - Tạo, sửa, gỡ, xem danh sách: chỉ quản trị nền tảng (assertPlatformAdmin).
 * - Nội dung tiếng Việt và tiếng Anh đều bắt buộc (1–300 ký tự); endsAt sau startsAt (400 VALIDATION_FAILED);
 *   orgId (nếu có) phải tồn tại (404 ORGANIZATION_NOT_FOUND).
 * - Trạng thái: REMOVED khi đã gỡ; SCHEDULED trước startsAt; ACTIVE trong [startsAt, endsAt); ENDED từ endsAt.
 * - Sửa được khi chưa gỡ và chưa kết thúc; gỡ thông báo đã gỡ thì trả nguyên. Không tìm thấy: 404 NOTICE_NOT_FOUND.
 * - GET /system-notices/active công khai: thông báo ACTIVE cho mọi người, cộng thông báo của các tổ chức người gọi là
 *   thành viên JOINED khi có token; cache ngắn ở web (30 giây). Web hiện dải ở đầu trang, ẩn ở màn live (Sân khấu);
 *   INFO người dùng ẩn được (nhớ theo id ở máy), WARNING luôn hiện tới khi hết giờ.
 * - Không gửi email hay thông báo đẩy.
 * - Phát EVENTS.auditAction notice.create, notice.update, notice.remove { targetId: noticeId, orgId } (RB-69).
 */
@Injectable()
export class SystemNoticesService {
  constructor(
    @Inject(SYSTEM_NOTICES_REPOSITORY)
    private readonly repo: SystemNoticesRepository,
    private readonly clock: ClockService,
    private readonly events: EventEmitter2,
  ) {}

  /** GET /platform-admin/notices. */
  async list(user: AuthUser): Promise<SystemNoticeView[]> {
    assertPlatformAdmin(user);
    const now = this.clock.now();
    return (await this.repo.list()).map((n) => this.toView(n, now));
  }

  /** POST /platform-admin/notices. */
  async create(
    user: AuthUser,
    dto: SaveSystemNoticeDto,
  ): Promise<SystemNoticeView> {
    assertPlatformAdmin(user);
    const data = await this.toData(dto);
    const created = await this.repo.create({ ...data, createdById: user.id });
    this.audit(user, 'notice.create', created);
    return this.toView(created, this.clock.now());
  }

  /** PATCH /platform-admin/notices/{noticeId}. */
  async update(
    user: AuthUser,
    noticeId: string,
    dto: SaveSystemNoticeDto,
  ): Promise<SystemNoticeView> {
    assertPlatformAdmin(user);
    const current = await this.find(noticeId);
    const state = noticeStateOf(current, this.clock.now());
    if (state === 'REMOVED' || state === 'ENDED')
      throw new AppError(
        'VALIDATION_FAILED',
        state === 'REMOVED'
          ? 'Thông báo đã gỡ, không sửa được. Hãy tạo thông báo mới.'
          : 'Thông báo đã kết thúc, không sửa được. Hãy tạo thông báo mới.',
      );
    const data = await this.toData(dto);
    const updated = await this.repo.update(noticeId, data);
    this.audit(user, 'notice.update', updated);
    return this.toView(updated, this.clock.now());
  }

  /** DELETE /platform-admin/notices/{noticeId}: gỡ (giữ lịch sử). */
  async remove(user: AuthUser, noticeId: string): Promise<SystemNoticeView> {
    assertPlatformAdmin(user);
    const now = this.clock.now();
    const current = await this.find(noticeId);
    if (current.removedAt) return this.toView(current, now);
    const removed = await this.repo.remove(noticeId, now);
    this.audit(user, 'notice.remove', removed);
    return this.toView(removed, now);
  }

  /** GET /system-notices/active (công khai). */
  async active(user: AuthUser | undefined): Promise<ActiveSystemNotice[]> {
    const orgIds = user ? user.memberships.map((m) => m.orgId) : [];
    const rows = await this.repo.findActive(this.clock.now(), orgIds);
    return rows.map((n) => ({
      id: n.id,
      level: n.level,
      text: { vi: n.textVi, en: n.textEn },
      endsAt: n.endsAt.toISOString(),
    }));
  }

  private async find(noticeId: string): Promise<NoticeRow> {
    const notice = await this.repo.find(noticeId);
    if (!notice)
      throw new AppError('NOTICE_NOT_FOUND', 'Không tìm thấy thông báo.');
    return notice;
  }

  /** Kiểm khoảng thời gian và tổ chức; định dạng từng trường đã kiểm ở DTO. */
  private async toData(dto: SaveSystemNoticeDto): Promise<NoticeData> {
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    if (endsAt <= startsAt)
      throw new AppError(
        'VALIDATION_FAILED',
        'Giờ kết thúc phải sau giờ bắt đầu.',
        [{ field: 'endsAt', message: 'Giờ kết thúc phải sau giờ bắt đầu.' }],
      );
    const orgId = dto.orgId ?? null;
    if (orgId && !(await this.repo.orgExists(orgId)))
      throw new AppError('ORGANIZATION_NOT_FOUND', 'Không tìm thấy tổ chức.');
    return {
      level: dto.level,
      textVi: dto.textVi,
      textEn: dto.textEn,
      startsAt,
      endsAt,
      orgId,
    };
  }

  private toView(n: NoticeRow, now: Date): SystemNoticeView {
    return {
      id: n.id,
      level: n.level,
      textVi: n.textVi,
      textEn: n.textEn,
      startsAt: n.startsAt.toISOString(),
      endsAt: n.endsAt.toISOString(),
      orgId: n.orgId,
      orgName: n.orgName,
      state: noticeStateOf(n, now),
      createdByName: n.createdByName,
      createdAt: n.createdAt.toISOString(),
    };
  }

  private audit(
    user: AuthUser,
    action: AuditActionEvent['action'],
    notice: NoticeRow,
  ): void {
    const event: AuditActionEvent = {
      actorId: user.id,
      action,
      targetId: notice.id,
      orgId: notice.orgId,
    };
    this.events.emit(EVENTS.auditAction, event);
  }
}
