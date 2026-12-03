import { Injectable } from '@nestjs/common';
import type { AuditLog } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  AuditLogFilter,
  ModerationWithQuiz,
  OwnerNotice,
  PendingModerationRow,
  PlatformAdminRepository,
  PlatformQuizRecord,
  ReportQueueRow,
} from './platform-admin.repository';

@Injectable()
export class PlatformAdminPrismaRepository implements PlatformAdminRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listPendingModerations(
    skip: number,
    take: number,
  ): Promise<{ items: PendingModerationRow[]; total: number }> {
    const where = { status: 'PENDING' as const };
    const [items, total] = await Promise.all([
      this.prisma.db.quizModeration.findMany({
        where,
        orderBy: { createdAt: 'asc' },
        skip,
        take,
        include: {
          quiz: {
            include: {
              owner: { select: { name: true } },
              _count: { select: { questions: true } },
            },
          },
        },
      }),
      this.prisma.db.quizModeration.count({ where }),
    ]);
    return { items, total };
  }

  async listReportQueue(
    skip: number,
    take: number,
  ): Promise<{ items: ReportQueueRow[]; total: number }> {
    const groups = await this.prisma.db.quizReport.groupBy({
      by: ['quizId'],
      where: { resolvedAt: null },
      _count: { _all: true },
      _max: { createdAt: true },
    });
    groups.sort(
      (a, b) =>
        b._count._all - a._count._all ||
        (b._max.createdAt?.getTime() ?? 0) - (a._max.createdAt?.getTime() ?? 0),
    );
    const page = groups.slice(skip, skip + take).map((g) => g.quizId);
    if (page.length === 0) return { items: [], total: groups.length };
    const quizzes = await this.prisma.db.quiz.findMany({
      where: { id: { in: page } },
      include: {
        owner: { select: { name: true } },
        reports: {
          where: { resolvedAt: null },
          select: { reason: true, createdAt: true },
        },
      },
    });
    const byId = new Map(quizzes.map((q) => [q.id, q]));
    const items = page.flatMap((id) => {
      const found = byId.get(id);
      if (!found) return [];
      const { reports, ...quiz } = found;
      return [{ quiz, reports }];
    });
    return { items, total: groups.length };
  }

  async findQuiz(quizId: string): Promise<PlatformQuizRecord | null> {
    const quiz = await this.prisma.db.quiz.findUnique({
      where: { id: quizId },
      include: {
        owner: { select: { id: true, name: true, locale: true } },
        questions: { orderBy: { position: 'asc' } },
        moderations: { orderBy: { createdAt: 'desc' } },
        reports: {
          orderBy: { createdAt: 'desc' },
          select: {
            reason: true,
            note: true,
            createdAt: true,
            resolvedAt: true,
          },
        },
      },
    });
    if (!quiz) return null;
    const deciderIds = [
      ...new Set(
        quiz.moderations
          .map((m) => m.decidedById)
          .filter((id): id is string => id !== null),
      ),
    ];
    const deciders = deciderIds.length
      ? await this.prisma.db.account.findMany({
          where: { id: { in: deciderIds } },
          select: { id: true, name: true },
        })
      : [];
    const names = new Map(deciders.map((a) => [a.id, a.name]));
    return {
      ...quiz,
      moderations: quiz.moderations.map((m) => ({
        ...m,
        decidedByName: m.decidedById
          ? (names.get(m.decidedById) ?? null)
          : null,
      })),
    };
  }

  findModeration(id: string): Promise<ModerationWithQuiz | null> {
    return this.prisma.db.quizModeration.findUnique({
      where: { id },
      include: {
        quiz: { include: { owner: { select: { locale: true } } } },
      },
    });
  }

  private notify(
    tx: Parameters<Parameters<PrismaService['db']['$transaction']>[0]>[0],
    notice: OwnerNotice,
  ) {
    return tx.notification.create({
      data: {
        accountId: notice.accountId,
        kind: 'SYSTEM',
        title: notice.title,
        text: notice.text,
      },
    });
  }

  async approve(input: {
    moderationId: string;
    quizId: string;
    publish: boolean;
    adminId: string;
    at: Date;
    notice: OwnerNotice;
  }): Promise<void> {
    await this.prisma.db.$transaction(async (tx) => {
      await tx.quizModeration.update({
        where: { id: input.moderationId },
        data: {
          status: 'APPROVED',
          decidedById: input.adminId,
          decidedAt: input.at,
        },
      });
      if (input.publish)
        await tx.quiz.update({
          where: { id: input.quizId },
          data: { visibility: 'PUBLIC' },
        });
      await this.notify(tx, input.notice);
    });
  }

  async reject(input: {
    moderationId: string;
    quizId: string;
    reason: string;
    adminId: string;
    at: Date;
    notice: OwnerNotice;
  }): Promise<void> {
    await this.prisma.db.$transaction(async (tx) => {
      await tx.quizModeration.update({
        where: { id: input.moderationId },
        data: {
          status: 'REJECTED',
          decidedById: input.adminId,
          decidedAt: input.at,
          decisionReason: input.reason,
        },
      });
      await tx.quiz.update({
        where: { id: input.quizId },
        data: { visibility: 'PRIVATE' },
      });
      await this.notify(tx, input.notice);
    });
  }

  async hide(input: {
    quizId: string;
    quizVersion: number;
    adminId: string;
    reason: string;
    at: Date;
    notice: OwnerNotice;
  }): Promise<void> {
    await this.prisma.db.$transaction(async (tx) => {
      await tx.quiz.update({
        where: { id: input.quizId },
        data: { publicHiddenAt: input.at, visibility: 'PRIVATE' },
      });
      await tx.quizReport.updateMany({
        where: { quizId: input.quizId, resolvedAt: null },
        data: { resolvedAt: input.at },
      });
      await tx.quizModeration.updateMany({
        where: { quizId: input.quizId, status: 'PENDING' },
        data: { status: 'WITHDRAWN' },
      });
      await tx.quizModeration.create({
        data: {
          quizId: input.quizId,
          quizVersion: input.quizVersion,
          trigger: 'ADMIN_HIDE',
          verdict: null,
          categories: [],
          checkedAt: input.at,
          status: 'HIDDEN',
          decidedById: input.adminId,
          decidedAt: input.at,
          decisionReason: input.reason,
        },
      });
      await this.notify(tx, input.notice);
    });
  }

  async unhide(input: {
    quizId: string;
    quizVersion: number;
    adminId: string;
    at: Date;
    notice: OwnerNotice;
  }): Promise<void> {
    await this.prisma.db.$transaction(async (tx) => {
      await tx.quiz.update({
        where: { id: input.quizId },
        data: { publicHiddenAt: null },
      });
      await tx.quizModeration.create({
        data: {
          quizId: input.quizId,
          quizVersion: input.quizVersion,
          trigger: 'ADMIN_UNHIDE',
          verdict: null,
          categories: [],
          checkedAt: input.at,
          status: 'UNHIDDEN',
          decidedById: input.adminId,
          decidedAt: input.at,
        },
      });
      await this.notify(tx, input.notice);
    });
  }

  async dismissReports(quizId: string, at: Date): Promise<number> {
    const { count } = await this.prisma.db.quizReport.updateMany({
      where: { quizId, resolvedAt: null },
      data: { resolvedAt: at },
    });
    return count;
  }

  async listAuditLogs(
    filter: AuditLogFilter,
  ): Promise<{ items: AuditLog[]; total: number }> {
    const where = {
      ...(filter.action ? { action: filter.action } : {}),
      ...(filter.orgId ? { orgId: filter.orgId } : {}),
      ...(filter.from || filter.to
        ? {
            at: {
              ...(filter.from ? { gte: filter.from } : {}),
              ...(filter.to ? { lt: filter.to } : {}),
            },
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.db.auditLog.findMany({
        where,
        orderBy: [{ at: 'desc' }, { id: 'desc' }],
        skip: filter.skip,
        take: filter.take,
      }),
      this.prisma.db.auditLog.count({ where }),
    ]);
    return { items, total };
  }
}
