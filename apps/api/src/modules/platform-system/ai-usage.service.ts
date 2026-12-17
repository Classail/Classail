import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AI_BUDGET_WARN_RATIO,
  AI_FEATURES,
  AI_USAGE_MAX_DAYS,
  type AiBudgetStatus,
  type AiUsageBucket,
  type AiUsageReport,
  type AiUsageTotals,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import type { Env } from '../../config/env.validation';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { vnMonthStart } from '../essay-exams/essay-exams.grading';
import type { AiUsageQueryDto } from './platform-system.dto';
import {
  AI_USAGE_REPOSITORY,
  type AiUsageAggRow,
  type AiUsageRepository,
} from './ai-usage.repository';
import { assertPlatformAdmin } from './plan-state';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Giờ Việt Nam (UTC+7, không đổi giờ theo mùa). */
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

const EMPTY: AiUsageTotals = {
  calls: 0,
  errors: 0,
  inputTokens: 0,
  outputTokens: 0,
  costUsd: 0,
  avgLatencyMs: null,
};

/** Làm tròn chi phí tới 1/1.000.000 USD để bỏ sai số cộng số thực. */
const roundUsd = (n: number) => Math.round(n * 1e6) / 1e6;

function totalsOf(row: AiUsageAggRow | undefined): AiUsageTotals {
  if (!row) return { ...EMPTY };
  return {
    calls: row.calls,
    errors: row.errors,
    inputTokens: row.inputTokens,
    outputTokens: row.outputTokens,
    costUsd: roundUsd(row.costUsd),
    avgLatencyMs:
      row.avgLatencyMs === null ? null : Math.round(row.avgLatencyMs),
  };
}

/** Ngày giờ Việt Nam (YYYY-MM-DD) của một thời điểm. */
function vnDay(at: Date): string {
  return new Date(at.getTime() + VN_OFFSET_MS).toISOString().slice(0, 10);
}

/** Mọi ngày giờ Việt Nam có giao với [from, to), cũ nhất trước. */
function vnDays(from: Date, to: Date): string[] {
  const last = vnDay(new Date(to.getTime() - 1));
  const days: string[] = [];
  for (
    let d = new Date(`${vnDay(from)}T00:00:00.000Z`);
    d.toISOString().slice(0, 10) <= last;
    d = new Date(d.getTime() + DAY_MS)
  )
    days.push(d.toISOString().slice(0, 10));
  return days;
}

/**
 * Lượt gọi AI và chi phí (F71, BR-37, RB-119), đọc bảng ai_calls.
 *
 * Quy tắc:
 * - Chỉ quản trị nền tảng (assertPlatformAdmin).
 * - Khoảng [from, to): to sau from, tối đa AI_USAGE_MAX_DAYS ngày (400 VALIDATION_FAILED).
 * - Tổng, theo ngày (giờ Việt Nam, đủ mọi ngày, ngày trống là 0), theo mô hình, theo tính năng (AI_FEATURES); 10 tổ chức,
 *   10 tài khoản tốn nhiều nhất. Tỉ lệ lỗi = errors / calls; thời gian phản hồi trung bình chỉ tính dòng có latencyMs.
 * - Không trả nội dung gửi tới AI (tên, câu hỏi quiz, bài làm).
 * - Ngân sách: chi phí từ đầu tháng giờ Việt Nam so với ESSAY_AI_BUDGET_MONTH_USD; warn khi >= AI_BUDGET_WARN_RATIO.
 * - Các nơi gọi AI (essay-exams grading, quizzes moderation) ghi thêm feature, orgId, accountId, inputTokens,
 *   outputTokens, latencyMs vào ai_calls.
 */
