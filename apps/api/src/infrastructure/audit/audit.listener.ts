import { Injectable, Logger, NotImplementedException } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { EVENTS, type AuditActionEvent } from '../../common/events';
import { ClockService } from '../clock/clock.service';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Ghi nhật ký thao tác quan trọng (BRD v0.8 NFR-07, RB-69, DR-19; F38, SCRUM-176). Danh sách thao tác:
 * AUDIT_ACTIONS ở @aquora/contracts và docs/operations/runbook.md mục 7. Người trực đọc bảng audit_logs trên Supabase.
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
   * - Ghi lỗi thì logger.error kèm action và lỗi, không ném: nhật ký hỏng không được làm hỏng thao tác của người dùng.
   * - Chạy bất đồng bộ (@OnEvent async: true) để không làm chậm request.
   */
  @OnEvent(EVENTS.auditAction, { async: true })
  async record(event: AuditActionEvent): Promise<void> {
    this.logger.debug(`audit ${event.action}`);
    throw new NotImplementedException(
      `TODO(SCRUM-176): auditLog.create action ${event.action}, target ${event.targetId ?? '-'}`,
    );
  }
}
