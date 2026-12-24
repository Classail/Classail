'use client';

import { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CircleSlash,
  Crown,
  RefreshCw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  AI_BUDGET_WARN_RATIO,
  type OverviewTrendPoint,
  type PlanState,
  type ServiceState,
  type SystemOverview as Overview,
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
} from '@classail/ui';
import { isApiError } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { Link } from '@classail/web-core/router';
import { useLocaleTag, useT } from '@classail/web-core/i18n';
import { AdminShell } from '../../components/AdminShell';
import { platform } from '../../messages/platform';
import { system } from '../../messages/system';
import { P } from '../../routes';
import { systemApi } from './api';

const RANGES = [7, 30, 90] as const;
type Range = (typeof RANGES)[number];

type Metric = Exclude<keyof OverviewTrendPoint, 'date'>;
const METRICS: Metric[] = [
  'activeAccounts',
  'newAccounts',
  'newOrganizations',
  'liveSessions',
  'attempts',
];

const PLAN_ROWS: {
  key: 'expiring' | 'grace' | 'readOnly';
  state: PlanState;
}[] = [
  { key: 'expiring', state: 'EXPIRING' },
  { key: 'grace', state: 'GRACE' },
  { key: 'readOnly', state: 'READ_ONLY' },
];

const SERVICE_LOOK: Record<
  ServiceState,
  { tone: string; icon: typeof CheckCircle2 }
> = {
  UP: { tone: 'tone-success', icon: CheckCircle2 },
  DOWN: { tone: 'tone-danger', icon: XCircle },
  DISABLED: { tone: 'tone-neutral', icon: CircleSlash },
};

/** Lưới tối đa `cols` cột, mỗi ô rộng ít nhất `min` px; hẹp thì tự xuống ít cột hơn (không để một ô lẻ loi cuối hàng). */
const grid = (min: number, cols: number): React.CSSProperties => ({
  display: 'grid',
  gridTemplateColumns: `repeat(auto-fit, minmax(max(${min}px, calc((100% - ${(cols - 1) * 12}px) / ${cols})), 1fr))`,
  gap: 12,
});

/**
 * Tổng quan hệ thống (F67, RB-115): số đếm toàn nền tảng, hàng chờ, trạng thái gói, ngân sách AI, dịch vụ và xu
 * hướng theo ngày. Chỉ số tổng hợp, không có dữ liệu của từng người học.
 */
