import { Injectable } from '@nestjs/common';
import type { SystemNotice } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  NoticeData,
  NoticeRow,
  SystemNoticesRepository,
} from './system-notices.repository';

type NoticeWithOrg = SystemNotice & { org: { name: string } | null };

const withOrg = { org: { select: { name: true } } } as const;

/** Cài đặt SystemNoticesRepository bằng Prisma (F72). */
@Injectable()
export class SystemNoticesPrismaRepository implements SystemNoticesRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Kèm tên tổ chức; tên người tạo lấy theo createdById (cột không có quan hệ để tài khoản xoá không kéo theo). */
  async list(): Promise<NoticeRow[]> {
    const rows = await this.prisma.db.systemNotice.findMany({
      orderBy: { createdAt: 'desc' },
      include: withOrg,
    });
    return this.toRows(rows);
  }

  async find(id: string): Promise<NoticeRow | null> {
    const row = await this.prisma.db.systemNotice.findUnique({
      where: { id },
      include: withOrg,
    });
    return row ? (await this.toRows([row]))[0] : null;
  }

  async create(data: NoticeData & { createdById: string }): Promise<NoticeRow> {
    const row = await this.prisma.db.systemNotice.create({
      data,
      include: withOrg,
    });
    return (await this.toRows([row]))[0];
  }

  async update(id: string, data: NoticeData): Promise<NoticeRow> {
    const row = await this.prisma.db.systemNotice.update({
      where: { id },
      data,
      include: withOrg,
    });
    return (await this.toRows([row]))[0];
  }

  /** Chỉ ghi removedAt khi chưa gỡ, nên hai quản trị gỡ cùng lúc vẫn giữ thời điểm gỡ đầu tiên. */
  async remove(id: string, at: Date): Promise<NoticeRow> {
    await this.prisma.db.systemNotice.updateMany({
      where: { id, removedAt: null },
      data: { removedAt: at },
    });
    const row = await this.prisma.db.systemNotice.findUniqueOrThrow({
      where: { id },
      include: withOrg,
    });
    return (await this.toRows([row]))[0];
  }

  findActive(now: Date, orgIds: string[]): Promise<SystemNotice[]> {
    return this.prisma.db.systemNotice.findMany({
      where: {
        removedAt: null,
        startsAt: { lte: now },
        endsAt: { gt: now },
        OR: [
          { orgId: null },
          ...(orgIds.length ? [{ orgId: { in: orgIds } }] : []),
        ],
      },
      orderBy: [{ level: 'desc' }, { startsAt: 'desc' }],
    });
  }

  async orgExists(orgId: string): Promise<boolean> {
    const org = await this.prisma.db.organization.findUnique({
      where: { id: orgId, kind: 'ENTERPRISE' },
      select: { id: true },
    });
    return org !== null;
  }

  private async toRows(rows: NoticeWithOrg[]): Promise<NoticeRow[]> {
    const ids = [
      ...new Set(
        rows.map((r) => r.createdById).filter((id): id is string => !!id),
      ),
    ];
    const accounts = ids.length
      ? await this.prisma.db.account.findMany({
          where: { id: { in: ids } },
          select: { id: true, name: true },
        })
      : [];
    const names = new Map(accounts.map((a) => [a.id, a.name]));
    return rows.map(({ org, ...notice }) => ({
      ...notice,
      orgName: org?.name ?? null,
      createdByName: notice.createdById
        ? (names.get(notice.createdById) ?? null)
        : null,
    }));
  }
}
