import { Injectable, NotImplementedException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type { AiUsageAggRow, AiUsageRepository } from './ai-usage.repository';

/** Cài đặt AiUsageRepository bằng Prisma (F71). */
@Injectable()
export class AiUsagePrismaRepository implements AiUsageRepository {
  constructor(protected readonly prisma: PrismaService) {}

  /** TODO(SCRUM-318): groupBy model/feature; theo ngày dùng $queryRaw date_trunc AT TIME ZONE 'Asia/Ho_Chi_Minh'. */
  aggregate(
    from: Date,
    to: Date,
    by: 'all' | 'day' | 'model' | 'feature',
  ): Promise<AiUsageAggRow[]> {
    throw new NotImplementedException(
      `TODO(SCRUM-318): tổng hợp AI theo ${by} ${from.toISOString()}–${to.toISOString()}`,
    );
  }

  topOrgs(
    from: Date,
    to: Date,
  ): Promise<
    { orgId: string; orgName: string; calls: number; costUsd: number }[]
  > {
    throw new NotImplementedException(
      `TODO(SCRUM-318): tổ chức tốn AI nhất ${from.toISOString()}–${to.toISOString()}`,
    );
  }

  topAccounts(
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
    throw new NotImplementedException(
      `TODO(SCRUM-318): tài khoản tốn AI nhất ${from.toISOString()}–${to.toISOString()}`,
    );
  }

  costSince(from: Date): Promise<number> {
    throw new NotImplementedException(
      `TODO(SCRUM-318): chi phí AI từ ${from.toISOString()}`,
    );
  }
}