export default function SystemOverview() {
  const t = useT(system);
  const tp = useT(platform);
  const tag = useLocaleTag();
  const [days, setDays] = useState<Range>(30);
  const q = useApiQuery(['system-overview'], () => systemApi.overview());
  const trend = useApiQuery(['system-overview-trends', days], () =>
    systemApi.trends(days),
  );

  const forbidden =
    q.state === 'error' && isApiError(q.error, 'PLATFORM_ADMIN_ONLY');
  const num = (n: number) => n.toLocaleString(tag);

  let body: React.ReactNode;
  if (forbidden)
    body = (
      <ErrorState
        illustration={<IllForbidden size={120} />}
        title={tp('forbidden.title')}
        text={tp('forbidden.text')}
      />
    );
  else if (q.state === 'loading') body = <SkelCards n={3} />;
  else if (q.state === 'error' || !q.data)
    body = <ErrorState title={t('overview.loadFailed')} onRetry={q.retry} />;
  else {
    const o = q.data;
    body = (
      <>
        <section aria-label={t('overview.totals.label')} style={grid(160, 4)}>
          <Stat
            label={t('overview.totals.accounts')}
            value={num(o.totals.accounts)}
            sub={t('overview.totals.accountsSub', {
              count: num(o.newThisWeek.accounts),
            })}
          />
          <Stat
            label={t('overview.totals.organizations')}
            value={num(o.totals.organizations)}
            sub={t('overview.totals.organizationsSub', {
              count: num(o.newThisWeek.organizations),
            })}
          />
          <Stat
            label={t('overview.totals.active')}
            value={num(o.activeAccounts.last7Days)}
            sub={t('overview.totals.activeSub', {
              count: num(o.activeAccounts.last30Days),
            })}
          />
          <Stat
            label={t('overview.totals.publicQuizzes')}
            value={num(o.totals.publicQuizzes)}
            sub={t('overview.totals.publicQuizzesSub', {
              count: num(o.totals.privateQuizzes),
            })}
          />
          <Stat
            label={t('overview.totals.liveSessions')}
            value={num(o.totals.liveSessions)}
          />
          <Stat
            label={t('overview.totals.attempts')}
            value={num(o.totals.attempts)}
          />
          <Stat
            label={t('overview.totals.classOwners')}
            value={num(o.personal.classOwners)}
          />
          <Stat
            label={t('overview.totals.pro')}
            value={num(o.personal.pro)}
            sub={t('overview.totals.proSub')}
          />
        </section>
        <div style={grid(260, 2)}>
          <PendingCard pending={o.pending} num={num} />
          <PlansCard plans={o.plans} num={num} />
          <AiBudgetCard budget={o.aiBudget} />
          <ServicesCard services={o.services} />
        </div>
      </>
    );
  }

  return (
    <AdminShell
      active="systemOverview"
      title={t('overview.title')}
      sub={t('overview.sub')}
      actions={
        q.data && !forbidden ? (
          <span
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
          >
            <span className="sm muted">
              {t('overview.generatedAt', {
                time: new Date(q.data.generatedAt).toLocaleTimeString(tag),
              })}
            </span>
            <Button
              variant="secondary"
              size="sm"
              icon={RefreshCw}
              onClick={() => {
                void q.reload();
                void trend.reload();
              }}
            >
              {t('overview.refresh')}
            </Button>
          </span>
        ) : undefined
      }
    >
      <div
        style={{
          maxWidth: 1100,
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        {body}
        {!forbidden && (
          <TrendSection
            days={days}
            onDays={setDays}
            state={trend.state}
            data={trend.data}
            onRetry={trend.retry}
          />
        )}
      </div>
    </AdminShell>
  );
}

function CardTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="h4" style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>
      {children}
    </h2>
  );
}

/** Một dòng nhãn bên trái, số bên phải. */
function Row({
  label,
  value,
  to,
  ariaLabel,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  to?: string;
  ariaLabel?: string;
}) {
  const inner = (
    <>
      <span>{label}</span>
      <span className="num" style={{ fontWeight: 600 }}>
        {value}
      </span>
    </>
  );
  const style: React.CSSProperties = {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    padding: '6px 0',
    color: 'inherit',
    textDecoration: 'none',
  };
  return (
    <li style={{ listStyle: 'none' }}>
      {to ? (
        <Link to={to} style={style} aria-label={ariaLabel}>
          {inner}
        </Link>
      ) : (
        <div style={style}>{inner}</div>
      )}
    </li>
  );
}

const cardStyle: React.CSSProperties = {
  padding: 16,
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
};
const listStyle: React.CSSProperties = { margin: 0, padding: 0, flex: 1 };

function PendingCard({
  pending,
  num,
}: {
  pending: Overview['pending'];
  num: (n: number) => string;
}) {
  const t = useT(system);
  return (
    <Card
      as="section"
      style={cardStyle}
      aria-label={t('overview.pending.title')}
    >
      <CardTitle>{t('overview.pending.title')}</CardTitle>
      <ul style={listStyle}>
        <Row
          label={t('overview.pending.moderation')}
          value={num(pending.moderation)}
        />
        <Row
          label={t('overview.pending.reports')}
          value={num(pending.reports)}
        />
      </ul>
      <Button to={P.platform} variant="secondary" size="sm" icon={Crown}>
        {t('overview.pending.open')}
      </Button>
    </Card>
  );
}

