import { Injectable } from '@nestjs/common';
import type { Locale, Notification } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  NotificationData,
  NotificationListFilter,
  NotificationsRepository,
} from './notifications.repository';

@Injectable()
export class NotificationsPrismaRepository implements NotificationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listByAccount(
    filter: NotificationListFilter,
  ): Promise<{ items: Notification[]; total: number }> {
    const where = {
      accountId: filter.accountId,
      ...(filter.unread ? { readAt: null } : {}),
    };
    // Chạy song song, không bọc giao dịch: BEGIN và COMMIT tốn thêm hai lượt đi về database.
    const [items, total] = await Promise.all([
      this.prisma.db.notification.findMany({
        where,
        orderBy: filter.orderBy,
        skip: filter.skip,
        take: filter.take,
      }),
      this.prisma.db.notification.count({ where }),
    ]);
    return { items, total };
  }

  findById(id: string): Promise<Notification | null> {
    return this.prisma.db.notification.findUnique({
      where: { id },
    });
  }

  setReadAt(id: string, readAt: Date | null): Promise<Notification> {
    return this.prisma.db.notification.update({
      where: { id },
      data: { readAt },
    });
  }

  async markAllRead(accountId: string, at: Date): Promise<number> {
    const result = await this.prisma.db.notification.updateMany({
      where: {
        accountId,
        readAt: null,
      },
      data: { readAt: at },
    });
    return result.count;
  }

  async localesOf(accountIds: string[]): Promise<Map<string, Locale>> {
    if (accountIds.length === 0) return new Map();
    const rows = await this.prisma.db.account.findMany({
      where: { id: { in: accountIds } },
      select: { id: true, locale: true },
    });
    return new Map(rows.map((r) => [r.id, r.locale]));
  }

  async createMany(data: NotificationData[]): Promise<number> {
    if (data.length === 0) return 0;
    const result = await this.prisma.db.notification.createMany({
      data: data.map((d) => ({
        accountId: d.accountId,
        kind: d.kind,
        title: d.title,
        text: d.text,
        memberId: d.memberId,
      })),
    });
    return result.count;
  }
}
