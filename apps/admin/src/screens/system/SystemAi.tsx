'use client';

import { useState } from 'react';
import { AlertTriangle, BarChart3, CheckCircle2, Table2 } from 'lucide-react';
import {
  AI_FEATURES,
  AI_USAGE_MAX_DAYS,
  type AiBudgetStatus,
  type AiFeature,
  type AiUsageBucket,
  type AiUsageDay,
  type AiUsageQuery,
  type AiUsageReport,
} from '@classail/contracts';
import {
  Button,
  Card,
  Chip,
  ErrorState,
  Ic,
  IllForbidden,
  SkelCards,
  Stat,
  TextField,
} from '@classail/ui';
import { isApiError } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { useLocaleTag, useT } from '@classail/web-core/i18n';
import { Link } from '@classail/web-core/router';
import { AdminShell } from '../../components/AdminShell';
import { platform } from '../../messages/platform';
import { system } from '../../messages/system';
import { P } from '../../routes';
import { systemApi } from './api';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Giờ Việt Nam (UTC+7, không đổi giờ theo mùa): khoảng ngày và biểu đồ theo ngày đều theo giờ này (RB-119). */
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
/** Màu cột biểu đồ: một chuỗi số liệu nên một màu; --sea-sky đạt độ tương phản trên nền sáng và tối. */
const BAR_COLOR = 'var(--sea-sky)';
const CHART_HEIGHT = 180;

type Preset = 'thisMonth' | 'lastMonth' | 'last7' | 'last30' | 'last90';
const PRESETS: Preset[] = [
  'thisMonth',
  'lastMonth',
  'last7',
  'last30',
  'last90',
];

/** Khoảng ngày trên form: YYYY-MM-DD giờ Việt Nam, tính cả hai đầu. */
interface Range {
  from: string;
  to: string;
}

/** Hôm nay theo giờ Việt Nam. */
function vnToday(): string {
  return new Date(Date.now() + VN_OFFSET_MS).toISOString().slice(0, 10);
}