function PlansCard({
  plans,
  num,
}: {
  plans: Overview['plans'];
  num: (n: number) => string;
}) {
  const t = useT(system);
  return (
    <Card as="section" style={cardStyle} aria-label={t('overview.plans.title')}>
      <CardTitle>{t('overview.plans.title')}</CardTitle>
      <ul style={listStyle}>
        {PLAN_ROWS.map(({ key, state }) => (
          <Row
            key={key}
            to={`${P.systemOrgs}?planState=${state}`}
            ariaLabel={t('overview.plans.view', {
              state: t(`overview.plans.${key}`),
            })}
            label={
              <span
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                {t(`overview.plans.${key}`)}
                <Ic i={ArrowRight} size={14} />
              </span>
            }
            value={num(plans[key])}
          />
        ))}
      </ul>
    </Card>
  );
}

function AiBudgetCard({ budget }: { budget: Overview['aiBudget'] }) {
  const t = useT(system);
  const tag = useLocaleTag();
  const usd = (n: number) =>
    n.toLocaleString(tag, {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 2,
    });
  const pct = (r: number) =>
    r.toLocaleString(tag, { style: 'percent', maximumFractionDigits: 0 });
  return (
    <Card as="section" style={cardStyle} aria-label={t('overview.ai.title')}>
      <CardTitle>{t('overview.ai.title')}</CardTitle>
      {budget.budgetUsd === null || budget.ratio === null ? (
        <div
          style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}
        >
          <span className="num" style={{ fontSize: 20, fontWeight: 600 }}>
            {t('overview.ai.spentOnly', { cost: usd(budget.monthCostUsd) })}
          </span>
          <span className="sm muted">{t('overview.ai.noBudget')}</span>
        </div>
      ) : (
        <div
          style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}
        >
          <span className="num" style={{ fontSize: 20, fontWeight: 600 }}>
            {t('overview.ai.spent', {
              cost: usd(budget.monthCostUsd),
              budget: usd(budget.budgetUsd),
            })}
          </span>
          <BudgetMeter
            ratio={budget.ratio}
            warn={budget.warn}
            label={t('overview.ai.meter')}
          />
          {budget.warn ? (
            <span
              className="badge tone-warning"
              style={{ alignSelf: 'flex-start' }}
            >
              <Ic i={AlertTriangle} size={14} />
              {t('overview.ai.warn', { percent: pct(budget.ratio) })}
            </span>
          ) : (
            <span className="sm muted">
              {t('overview.ai.ratio', { percent: pct(budget.ratio) })}
            </span>
          )}
        </div>
      )}
      <Button to={P.systemAi} variant="secondary" size="sm" icon={Sparkles}>
        {t('overview.ai.open')}
      </Button>
    </Card>
  );
}

/** Thanh mức dùng: cùng một màu trên rãnh nhạt, vạch mốc ở ngưỡng cảnh báo; vượt ngưỡng thì đổi màu cảnh báo. */
function BudgetMeter({
  ratio,
  warn,
  label,
}: {
  ratio: number;
  warn: boolean;
  label: string;
}) {
  const percent = Math.round(ratio * 100);
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      style={{
        position: 'relative',
        height: 8,
        borderRadius: 999,
        background: 'var(--muted)',
      }}
    >
      <span
        style={{
          position: 'absolute',
          inset: 0,
          width: `${Math.min(100, Math.max(0, percent))}%`,
          borderRadius: 999,
          background: warn ? 'var(--warning)' : 'var(--primary)',
        }}
      />
      <span
        aria-hidden
        style={{
          position: 'absolute',
          top: -3,
          bottom: -3,
          left: `${AI_BUDGET_WARN_RATIO * 100}%`,
          width: 2,
          background: 'var(--foreground)',
          opacity: 0.4,
        }}
      />
    </div>
  );
}

