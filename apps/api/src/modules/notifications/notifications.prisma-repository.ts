import { Injectable, NotImplementedException } from '@nestjs/common';
import type { Notification } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  NotificationData,
  NotificationListFilter,
  NotificationsRepository,
} from './notifications.repository';

@Injectable()
export class NotificationsPrismaRepository implements NotificationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  listByAccount(
    filter: NotificationListFilter,
  ): Promise<{ items: Notification[]; total: number }> {
    throw new NotImplementedException(
      `TODO(SCRUM-90): trong một $transaction, notification.findMany where accountId = ${filter.accountId}${filter.unread ? ', readAt null' : ''}, orderBy ${JSON.stringify(filter.orderBy)}, skip ${filter.skip}, take ${filter.take}, và notification.count cùng where (xem QuizzesPrismaRepository.listByOwner); database ${this.prisma.isConfigured ? 'đã nối' : 'chưa nối'}`,
    );
  }

  findById(id: string): Promise<Notification | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-90): notification.findUnique where id = ${id}`,
    );
  }

  setReadAt(id: string, readAt: Date | null): Promise<Notification> {
    throw new NotImplementedException(
      `TODO(SCRUM-90): notification.update where id = ${id} data readAt = ${readAt?.toISOString() ?? 'null'}`,
    );
  }

  markAllRead(accountId: string, at: Date): Promise<number> {
    throw new NotImplementedException(
      `TODO(SCRUM-90): notification.updateMany where accountId = ${accountId}, readAt null data readAt = ${at.toISOString()}, trả count`,
    );
  }

  createMany(data: NotificationData[]): Promise<number> {
    throw new NotImplementedException(
      `TODO(SCRUM-90): notification.createMany với ${data.length} dòng (accountId, kind, title, text, memberId), trả count`,
    );
  }
}
