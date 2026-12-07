/** Một nhóm tổng hợp ai_calls. */
export interface AiUsageAggRow {
  key: string;
  calls: number;
  errors: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  avgLatencyMs: number | null;
}

export const AI_USAGE_REPOSITORY = Symbol('AI_USAGE_REPOSITORY');

export interface AiUsageRepository {
  /** Tổng trong [from, to); `by` nhóm theo ngày giờ Việt Nam (key YYYY-MM-DD), mô hình hoặc tính năng; 'all' một dòng. */
  aggregate(
    from: Date,
    to: Date,
    by: 'all' | 'day' | 'model' | 'feature',
  ): Promise<AiUsageAggRow[]>;
  /** 10 tổ chức tốn nhất trong [from, to) kèm tên. */
  topOrgs(
    from: Date,
    to: Date,
  ): Promise<
    { orgId: string; orgName: string; calls: number; costUsd: number }[]
  >;
  /** 10 tài khoản tốn nhất trong [from, to) kèm tên, email. */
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
  >;
  /** Tổng costUsd từ `from`. */
  costSince(from: Date): Promise<number>;
}
