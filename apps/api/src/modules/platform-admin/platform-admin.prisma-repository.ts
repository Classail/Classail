import { Injectable } from '@nestjs/common';
import type { AuditLog } from '../../generated/prisma/client';
import { AppError } from '../../common/errors/app-error';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { nextPublicSlug } from '../quizzes/quizzes.prisma-repository';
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
    const where = { resolvedAt: null };
    // Gom, xếp và cắt trang ở database; tổng là số quiz khác nhau còn báo cáo chưa xử lý.
    const [groups, distinct] = await Promise.all([
      this.prisma.db.quizReport.groupBy({
        by: ['quizId'],
        where,
        _count: { quizId: true },
        _max: { createdAt: true },
        orderBy: [
          { _count: { quizId: 'desc' } },
          { _max: { createdAt: 'desc' } },
          { quizId: 'asc' },
        ],
        skip,
        take,
      }),
      this.prisma.db.quizReport.groupBy({ by: ['quizId'], where }),
    ]);
    const total = distinct.length;
    const page = groups.map((g) => g.quizId);
    if (page.length === 0) return { items: [], total };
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
    return { items, total };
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

  /**
   * Chốt lần kiểm còn PENDING sang quyết định của quản trị. Lần kiểm đã được quyết định hay đã rút (quản trị khác vừa
   * xử lý, chủ quiz vừa tắt Công khai) thì ném MODERATION_ALREADY_DECIDED để giao dịch hoàn tác.
   */
  private async claimPending(
    tx: Parameters<Parameters<PrismaService['db']['$transaction']>[0]>[0],
    moderationId: string,
    data: {
      status: 'APPROVED' | 'REJECTED';
      decidedById: string;
      decidedAt: Date;
      decisionReason?: string;
    },
  ): Promise<void> {
    const claimed = await tx.quizModeration.updateMany({
      where: { id: moderationId, status: 'PENDING' },
      data,
    });
    if (claimed.count === 0)
      throw new AppError(
        'MODERATION_ALREADY_DECIDED',
        'Lần kiểm duyệt này đã được xử lý hoặc đã rút.',
      );
  }

  async approve(input: {
    moderationId: string;
    quizId: string;
    quizVersion: number;
    publish: boolean;
    adminId: string;
    at: Date;
    notice: OwnerNotice;
  }): Promise<void> {
    await this.prisma.db.$transaction(async (tx) => {
      const slug = input.publish ? await nextPublicSlug(tx, input.quizId) : {};
      await this.claimPending(tx, input.moderationId, {
        status: 'APPROVED',
        decidedById: input.adminId,
        decidedAt: input.at,
      });
      if (input.publish) {
        // Quiz phải còn chờ duyệt, đúng phiên bản đã kiểm và chưa bị ẩn; lỗi thì cả giao dịch hoàn tác.
        const shown = await tx.quiz.updateMany({
          where: {
            id: input.quizId,
            visibility: 'PENDING_REVIEW',
            version: input.quizVersion,
            publicHiddenAt: null,
          },
          data: { visibility: 'PUBLIC', ...slug },
        });
        if (shown.count === 0)
          throw new AppError(
            'MODERATION_OUTDATED',
            'Quiz đã đổi nội dung hoặc chủ quiz đã tắt Công khai; lần kiểm này không còn áp dụng.',
          );
      }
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
      await this.claimPending(tx, input.moderationId, {
        status: 'REJECTED',
        decidedById: input.adminId,
        decidedAt: input.at,
        decisionReason: input.reason,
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
  }): Promise<boolean> {
    return this.prisma.db.$transaction(async (tx) => {
      // Chỉ ẩn quiz chưa bị ẩn: hai quản trị cùng ẩn thì người sau không ghi thêm lịch sử, thông báo.
      const hidden = await tx.quiz.updateMany({
        where: { id: input.quizId, publicHiddenAt: null },
        data: { publicHiddenAt: input.at, visibility: 'PRIVATE' },
      });
      if (hidden.count === 0) return false;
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
      return true;
    });
  }

  async unhide(input: {
    quizId: string;
    quizVersion: number;
    adminId: string;
    at: Date;
    notice: OwnerNotice;
  }): Promise<boolean> {
    return this.prisma.db.$transaction(async (tx) => {
      const shown = await tx.quiz.updateMany({
        where: { id: input.quizId, publicHiddenAt: { not: null } },
        data: { publicHiddenAt: null },
      });
      if (shown.count === 0) return false;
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
      return true;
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