@Injectable()
export class AiUsageService {
  constructor(
    @Inject(AI_USAGE_REPOSITORY) private readonly repo: AiUsageRepository,
    private readonly clock: ClockService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /**
   * GET /platform-admin/ai-usage.
   * - Theo mô hình: tốn nhiều trước. Theo tính năng: đủ AI_FEATURES theo thứ tự khai báo (chưa có lượt là 0), giá trị
   *   lạ (nếu có) xếp sau.
   * - Chi phí làm tròn 6 chữ số thập phân; thời gian phản hồi trung bình làm tròn mili giây.
   */
  async report(user: AuthUser, query: AiUsageQueryDto): Promise<AiUsageReport> {
    assertPlatformAdmin(user);
    const from = new Date(query.from);
    const to = new Date(query.to);
    if (to.getTime() <= from.getTime())
      throw new AppError(
        'VALIDATION_FAILED',
        'Khoảng thời gian không hợp lệ.',
        [
          {
            field: 'to',
            message: 'Thời điểm kết thúc phải sau thời điểm bắt đầu.',
          },
        ],
      );
    if (to.getTime() - from.getTime() > AI_USAGE_MAX_DAYS * DAY_MS)
      throw new AppError('VALIDATION_FAILED', 'Khoảng thời gian quá dài.', [
        {
          field: 'to',
          message: `Chỉ xem được tối đa ${AI_USAGE_MAX_DAYS} ngày mỗi lần.`,
        },
      ]);

    const [all, days, models, features, topOrgs, topAccounts, budget] =
      await Promise.all([
        this.repo.aggregate(from, to, 'all'),
        this.repo.aggregate(from, to, 'day'),
        this.repo.aggregate(from, to, 'model'),
        this.repo.aggregate(from, to, 'feature'),
        this.repo.topOrgs(from, to),
        this.repo.topAccounts(from, to),
        this.budget(),
      ]);

    const dayMap = new Map(days.map((r) => [r.key, r]));
    const featureMap = new Map(features.map((r) => [r.key, r]));
    const known = new Set<string>(AI_FEATURES);
    const bucket = (key: string, row?: AiUsageAggRow): AiUsageBucket => ({
      key,
      ...totalsOf(row),
    });

    return {
      from: from.toISOString(),
      to: to.toISOString(),
      totals: totalsOf(all[0]),
      byDay: vnDays(from, to).map((date) => ({
        date,
        ...totalsOf(dayMap.get(date)),
      })),
      byModel: [...models]
        .sort((a, b) => b.costUsd - a.costUsd || b.calls - a.calls)
        .map((r) => bucket(r.key, r)),
      byFeature: [
        ...AI_FEATURES.map((f) => bucket(f, featureMap.get(f))),
        ...features
          .filter((r) => !known.has(r.key))
          .map((r) => bucket(r.key, r)),
      ],
      topOrgs: topOrgs.map((o) => ({ ...o, costUsd: roundUsd(o.costUsd) })),
      topAccounts: topAccounts.map((a) => ({
        ...a,
        costUsd: roundUsd(a.costUsd),
      })),
      budget,
    };
  }

  /**
   * Ngân sách AI tháng này; dùng trong report.
   * - Chưa đặt ESSAY_AI_BUDGET_MONTH_USD: budgetUsd, ratio null, warn false.
   * - Ngân sách 0 (AI chấm bài bị chặn hẳn) tính là đã chạm: ratio 1.
   */
  async budget(): Promise<AiBudgetStatus> {
    const monthCostUsd = roundUsd(
      await this.repo.costSince(vnMonthStart(this.clock.now())),
    );
    const configured = this.config.get('ESSAY_AI_BUDGET_MONTH_USD', {
      infer: true,
    });
    const budgetUsd =
      typeof configured === 'number' && Number.isFinite(configured)
        ? configured
        : null;
    if (budgetUsd === null)
      return { monthCostUsd, budgetUsd: null, ratio: null, warn: false };
    const ratio = budgetUsd > 0 ? monthCostUsd / budgetUsd : 1;
    return {
      monthCostUsd,
      budgetUsd,
      ratio: Math.round(ratio * 10_000) / 10_000,
      warn: ratio >= AI_BUDGET_WARN_RATIO,
    };
  }
}
