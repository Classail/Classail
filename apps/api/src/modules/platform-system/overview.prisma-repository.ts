import { Injectable, NotImplementedException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  OverviewCounts,
  OverviewRepository,
  TrendRow,
} from './overview.repository';

/** Cài đặt OverviewRepository bằng Prisma (F67). */
@Injectable()
export class OverviewPrismaRepository implements OverviewRepository {
  constructor(protected readonly prisma: PrismaService) {}

  /**
   * TODO(SCRUM-314): đếm bằng count/aggregate song song (Promise.all), không tải dòng:
   * - accounts chưa xoá (deletedAt null); organizations; quiz PUBLISHED: PUBLIC và publicHiddenAt null là công khai,
   *   còn lại là riêng tư; live_sessions; attempts đã nộp.
   * - Tài khoản hoạt động: khác nhau trong quizzes (updatedAt), attempts (startedAt), live_participants (joinedAt),
   *   live_sessions (createdAt) trong 7 và 30 ngày; dùng $queryRaw với UNION nếu cần.
   * - Hàng chờ: quiz_moderations PENDING, quiz_reports chưa xử lý (resolvedAt null), đếm theo quiz như report-queue.
   */
  counts(now: Date, weekStart: Date): Promise<OverviewCounts> {
    throw new NotImplementedException(
      `TODO(SCRUM-314): đếm số liệu tổng quan lúc ${now.toISOString()} từ ${weekStart.toISOString()}`,
    );
  }

  /** TODO(SCRUM-314): $queryRaw nhóm theo date_trunc('day', ... AT TIME ZONE 'Asia/Ho_Chi_Minh'). */
  trend(from: Date, to: Date): Promise<TrendRow[]> {
    throw new NotImplementedException(
      `TODO(SCRUM-314): xu hướng ${from.toISOString()}–${to.toISOString()}`,
    );
  }

  /** TODO(SCRUM-314): select planId, planExpiresAt của organizations. */
  orgPlans(): Promise<{ planId: string | null; planExpiresAt: Date | null }[]> {
    throw new NotImplementedException('TODO(SCRUM-314): gói của các tổ chức');
  }

  /** TODO(SCRUM-314): aggregate _sum costUsd của ai_calls có at >= from; null thì 0. */
  aiCostSince(from: Date): Promise<number> {
    throw new NotImplementedException(
      `TODO(SCRUM-314): chi phí AI từ ${from.toISOString()}`,
    );
  }

  ping(): Promise<boolean> {
    return this.prisma.ping();
  }
}