function ServicesCard({ services }: { services: Overview['services'] }) {
  const t = useT(system);
  const status = (s: ServiceState) => (
    <span className={`badge ${SERVICE_LOOK[s].tone}`}>
      <Ic i={SERVICE_LOOK[s].icon} size={14} />
      {t(`overview.services.${s}`)}
    </span>
  );
  return (
    <Card
      as="section"
      style={cardStyle}
      aria-label={t('overview.services.title')}
    >
      <CardTitle>{t('overview.services.title')}</CardTitle>
      <ul style={listStyle}>
        <Row
          label={t('overview.services.database')}
          value={status(services.database)}
        />
        <Row
          label={t('overview.services.redis')}
          value={status(services.redis)}
        />
        <Row
          label={t('overview.services.version')}
          value={<code className="sm">{services.version}</code>}
        />
      </ul>
    </Card>
  );
}

function TrendSection({
  days,
  onDays,
  state,
  data,
  onRetry,
}: {
  days: Range;
  onDays: (d: Range) => void;
  state: 'loading' | 'error' | 'empty' | 'ready';
  data: OverviewTrendPoint[] | undefined;
  onRetry: () => void;
}) {
  const t = useT(system);
  const tag = useLocaleTag();
  // Đổi khoảng thì giữ biểu đồ cũ (mờ đi) trong lúc tải, không nhảy khung.
  const last = useRef<OverviewTrendPoint[] | undefined>(undefined);
  if (data) last.current = data;
  const shown = data ?? last.current;

  const dateLabel = (d: string) =>
    new Date(`${d}T00:00:00`).toLocaleDateString(tag, {
      day: '2-digit',
      month: '2-digit',
    });

  let content: React.ReactNode;
  if (state === 'error')
    content = (
      <ErrorState
        bare
        title={t('overview.trend.loadFailed')}
        onRetry={onRetry}
      />
    );
  else if (!shown) content = <SkelCards n={1} />;
  else
    content = (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          opacity: data ? 1 : 0.5,
          transition: 'opacity .15s',
        }}
        aria-busy={!data}
      >
        <div style={grid(260, 3)}>
          {METRICS.map((m) => (
            <TrendChart
              key={m}
              metric={m}
              points={shown}
              dateLabel={dateLabel}
            />
          ))}
        </div>
        <details>
          <summary className="sm" style={{ cursor: 'pointer' }}>
            {t('overview.trend.table')}
          </summary>
          <div style={{ overflowX: 'auto', marginTop: 8 }}>
            <table className="table">
              <thead>
                <tr>
                  <th>{t('overview.trend.date')}</th>
                  {METRICS.map((m) => (
                    <th key={m}>{t(`overview.trend.${m}`)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((p) => (
                  <tr key={p.date}>
                    <td className="num">{p.date}</td>
                    {METRICS.map((m) => (
                      <td key={m} className="num">
                        {p[m].toLocaleString(tag)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </div>
    );

  return (
    <Card
      as="section"
      aria-label={t('overview.trend.title')}
      style={{ ...cardStyle, gap: 12 }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ flex: 1, minWidth: 200 }}>
          <CardTitle>{t('overview.trend.title')}</CardTitle>
          <span className="sm muted">
            {t('overview.trend.sub')} · {t('overview.trend.hint')}
          </span>
        </div>
        <div
          role="group"
          aria-label={t('overview.trend.range')}
          style={{ display: 'flex', gap: 6 }}
        >
          {RANGES.map((r) => (
            <Chip key={r} active={r === days} onClick={() => onDays(r)}>
              {t('overview.trend.days', { days: r })}
            </Chip>
          ))}
        </div>
      </div>
      {content}
    </Card>
  );
}

const CHART_W = 300;
const CHART_H = 88;

/**
 * Cột theo ngày của một chỉ số (một chuỗi, một trục, không cần chú giải: tiêu đề là tên chỉ số). Rê chuột lên vùng
 * ngày để đọc số; bảng bên dưới có đủ số liệu cho người không dùng chuột.
 */
function TrendChart({
  metric,
  points,
  dateLabel,
}: {
  metric: Metric;
  points: OverviewTrendPoint[];
  dateLabel: (d: string) => string;
}) {
  const t = useT(system);
  const tag = useLocaleTag();
  const [hover, setHover] = useState<number | null>(null);
  const values = points.map((p) => p[metric]);
  const max = Math.max(1, ...values);
  const sum = values.reduce((a, b) => a + b, 0);
  const n = Math.max(1, points.length);
  const slot = CHART_W / n;
  const gap = Math.min(2, slot * 0.3);
  const barW = Math.max(1, slot - gap);
  const radius = Math.min(4, barW / 2);
  // Tài khoản hoạt động mỗi ngày có thể trùng người giữa các ngày, nên không cộng dồn: hiện trung bình mỗi ngày.
  const headline =
    metric === 'activeAccounts'
      ? t('overview.trend.average', {
          count: Math.round(sum / n).toLocaleString(tag),
        })
      : t('overview.trend.total', { count: sum.toLocaleString(tag) });
  const focus = hover !== null ? points[hover] : undefined;

  return (
    <figure
      style={{
        margin: 0,
        padding: 12,
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius-md)',
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
      }}
    >
      <figcaption style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span style={{ fontWeight: 600 }}>{t(`overview.trend.${metric}`)}</span>
        <span className="sm muted num" aria-live="polite">
          {focus
            ? t('overview.trend.point', {
                date: dateLabel(focus.date),
                count: focus[metric].toLocaleString(tag),
              })
            : headline}
        </span>
      </figcaption>
      <svg
        viewBox={`0 0 ${CHART_W} ${CHART_H + 14}`}
        width="100%"
        role="img"
        aria-label={`${t('overview.trend.chart', {
          metric: t(`overview.trend.${metric}`),
          days: points.length,
        })}: ${headline}`}
        onMouseLeave={() => setHover(null)}
        style={{ display: 'block', overflow: 'visible' }}
      >
        <line
          x1={0}
          x2={CHART_W}
          y1={CHART_H}
          y2={CHART_H}
          stroke="var(--border)"
          strokeWidth={1}
        />
        {sum > 0 && (
          <text
            x={0}
            y={8}
            fontSize={9}
            fill="var(--muted-foreground)"
            aria-hidden
          >
            {max.toLocaleString(tag)}
          </text>
        )}
        {points.map((p, i) => {
          const v = p[metric];
          const h = v === 0 ? 0 : Math.max(2, (v / max) * (CHART_H - 12));
          const x = i * slot + gap / 2;
          return (
            <g key={p.date} onMouseEnter={() => setHover(i)}>
              {/* Vùng bắt chuột cao hết biểu đồ và rộng cả khe, lớn hơn cột. */}
              <rect
                x={i * slot}
                y={0}
                width={slot}
                height={CHART_H}
                fill="transparent"
              />
              {h > 0 && (
                <path
                  d={barPath(x, CHART_H, barW, h, radius)}
                  fill="var(--primary)"
                  opacity={hover === null || hover === i ? 1 : 0.45}
                />
              )}
            </g>
          );
        })}
        {points.length > 0 && (
          <>
            <text
              x={0}
              y={CHART_H + 12}
              fontSize={9}
              fill="var(--muted-foreground)"
              aria-hidden
            >
              {dateLabel(points[0].date)}
            </text>
            <text
              x={CHART_W}
              y={CHART_H + 12}
              fontSize={9}
              textAnchor="end"
              fill="var(--muted-foreground)"
              aria-hidden
            >
              {dateLabel(points[points.length - 1].date)}
            </text>
          </>
        )}
      </svg>
    </figure>
  );
}

/** Cột bo tròn ở đầu (phía trên), đáy vuông nằm trên trục. */
function barPath(x: number, base: number, w: number, h: number, r: number) {
  const rr = Math.min(r, h);
  const top = base - h;
  return [
    `M${x},${base}`,
    `V${top + rr}`,
    `Q${x},${top} ${x + rr},${top}`,
    `H${x + w - rr}`,
    `Q${x + w},${top} ${x + w},${top + rr}`,
    `V${base}`,
    'Z',
  ].join(' ');
}
