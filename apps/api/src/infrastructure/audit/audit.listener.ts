import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { EVENTS, type AuditActionEvent } from '../../common/events';
import { ClockService } from '../clock/clock.service';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Ghi nhật ký thao tác quan trọng (BRD v0.8 NFR-07, RB-69, DR-19; F38, SCRUM-176). Danh sách thao tác:
 * AUDIT_ACTIONS ở @classail/contracts và docs/operations/runbook.md mục 7. Quản trị nền tảng đọc qua GET /platform-admin/audit-logs
 * (trang /platform/audit); người trực đọc thêm bảng audit_logs trên Supabase.
 */
@Injectable()
export class AuditListener {
  private readonly logger = new Logger(AuditListener.name);

  constructor(
    protected readonly prisma: PrismaService,
    protected readonly clock: ClockService,
  ) {}

  /**
   * Quy tắc:
   * - Ghi một dòng audit_logs { actorId, action, targetId, orgId, at: clock.now() }; không ghi gì khác (không email,
   *   tên, đáp án, token).
   * - Database chưa nối (prisma.isConfigured false) thì bỏ qua, không ném lỗi.
   * - Ghi lỗi thì logger.error chỉ kèm action, không log lỗi Prisma thô, không ném: nhật ký hỏng không được làm hỏng thao tác của người dùng.
   * - Chạy bất đồng bộ (@OnEvent async: true) để không làm chậm request.
   */
  @OnEvent(EVENTS.auditAction, { async: true })
  async record(event: AuditActionEvent): Promise<void> {
    if (!this.prisma.isConfigured) return;
    try {
      await this.prisma.db.auditLog.create({
        data: {
          actorId: event.actorId,
          action: event.action,
          targetId: event.targetId,
          orgId: event.orgId,
          at: this.clock.now(),
        },
      });
    } catch {
      // Không log lỗi Prisma thô: query/payload trong lỗi có thể chứa dữ liệu nhạy cảm.
      this.logger.error(`Không ghi được audit action=${event.action}`);
    }
  }
}
