import { Inject, Injectable, NotImplementedException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { ActiveSystemNotice, SystemNoticeView } from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { ClockService } from '../../infrastructure/clock/clock.service';
import type { SaveSystemNoticeDto } from './platform-system.dto';
import {
  SYSTEM_NOTICES_REPOSITORY,
  type SystemNoticesRepository,
} from './system-notices.repository';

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
    protected readonly repo: SystemNoticesRepository,
    protected readonly clock: ClockService,
    protected readonly events: EventEmitter2,
  ) {}

  /** GET /platform-admin/notices. */
  async list(user: AuthUser): Promise<SystemNoticeView[]> {
    throw new NotImplementedException(
      `TODO(SCRUM-319): thông báo cho ${user.id}`,
    );
  }

  /** POST /platform-admin/notices. */
  async create(
    user: AuthUser,
    dto: SaveSystemNoticeDto,
  ): Promise<SystemNoticeView> {
    throw new NotImplementedException(
      `TODO(SCRUM-319): ${user.id} tạo thông báo ${dto.level}`,
    );
  }

  /** PATCH /platform-admin/notices/{noticeId}. */
  async update(
    user: AuthUser,
    noticeId: string,
    dto: SaveSystemNoticeDto,
  ): Promise<SystemNoticeView> {
    throw new NotImplementedException(
      `TODO(SCRUM-319): ${user.id} sửa thông báo ${noticeId} ${dto.level}`,
    );
  }

  /** DELETE /platform-admin/notices/{noticeId}: gỡ (giữ lịch sử). */
  async remove(user: AuthUser, noticeId: string): Promise<SystemNoticeView> {
    throw new NotImplementedException(
      `TODO(SCRUM-319): ${user.id} gỡ thông báo ${noticeId}`,
    );
  }

  /** GET /system-notices/active (công khai). */
  async active(user: AuthUser | undefined): Promise<ActiveSystemNotice[]> {
    throw new NotImplementedException(
      `TODO(SCRUM-319): thông báo đang hiện cho ${user?.id ?? 'khách'}`,
    );
  }
}
