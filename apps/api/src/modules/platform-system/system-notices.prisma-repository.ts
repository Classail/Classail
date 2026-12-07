import { Injectable, NotImplementedException } from '@nestjs/common';
import type { SystemNotice } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  NoticeData,
  NoticeRow,
  SystemNoticesRepository,
} from './system-notices.repository';

/** Cài đặt SystemNoticesRepository bằng Prisma (F72). */
@Injectable()
export class SystemNoticesPrismaRepository implements SystemNoticesRepository {
  constructor(protected readonly prisma: PrismaService) {}

  /** TODO(SCRUM-319): include tên tổ chức; tên người tạo theo createdById. */
  list(): Promise<NoticeRow[]> {
    throw new NotImplementedException('TODO(SCRUM-319): danh sách thông báo');
  }

  find(id: string): Promise<NoticeRow | null> {
    throw new NotImplementedException(`TODO(SCRUM-319): thông báo ${id}`);
  }

  create(data: NoticeData & { createdById: string }): Promise<NoticeRow> {
    throw new NotImplementedException(
      `TODO(SCRUM-319): tạo thông báo ${data.level} ${data.startsAt.toISOString()}`,
    );
  }

  update(id: string, data: NoticeData): Promise<NoticeRow> {
    throw new NotImplementedException(
      `TODO(SCRUM-319): sửa thông báo ${id} ${data.level}`,
    );
  }

  remove(id: string, at: Date): Promise<NoticeRow> {
    throw new NotImplementedException(
      `TODO(SCRUM-319): gỡ thông báo ${id} lúc ${at.toISOString()}`,
    );
  }

  findActive(now: Date, orgIds: string[]): Promise<SystemNotice[]> {
    throw new NotImplementedException(
      `TODO(SCRUM-319): thông báo đang hiện lúc ${now.toISOString()} (${orgIds.length} tổ chức)`,
    );
  }

  orgExists(orgId: string): Promise<boolean> {
    throw new NotImplementedException(`TODO(SCRUM-319): tổ chức ${orgId}`);
  }
}
