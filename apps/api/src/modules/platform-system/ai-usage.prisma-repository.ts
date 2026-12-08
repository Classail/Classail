import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type { AiUsageAggRow, AiUsageRepository } from './ai-usage.repository';

/** Số tổ chức, tài khoản tốn nhiều nhất trả về (RB-119). */
const TOP = 10;

/** Biểu thức nhóm theo `by`; danh sách cố định, không lấy từ người gọi. Ngày theo giờ Việt Nam (YYYY-MM-DD). */
const GROUP_KEY: Record<'day' | 'model' | 'feature', string> = {
  day: `to_char((at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, 'YYYY-MM-DD')`,
  model: 'model',
  feature: 'feature',
};

/** Một dòng $queryRaw: count, sum ép sang float8 để không gặp BigInt. */
interface RawAggRow {
  key: string;
  calls: number;
  errors: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  avgLatencyMs: number | null;
}

/** Cài đặt AiUsageRepository bằng Prisma (F71). Chỉ đọc số đếm của ai_calls, không có nội dung gửi tới AI. */
@Injectable()
export class AiUsagePrismaRepository implements AiUsageRepository {
  constructor(private readonly prisma: PrismaService) {}

  async aggregate(
    from: Date,
    to: Date,
    by: 'all' | 'day' | 'model' | 'feature',
  ): Promise<AiUsageAggRow[]> {
    const key = Prisma.raw(by === 'all' ? `'all'` : GROUP_KEY[by]);
    const groupBy = by === 'all' ? Prisma.empty : Prisma.sql`GROUP BY 1`;
    // AVG bỏ qua dòng latency_ms null: thời gian trung bình chỉ tính các lượt có đo (dòng cũ không có).
    const rows = await this.prisma.db.$queryRaw<RawAggRow[]>`
      SELECT ${key} AS key,
        count(*)::float8 AS calls,
        count(*) FILTER (WHERE NOT ok)::float8 AS errors,
        coalesce(sum(input_tokens), 0)::float8 AS "inputTokens",
        coalesce(sum(output_tokens), 0)::float8 AS "outputTokens",
        coalesce(sum(cost_usd), 0)::float8 AS "costUsd",
        avg(latency_ms)::float8 AS "avgLatencyMs"
      FROM ai_calls
      WHERE at >= ${from} AND at < ${to}
      ${groupBy}`;
    return rows
      .filter((r) => Number(r.calls) > 0)
      .map((r) => ({
        key: String(r.key),
        calls: Number(r.calls),
        errors: Number(r.errors),
        inputTokens: Number(r.inputTokens),
        outputTokens: Number(r.outputTokens),
        costUsd: Number(r.costUsd),
        avgLatencyMs: r.avgLatencyMs === null ? null : Number(r.avgLatencyMs),
      }));
  }

  async topOrgs(
    from: Date,
    to: Date,
  ): Promise<
    { orgId: string; orgName: string; calls: number; costUsd: number }[]
  > {
    const groups = await this.prisma.db.aiCall.groupBy({
      by: ['orgId'],
      where: { at: { gte: from, lt: to }, orgId: { not: null } },
      _count: { _all: true },
      _sum: { costUsd: true },
      orderBy: [{ _sum: { costUsd: 'desc' } }, { orgId: 'asc' }],
      take: TOP,
    });
    const ids = groups.map((g) => g.orgId as string);
    const orgs = ids.length
      ? await this.prisma.db.organization.findMany({
          where: { id: { in: ids } },
          select: { id: true, name: true },
        })
      : [];
    const names = new Map(orgs.map((o) => [o.id, o.name]));
    // Tổ chức đã xoá (ai_calls không có khoá ngoại): tên rỗng, giao diện hiện id.
    return groups.map((g) => ({
      orgId: g.orgId as string,
      orgName: names.get(g.orgId as string) ?? '',
      calls: g._count._all,
      costUsd: g._sum.costUsd ?? 0,
    }));
  }

  async topAccounts(
    from: Date,
    to: Date,
  ): Promise<
    {
      accountId: string;
      name: string;
      email: string;
      calls: number;
      costUsd: number;
    }[]
  > {
    const groups = await this.prisma.db.aiCall.groupBy({
      by: ['accountId'],
      where: { at: { gte: from, lt: to }, accountId: { not: null } },
      _count: { _all: true },
      _sum: { costUsd: true },
      orderBy: [{ _sum: { costUsd: 'desc' } }, { accountId: 'asc' }],
      take: TOP,
    });
    const ids = groups.map((g) => g.accountId as string);
    const accounts = ids.length
      ? await this.prisma.db.account.findMany({
          where: { id: { in: ids } },
          select: { id: true, name: true, email: true },
        })
      : [];
    const byId = new Map(accounts.map((a) => [a.id, a]));
    return groups.map((g) => {
      const account = byId.get(g.accountId as string);
      return {
        accountId: g.accountId as string,
        name: account?.name ?? '',
        email: account?.email ?? '',
        calls: g._count._all,
        costUsd: g._sum.costUsd ?? 0,
      };
    });
  }

  async costSince(from: Date): Promise<number> {
    const r = await this.prisma.db.aiCall.aggregate({
      where: { at: { gte: from } },
      _sum: { costUsd: true },
    });
    return r._sum.costUsd ?? 0;
  }
}