function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00.000Z`) + n * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

/** Số ngày của khoảng, tính cả hai đầu. */
function spanDays(r: Range): number {
  return (Date.parse(r.to) - Date.parse(r.from)) / DAY_MS + 1;
}

function presetRange(p: Preset): Range {
  const today = vnToday();
  const monthStart = `${today.slice(0, 8)}01`;
  switch (p) {
    case 'thisMonth':
      return { from: monthStart, to: today };
    case 'lastMonth': {
      const lastDay = addDays(monthStart, -1);
      return { from: `${lastDay.slice(0, 8)}01`, to: lastDay };
    }
    case 'last7':
      return { from: addDays(today, -6), to: today };
    case 'last30':
      return { from: addDays(today, -29), to: today };
    case 'last90':
      return { from: addDays(today, -89), to: today };
  }
}

/** Tham số API: `from` là 00:00 ngày đầu, `to` là 00:00 ngày sau ngày cuối (giờ Việt Nam), nửa mở [from, to). */
function toQuery(r: Range): AiUsageQuery {
  return {
    from: `${r.from}T00:00:00.000+07:00`,
    to: `${addDays(r.to, 1)}T00:00:00.000+07:00`,
  };
}

/** Bộ định dạng số, tiền, ngày theo ngôn ngữ đang chọn. */
function useFormat() {
  const tag = useLocaleTag();
  const t = useT(system);
  const int = new Intl.NumberFormat(tag);
  const compact = new Intl.NumberFormat(tag, {
    notation: 'compact',
    maximumFractionDigits: 1,
  });
  const pct = new Intl.NumberFormat(tag, {
    style: 'percent',
    maximumFractionDigits: 1,
  });
  const usd = (n: number) =>
    new Intl.NumberFormat(tag, {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      // Chi phí mỗi lượt rất nhỏ: dưới 1 USD giữ 4 chữ số thập phân để không hiện thành 0,00.
      maximumFractionDigits: n !== 0 && Math.abs(n) < 1 ? 4 : 2,
    }).format(n);
  const day = (d: string, opts: Intl.DateTimeFormatOptions) =>
    new Date(`${d}T00:00:00.000Z`).toLocaleDateString(tag, {
      timeZone: 'UTC',
      ...opts,
    });
  const latency = (ms: number | null) =>
    ms === null
      ? t('ai.none')
      : ms < 1000
        ? t('ai.ms', { value: int.format(ms) })
        : t('ai.seconds', {
            value: new Intl.NumberFormat(tag, {
              maximumFractionDigits: 1,
            }).format(ms / 1000),
          });
  const rate = (errors: number, calls: number) =>
    calls ? pct.format(errors / calls) : t('ai.none');
  return { int, compact, pct, usd, day, latency, rate };
}

/**
 * Chi phí AI (F71, RB-119): chọn khoảng ngày (mặc định tháng này, giờ Việt Nam), xem tổng, ngân sách tháng, biểu đồ
 * theo ngày và các bảng theo mô hình, tính năng, tổ chức, tài khoản tốn nhiều nhất. Chỉ quản trị nền tảng.
 */
export default function SystemAi() {
  const t = useT(system);
  const tp = useT(platform);
  const [preset, setPreset] = useState<Preset | null>('thisMonth');
  const [draft, setDraft] = useState<Range>(() => presetRange('thisMonth'));
  const [applied, setApplied] = useState<Range>(draft);
  const [error, setError] = useState<string>();

  const query = toQuery(applied);
  const q = useApiQuery(['system-ai-usage', query], () =>
    systemApi.aiUsage(query),
  );
  // Đổi khoảng thì giữ số liệu cũ (mờ đi) trong lúc tải, không nháy khung tải.
  const [kept, setKept] = useState<AiUsageReport>();
  if (q.data && q.data !== kept) setKept(q.data);
  const shown = q.data ?? (q.state === 'loading' ? kept : undefined);

  const apply = (r: Range, p: Preset | null) => {
    if (!r.from || !r.to || r.to < r.from) {
      setError(t('ai.rangeInvalid'));
      return;
    }
    if (spanDays(r) > AI_USAGE_MAX_DAYS) {
      setError(t('ai.rangeTooLong', { max: AI_USAGE_MAX_DAYS }));
      return;
    }
    setError(undefined);
    setPreset(p);
    setDraft(r);
    setApplied(r);
  };

  const filters = (
    <Card as="section" style={{ padding: 16 }}>
      <form
        aria-label={t('ai.filters')}
        onSubmit={(e) => {
          e.preventDefault();
          apply(draft, null);
        }}
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 12,
          alignItems: 'flex-end',
        }}
      >
        <div
          role="group"
          aria-label={t('ai.filters')}
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 8,
            alignSelf: 'center',
          }}
        >
          {PRESETS.map((p) => (
            <Chip
              key={p}
              active={preset === p}
              onClick={() => apply(presetRange(p), p)}
            >
              {t(`ai.presets.${p}`)}
            </Chip>
          ))}
        </div>
        <span style={{ flex: 1 }} />
        {/* Ngày tự chọn và nút Xem đi cùng nhau: thiếu chỗ thì cả cụm xuống dòng. */}
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
          <div style={{ width: 160 }}>
            <TextField
              type="date"
              label={t('ai.from')}
              value={draft.from}
              onChange={(e) => setDraft({ ...draft, from: e.target.value })}
            />
          </div>
          <div style={{ width: 160 }}>
            <TextField
              type="date"
              label={t('ai.to')}
              value={draft.to}
              onChange={(e) => setDraft({ ...draft, to: e.target.value })}
            />
          </div>
          <Button type="submit" variant="secondary">
            {t('ai.apply')}
          </Button>
        </div>
        {error && (
          <p
            role="alert"
            className="sm"
            style={{ flexBasis: '100%', margin: 0, color: 'var(--danger)' }}
          >
            {error}
          </p>
        )}
        <p className="sm muted" style={{ flexBasis: '100%', margin: 0 }}>
          {t('ai.rangeHint')}
        </p>
      </form>
    </Card>
  );

  const forbidden =
    q.state === 'error' && isApiError(q.error, 'PLATFORM_ADMIN_ONLY');

  let body: React.ReactNode;
  if (forbidden)
    body = (
      <ErrorState
        illustration={<IllForbidden size={120} />}
        title={tp('forbidden.title')}
        text={tp('forbidden.text')}
      />
    );
  else if (q.state === 'error')
    body = (
      <ErrorState
        title={t('ai.loadFailed')}
        text={q.error?.message}
        onRetry={q.retry}
      />
    );
  else if (!shown) body = <SkelCards n={4} />;
  else
    body = (
      <div
        aria-busy={q.state === 'loading'}
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
          opacity: q.state === 'loading' ? 0.55 : 1,
          transition: 'opacity 150ms',
        }}
      >
        <Report report={shown} />
      </div>
    );

  return (
    <AdminShell active="systemAi" title={t('ai.title')} sub={t('ai.sub')}>
      <div
        style={{
          maxWidth: 1100,
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        {!forbidden && filters}
        {body}
      </div>
    </AdminShell>
  );
}

function Report({ report }: { report: AiUsageReport }) {
  const t = useT(system);
  const f = useFormat();
  const { totals } = report;
  return (
    <>
      <BudgetCard budget={report.budget} />
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <Stat label={t('ai.totals.calls')} value={f.int.format(totals.calls)} />
        <Stat label={t('ai.totals.cost')} value={f.usd(totals.costUsd)} />
        <Stat
          label={t('ai.totals.tokensIn')}
          value={f.compact.format(totals.inputTokens)}
          sub={t('ai.totals.tokensOut', {
            value: f.compact.format(totals.outputTokens),
          })}
        />
        <Stat
          label={t('ai.totals.errorRate')}
          value={f.rate(totals.errors, totals.calls)}
          sub={t('ai.totals.errors', { count: totals.errors })}
        />
        <Stat
          label={t('ai.totals.latency')}
          value={f.latency(totals.avgLatencyMs)}
          sub={t('ai.totals.latencyHint')}
        />
      </div>
      <DailyCard days={report.byDay} />
      <BucketTable
        title={t('ai.byModel')}
        head={t('ai.cols.model')}
        rows={report.byModel}
        label={(k) => (
          <code className="sm" style={{ whiteSpace: 'nowrap' }}>
            {k}
          </code>
        )}
      />
      <BucketTable
        title={t('ai.byFeature')}
        head={t('ai.cols.feature')}
        rows={report.byFeature}
        label={(k) =>
          (AI_FEATURES as readonly string[]).includes(k) ? (
            t(`ai.features.${k as AiFeature}`)
          ) : (
            <code className="sm">{k}</code>
          )
        }
      />
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))',
          gap: 16,
        }}
      >
        <TopTable
          title={t('ai.topOrgs')}
          head={t('ai.cols.org')}
          rows={report.topOrgs.map((o) => ({
            id: o.orgId,
            to: P.systemOrg(o.orgId),
            name: o.orgName || t('ai.deletedOrg'),
            sub: null,
            calls: o.calls,
            costUsd: o.costUsd,
          }))}
        />
        <TopTable
          title={t('ai.topAccounts')}
          head={t('ai.cols.account')}
          rows={report.topAccounts.map((a) => ({
            id: a.accountId,
            to: P.systemAccount(a.accountId),
            name: a.name || t('ai.deletedAccount'),
            sub: a.email || null,
            calls: a.calls,
            costUsd: a.costUsd,
          }))}
        />
      </div>
    </>
  );
}

/**
 * Ngân sách tháng này (giờ Việt Nam): thanh đo đổi màu theo mức (thường, sắp chạm từ AI_BUDGET_WARN_RATIO, đã chạm),
 * kèm biểu tượng và chữ để không chỉ dựa vào màu.
 */
function BudgetCard({ budget }: { budget: AiBudgetStatus }) {
  const t = useT(system);
  const f = useFormat();
  if (budget.budgetUsd === null || budget.ratio === null)
    return (
      <Card as="section" style={{ padding: 16 }}>
        <h2 className="h3" style={{ margin: '0 0 4px' }}>
          {t('ai.budget.title')}
        </h2>
        <p className="sm muted" style={{ margin: 0 }}>
          {t('ai.budget.notSet', { spent: f.usd(budget.monthCostUsd) })}
        </p>
      </Card>
    );
  const over = budget.ratio >= 1;
  const tone = over ? 'danger' : budget.warn ? 'warning' : 'neutral';
  const fill = over
    ? 'var(--danger)'
    : budget.warn
      ? 'var(--warning)'
      : BAR_COLOR;
  const width = Math.min(100, Math.max(0, budget.ratio * 100));
  return (
    <Card as="section" style={{ padding: 16 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          gap: 12,
          flexWrap: 'wrap',
          marginBottom: 10,
        }}
      >
        <h2 className="h3" style={{ margin: 0 }}>
          {t('ai.budget.title')}
        </h2>
        <span className="num" style={{ fontWeight: 600 }}>
          {t('ai.budget.spent', {
            spent: f.usd(budget.monthCostUsd),
            budget: f.usd(budget.budgetUsd),
          })}
        </span>
        <span className="sm muted">
          {t('ai.budget.percent', { percent: f.pct.format(budget.ratio) })}
        </span>
        <span style={{ flex: 1 }} />
        <span
          className={`badge tone-${tone}`}
          role={budget.warn ? 'status' : undefined}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
        >
          <Ic i={budget.warn ? AlertTriangle : CheckCircle2} size={14} />
          {t(
            over
              ? 'ai.budget.over'
              : budget.warn
                ? 'ai.budget.warn'
                : 'ai.budget.ok',
          )}
        </span>
      </div>
      <div
        role="meter"
        aria-label={t('ai.budget.meter')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(budget.ratio * 100)}
        aria-valuetext={f.pct.format(budget.ratio)}
        style={{
          height: 8,
          borderRadius: 999,
          // Rãnh là bước nhạt của chính màu đang tô để đọc được mức trên cả thanh.
          background: `color-mix(in srgb, ${fill} 18%, transparent)`,
          overflow: 'hidden',
        }}
      >
        <span
          style={{
            display: 'block',
            height: '100%',
            width: `${width}%`,
            borderRadius: 999,
            background: fill,
          }}
        />
      </div>
    </Card>
  );
}

type Metric = 'calls' | 'cost';

/** Mốc trục tròn số: 4 khoảng đều, bước 1, 2, 5 × 10^n. */
function niceTicks(max: number): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step =
    [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? 10 * pow;
  const ticks: number[] = [];
  for (let v = 0; v < max + step / 2 && ticks.length < 7; v += step)
    ticks.push(Number(v.toPrecision(12)));
  if (ticks[ticks.length - 1] < max)
    ticks.push(Number((ticks.length * step).toPrecision(12)));
  return ticks;
}

/**
 * Biểu đồ cột theo ngày, một số liệu mỗi lần (lượt gọi hoặc chi phí, không hai trục). Rê chuột hay dùng phím mũi tên
 * để xem từng ngày; có bản bảng tương đương.
 */
function DailyCard({ days }: { days: AiUsageDay[] }) {
  const t = useT(system);
  const f = useFormat();
  const [metric, setMetric] = useState<Metric>('calls');
  const [asTable, setAsTable] = useState(false);
  const [active, setActive] = useState<number | null>(null);

  const value = (d: AiUsageDay) => (metric === 'calls' ? d.calls : d.costUsd);
  const fmt = (n: number) => (metric === 'calls' ? f.int.format(n) : f.usd(n));
  const tick = (n: number) =>
    metric === 'calls' ? f.compact.format(n) : f.usd(n);
  const max = Math.max(0, ...days.map(value));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1] || 1;
  const peak = max > 0 ? days.findIndex((d) => value(d) === max) : -1;
  const every = Math.max(1, Math.ceil(days.length / 10));
  const shortDay = (d: string) =>
    f.day(d, { day: 'numeric', month: 'numeric' });
  const metricLabel = t(`ai.chart.${metric}`);
  const empty = days.every((d) => d.calls === 0);

  const tooltip =
    active !== null && days[active] ? (
      <div
        role="status"
        className="card"
        style={{
          position: 'absolute',
          bottom: CHART_HEIGHT + 8,
          left: `${((active + 0.5) / days.length) * 100}%`,
          transform: 'translateX(-50%)',
          padding: '6px 10px',
          boxShadow: 'var(--shadow-sm)',
          whiteSpace: 'nowrap',
          pointerEvents: 'none',
          zIndex: 1,
        }}
      >
        <div className="num" style={{ fontWeight: 600 }}>
          {fmt(value(days[active]))}
        </div>
        <div className="sm muted">
          {f.day(days[active].date, {
            weekday: 'short',
            day: 'numeric',
            month: 'numeric',
          })}
          {metric === 'cost'
            ? ` · ${t('ai.calls', { count: days[active].calls })}`
            : ''}
        </div>
      </div>
    ) : null;

  return (
    <Card as="section" style={{ padding: 16 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          flexWrap: 'wrap',
          marginBottom: 12,
        }}
      >
        <h2 className="h3" style={{ margin: 0 }}>
          {t('ai.chart.title')}
        </h2>
        <span style={{ flex: 1 }} />
        <div
          role="group"
          aria-label={t('ai.chart.metric')}
          style={{ display: 'flex', gap: 6 }}
        >
          {(['calls', 'cost'] as const).map((m) => (
            <Chip key={m} active={metric === m} onClick={() => setMetric(m)}>
              {t(`ai.chart.${m}`)}
            </Chip>
          ))}
        </div>
        <Button
          variant="ghost"
          size="sm"
          icon={asTable ? BarChart3 : Table2}
          onClick={() => setAsTable(!asTable)}
        >
          {asTable ? t('ai.chart.showChart') : t('ai.chart.showTable')}
        </Button>
      </div>
      {empty && (
        <p className="sm muted" style={{ margin: '0 0 8px' }}>
          {t('ai.chart.empty')}
        </p>
      )}
      {asTable ? (
        <div style={{ overflowX: 'auto', maxHeight: 360 }}>
          <table className="table">
            <thead>
              <tr>
                <th>{t('ai.cols.date')}</th>
                <th style={{ textAlign: 'right' }}>{t('ai.cols.calls')}</th>
                <th style={{ textAlign: 'right' }}>{t('ai.cols.errors')}</th>
                <th style={{ textAlign: 'right' }}>{t('ai.cols.cost')}</th>
                <th style={{ textAlign: 'right' }}>{t('ai.cols.latency')}</th>
              </tr>
            </thead>
            <tbody>
              {days.map((d) => (
                <tr key={d.date}>
                  <td>
                    {f.day(d.date, {
                      weekday: 'short',
                      day: 'numeric',
                      month: 'numeric',
                    })}
                  </td>
                  <td className="num" style={{ textAlign: 'right' }}>
                    {f.int.format(d.calls)}
                  </td>
                  <td className="num" style={{ textAlign: 'right' }}>
                    {f.int.format(d.errors)}
                  </td>
                  <td className="num" style={{ textAlign: 'right' }}>
                    {f.usd(d.costUsd)}
                  </td>
                  <td className="num" style={{ textAlign: 'right' }}>
                    {f.latency(d.avgLatencyMs)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 8 }}>
          {/* Trục dọc: mốc tròn số, chữ màu chữ phụ. */}
          <div
            aria-hidden
            style={{
              position: 'relative',
              height: CHART_HEIGHT,
              // Đủ rộng cho nhãn dài nhất (ví dụ "0,80 US$") để chữ không bị cắt ở mép trái.
              minWidth: `${Math.max(3, ...ticks.map((v) => tick(v).length)) * 0.62 + 0.5}em`,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {ticks.map((v) => (
              <span
                key={v}
                className="sm muted"
                style={{
                  position: 'absolute',
                  right: 0,
                  bottom: `${(v / top) * 100}%`,
                  transform: 'translateY(50%)',
                  lineHeight: 1,
                }}
              >
                {tick(v)}
              </span>
            ))}
          </div>
          <div style={{ flex: 1, minWidth: 0, position: 'relative' }}>
            {tooltip}
            <div
              role="img"
              tabIndex={0}
              aria-label={t('ai.chart.label', {
                metric: metricLabel,
                from: days.length ? shortDay(days[0].date) : '',
                to: days.length ? shortDay(days[days.length - 1].date) : '',
              })}
              onKeyDown={(e) => {
                if (!days.length) return;
                if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                  e.preventDefault();
                  const step = e.key === 'ArrowRight' ? 1 : -1;
                  setActive((i) =>
                    i === null
                      ? step > 0
                        ? 0
                        : days.length - 1
                      : Math.min(days.length - 1, Math.max(0, i + step)),
                  );
                }
              }}
              onFocus={() => setActive((i) => i ?? days.length - 1)}
              onBlur={() => setActive(null)}
              onPointerLeave={() => setActive(null)}
              style={{
                position: 'relative',
                height: CHART_HEIGHT,
                display: 'flex',
                alignItems: 'flex-end',
                outlineOffset: 4,
              }}
            >
              {/* Lưới ngang: đường mảnh một bậc khác nền, nằm dưới cột. */}
              {ticks.map((v) => (
                <span
                  key={v}
                  aria-hidden
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    bottom: `${(v / top) * 100}%`,
                    borderTop: '1px solid var(--border)',
                  }}
                />
              ))}
              {days.map((d, i) => {
                const h = (value(d) / top) * 100;
                return (
                  <div
                    key={d.date}
                    data-testid="ai-day"
                    onPointerEnter={() => setActive(i)}
                    style={{
                      flex: 1,
                      height: '100%',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'flex-end',
                      alignItems: 'center',
                      padding: '0 1px',
                      position: 'relative',
                    }}
                  >
                    {i === peak && (
                      <span
                        className="sm muted num"
                        style={{
                          position: 'absolute',
                          bottom: `calc(${h}% + 4px)`,
                          whiteSpace: 'nowrap',
                          lineHeight: 1,
                        }}
                      >
                        {fmt(value(d))}
                      </span>
                    )}
                    <span
                      style={{
                        display: 'block',
                        width: '100%',
                        maxWidth: 24,
                        height: `${h}%`,
                        minHeight: value(d) > 0 ? 2 : 0,
                        borderRadius: '4px 4px 0 0',
                        background: BAR_COLOR,
                        opacity: active === null || active === i ? 1 : 0.55,
                        position: 'relative',
                      }}
                    />
                  </div>
                );
              })}
            </div>
            {/* Trục ngang: nhãn ngày thưa (tối đa khoảng 10 nhãn) để không chồng chữ. */}
            <div
              aria-hidden
              style={{ display: 'flex', marginTop: 6, minHeight: 18 }}
            >
              {days.map((d, i) => (
                <span
                  key={d.date}
                  className="sm muted"
                  style={{
                    flex: 1,
                    textAlign: 'center',
                    whiteSpace: 'nowrap',
                    overflow: 'visible',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {i % every === 0 ? shortDay(d.date) : ''}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}

function BucketTable({
  title,
  head,
  rows,
  label,
}: {
  title: string;
  head: string;
  rows: AiUsageBucket[];
  label: (key: string) => React.ReactNode;
}) {
  const t = useT(system);
  const f = useFormat();
  return (
    <Card as="section" style={{ padding: 0, overflowX: 'auto' }}>
      <h2 className="h3" style={{ margin: 0, padding: '14px 16px 6px' }}>
        {title}
      </h2>
      {rows.length === 0 ? (
        <p className="sm muted" style={{ margin: 0, padding: '0 16px 16px' }}>
          {t('ai.noRows')}
        </p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>{head}</th>
              <th style={{ textAlign: 'right' }}>{t('ai.cols.calls')}</th>
              <th style={{ textAlign: 'right' }}>{t('ai.totals.errorRate')}</th>
              <th style={{ textAlign: 'right' }}>{t('ai.cols.tokensIn')}</th>
              <th style={{ textAlign: 'right' }}>{t('ai.cols.tokensOut')}</th>
              <th style={{ textAlign: 'right' }}>{t('ai.cols.cost')}</th>
              <th style={{ textAlign: 'right' }}>{t('ai.cols.latency')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <td>{label(r.key)}</td>
                <td className="num" style={{ textAlign: 'right' }}>
                  {f.int.format(r.calls)}
                </td>
                <td className="num" style={{ textAlign: 'right' }}>
                  {f.rate(r.errors, r.calls)}
                </td>
                <td className="num" style={{ textAlign: 'right' }}>
                  {f.compact.format(r.inputTokens)}
                </td>
                <td className="num" style={{ textAlign: 'right' }}>
                  {f.compact.format(r.outputTokens)}
                </td>
                <td className="num" style={{ textAlign: 'right' }}>
                  {f.usd(r.costUsd)}
                </td>
                <td className="num" style={{ textAlign: 'right' }}>
                  {f.latency(r.avgLatencyMs)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

function TopTable({
  title,
  head,
  rows,
}: {
  title: string;
  head: string;
  rows: {
    id: string;
    to: string;
    name: string;
    sub: string | null;
    calls: number;
    costUsd: number;
  }[];
}) {
  const t = useT(system);
  const f = useFormat();
  return (
    <Card as="section" style={{ padding: 0, overflowX: 'auto' }}>
      <h2 className="h3" style={{ margin: 0, padding: '14px 16px 6px' }}>
        {title}
      </h2>
      {rows.length === 0 ? (
        <p className="sm muted" style={{ margin: 0, padding: '0 16px 16px' }}>
          {t('ai.noRows')}
        </p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>{head}</th>
              <th style={{ textAlign: 'right' }}>{t('ai.cols.calls')}</th>
              <th style={{ textAlign: 'right' }}>{t('ai.cols.cost')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <Link to={r.to} title={r.id}>
                    {r.name}
                  </Link>
                  {r.sub && <div className="sm muted">{r.sub}</div>}
                </td>
                <td className="num" style={{ textAlign: 'right' }}>
                  {f.int.format(r.calls)}
                </td>
                <td className="num" style={{ textAlign: 'right' }}>
                  {f.usd(r.costUsd)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}
