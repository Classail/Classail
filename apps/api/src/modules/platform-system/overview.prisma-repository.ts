import { Injectable } from '@nestjs/common';
import { PLAN_GRACE_DAYS } from '@classail/contracts';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  OverviewCounts,
  OverviewRepository,
  TrendRow,
} from './overview.repository';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Cài đặt OverviewRepository bằng Prisma (F67). */
@Injectable()
export class OverviewPrismaRepository implements OverviewRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Đếm bằng count/aggregate song song, không tải dòng:
   * - accounts chưa xoá; organizations; quiz PUBLISHED: PUBLIC và publicHiddenAt null là công khai, còn lại là riêng tư;
   *   live_sessions; attempts đã nộp (SUBMITTED hoặc AUTO_CLOSED khi hết hạn).
   * - Tài khoản hoạt động: khác nhau trong quizzes (updatedAt), attempts (startedAt), live_participants (joinedAt),
   *   live_sessions (createdAt) trong 7 và 30 ngày, gộp bằng UNION ALL.
   * - Gói cá nhân: đếm theo gói đang ghi ở không gian cá nhân, chưa quá ân hạn.
   * - Hàng chờ: quiz_moderations PENDING; quiz có báo cáo chưa xử lý, đếm theo quiz như hàng chờ báo cáo.
   */
  async counts(now: Date, weekStart: Date): Promise<OverviewCounts> {
    const db = this.prisma.db;
    const since7 = new Date(now.getTime() - 7 * DAY_MS);
    const since30 = new Date(now.getTime() - 30 * DAY_MS);
    const [
      accounts,
      organizations,
      publishedQuizzes,
      publicQuizzes,
      liveSessions,
      attempts,
      newAccountsThisWeek,
      newOrganizationsThisWeek,
      pendingModeration,
      [reports],
      [active],
      classOwners,
      proAccounts,
    ] = await Promise.all([
      db.account.count({ where: { deletedAt: null } }),
      // Không gian cá nhân không tính là tổ chức (RB-122).
      db.organization.count({ where: { kind: 'ENTERPRISE' } }),
      db.quiz.count({ where: { status: 'PUBLISHED' } }),
      db.quiz.count({
        where: {
          status: 'PUBLISHED',
          visibility: 'PUBLIC',
          publicHiddenAt: null,
        },
      }),
      db.liveSession.count(),
      db.attempt.count({
        where: { status: { in: ['SUBMITTED', 'AUTO_CLOSED'] } },
      }),
      db.account.count({
        where: { deletedAt: null, createdAt: { gte: weekStart } },
      }),
      db.organization.count({
        where: { kind: 'ENTERPRISE', createdAt: { gte: weekStart } },
      }),
      db.quizModeration.count({ where: { status: 'PENDING' } }),
      db.$queryRaw<{ n: number }[]>`
        SELECT count(DISTINCT quiz_id)::int AS n FROM quiz_reports WHERE resolved_at IS NULL`,
      db.$queryRaw<{ last7: number; last30: number }[]>`
        SELECT count(DISTINCT account_id) FILTER (WHERE at >= ${since7})::int AS last7,
               count(DISTINCT account_id)::int AS last30
        FROM (
          SELECT owner_id AS account_id, updated_at AS at FROM quizzes WHERE updated_at >= ${since30}
          UNION ALL
          SELECT account_id, started_at FROM attempts WHERE started_at >= ${since30}
          UNION ALL
          SELECT account_id, joined_at FROM live_participants
            WHERE account_id IS NOT NULL AND joined_at >= ${since30}
          UNION ALL
          SELECT owner_id, created_at FROM live_sessions WHERE created_at >= ${since30}
        ) activity`,
      db.account.count({
        where: {
          deletedAt: null,
          classesOwned: { some: { archivedAt: null } },
        },
      }),
      db.organization.count({
        where: {
          kind: 'PERSONAL',
          owner: { deletedAt: null },
          currentPlan: { features: { isEmpty: false } },
          OR: [
            { planExpiresAt: null },
            {
              planExpiresAt: {
                gt: new Date(now.getTime() - PLAN_GRACE_DAYS * DAY_MS),
              },
            },
          ],
        },
      }),
    ]);
    return {
      accounts,
      organizations,
      publicQuizzes,
      privateQuizzes: publishedQuizzes - publicQuizzes,
      liveSessions,
      attempts,
      activeLast7Days: active?.last7 ?? 0,
      activeLast30Days: active?.last30 ?? 0,
      newAccountsThisWeek,
      newOrganizationsThisWeek,
      pendingModeration,
      openReports: reports?.n ?? 0,
      classOwners,
      proAccounts,
    };
  }

  /**
   * Nhóm theo ngày giờ Việt Nam (`AT TIME ZONE 'Asia/Ho_Chi_Minh'`), chỉ trả ngày có dữ liệu. Lượt làm bài tính theo
   * lúc nộp (submitted_at, hết hạn thì closed_at); tài khoản hoạt động như `counts`.
   */
  trend(from: Date, to: Date): Promise<TrendRow[]> {
    return this.prisma.db.$queryRaw<TrendRow[]>`
      WITH
      acc AS (
        SELECT (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS d, count(*)::int AS n
        FROM accounts WHERE deleted_at IS NULL AND created_at >= ${from} AND created_at < ${to} GROUP BY 1
      ),
      org AS (
        SELECT (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS d, count(*)::int AS n
        FROM organizations WHERE kind = 'ENTERPRISE' AND created_at >= ${from} AND created_at < ${to} GROUP BY 1
      ),
      live AS (
        SELECT (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS d, count(*)::int AS n
        FROM live_sessions WHERE created_at >= ${from} AND created_at < ${to} GROUP BY 1
      ),
      att AS (
        SELECT (coalesce(submitted_at, closed_at) AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS d, count(*)::int AS n
        FROM attempts
        WHERE status IN ('SUBMITTED', 'AUTO_CLOSED')
          AND coalesce(submitted_at, closed_at) >= ${from} AND coalesce(submitted_at, closed_at) < ${to}
        GROUP BY 1
      ),
      act AS (
        SELECT (at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS d, count(DISTINCT account_id)::int AS n
        FROM (
          SELECT owner_id AS account_id, updated_at AS at FROM quizzes
            WHERE updated_at >= ${from} AND updated_at < ${to}
          UNION ALL
          SELECT account_id, started_at FROM attempts WHERE started_at >= ${from} AND started_at < ${to}
          UNION ALL
          SELECT account_id, joined_at FROM live_participants
            WHERE account_id IS NOT NULL AND joined_at >= ${from} AND joined_at < ${to}
          UNION ALL
          SELECT owner_id, created_at FROM live_sessions WHERE created_at >= ${from} AND created_at < ${to}
        ) activity
        GROUP BY 1
      ),
      days AS (
        SELECT d FROM acc UNION SELECT d FROM org UNION SELECT d FROM live UNION SELECT d FROM att
        UNION SELECT d FROM act
      )
      SELECT to_char(days.d, 'YYYY-MM-DD') AS date,
             coalesce(acc.n, 0) AS "newAccounts",
             coalesce(org.n, 0) AS "newOrganizations",
             coalesce(live.n, 0) AS "liveSessions",
             coalesce(att.n, 0) AS attempts,
             coalesce(act.n, 0) AS "activeAccounts"
      FROM days
      LEFT JOIN acc ON acc.d = days.d
      LEFT JOIN org ON org.d = days.d
      LEFT JOIN live ON live.d = days.d
      LEFT JOIN att ON att.d = days.d
      LEFT JOIN act ON act.d = days.d
      ORDER BY days.d`;
  }

  orgPlans(): Promise<{ planId: string | null; planExpiresAt: Date | null }[]> {
    return this.prisma.db.organization.findMany({
      where: { kind: 'ENTERPRISE' },
      select: { planId: true, planExpiresAt: true },
    });
  }

  async aiCostSince(from: Date): Promise<number> {
    const sum = await this.prisma.db.aiCall.aggregate({
      where: { at: { gte: from } },
      _sum: { costUsd: true },
    });
    return sum._sum.costUsd ?? 0;
  }

  ping(): Promise<boolean> {
    return this.prisma.ping();
  }
}
