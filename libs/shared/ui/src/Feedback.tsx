'use client';

import {
  CircleCheck,
  CircleX,
  Info,
  Loader2,
  RefreshCw,
  TriangleAlert,
  WifiOff,
  type LucideIcon,
} from 'lucide-react';
import { common, useT } from '@classail/web-core/i18n';
import { aUi } from '@classail/web-core/i18n/messages/a-ui';
import { Button } from './Button';
import { Ic } from './Ic';
import { IllServerError } from './Illustrations';
import { Card } from './Layout';

const TONES = {
  success: ['var(--success)', 'var(--success-bg)', CircleCheck],
  warning: ['var(--warning)', 'var(--warning-bg)', TriangleAlert],
  danger: ['var(--destructive)', 'var(--danger-bg)', CircleX],
  info: ['var(--info)', 'var(--info-bg)', Info],
} as const;

/** Thông báo trong trang: luôn có chữ và icon, không chỉ màu (NFR-05). */
export function Notice({
  tone,
  title,
  children,
  icon,
}: {
  tone: keyof typeof TONES;
  title: string;
  children?: React.ReactNode;
  icon?: LucideIcon;
}) {
  const [color, bg, Def] = TONES[tone];
  return (
    <div
      role="status"
      style={{
        display: 'grid',
        gridTemplateColumns: '20px 1fr',
        gap: '4px 12px',
        alignItems: 'start',
        padding: '12px 16px',
        borderRadius: 'var(--radius-lg)',
        background: bg,
        color,
      }}
    >
      <Ic i={icon ?? Def} size={20} />
      <span
        className="sm md"
        style={{ lineHeight: '20px', color: 'var(--ink)' }}
      >
        {title}
      </span>
      <span />
      {children && (
        <span className="sm" style={{ color: 'var(--foreground)' }}>
          {children}
        </span>
      )}
    </div>
  );
}

export function OfflineBanner({ text, sub }: { text?: string; sub?: string }) {
  const t = useT(aUi);
  return (
    <div
      role="status"
      className="banner-up"
      style={{
        display: 'flex',
        gap: 10,
        alignItems: 'flex-start',
        padding: '10px 16px',
        background: 'var(--warning-bg)',
        color: 'var(--warning)',
      }}
    >
      <Ic i={WifiOff} size={18} style={{ marginTop: 2 }} />
      <span className="sm md">
        {text ?? t('feedback.offline')}
        {sub && (
          <span
            className="sm"
            style={{
              display: 'block',
              color: 'var(--muted-foreground)',
              fontWeight: 400,
            }}
          >
            {sub}
          </span>
        )}
      </span>
    </div>
  );
}

/** Đã lưu · Đang lưu… · Chưa lưu được (DESIGN.md §6). */
export function SaveIndicator({
  state,
  time = '14:02',
  onRetry,
}: {
  state: 'saved' | 'saving' | 'failed';
  time?: string;
  onRetry?: () => void;
}) {
  const t = useT(aUi);
  const tc = useT(common);
  if (state === 'saved')
    return (
      <span
        className="sm"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          color: 'var(--success)',
        }}
      >
        <Ic i={CircleCheck} />
        {t('feedback.savedAt', { time })}
      </span>
    );
  if (state === 'saving')
    return (
      <span
        className="sm muted"
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
      >
        <Ic i={Loader2} className="animate-spin" />
        {t('feedback.saving')}
      </span>
    );
  return (
    <span
      className="sm"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        color: 'var(--warning)',
      }}
    >
      <Ic i={TriangleAlert} />
      {t('feedback.saveFailed')}
      {onRetry && (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          {tc('action.retry')}
        </Button>
      )}
    </span>
  );
}

/**
 * Màn hình rỗng là lời mời: icon 24 trong ô bo 16 nền `role-bg` của vai trò (DESIGN.md §3b).
 * Màn trạng thái (lỗi tải, rỗng, đã gửi, hết giờ, kết thúc) truyền `illustration`: một hình vẽ tay
 * (ui/Illustrations.tsx) đứng thay ô icon, không ô nền, căn giữa trên tiêu đề, aria-hidden vì tiêu đề
 * và lời dẫn đã nói đủ. Cỡ hình đổi từ ô cũ: 56/60 → 120, 64 → 128, 72 → 136, 80 → 150.
 */
export function EmptyState({
  icon = Info,
  illustration,
  title,
  text,
  action,
}: {
  icon?: LucideIcon;
  illustration?: React.ReactNode;
  title: string;
  text: string;
  action?: React.ReactNode;
}) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 8,
        padding: '48px 24px',
        textAlign: 'center',
      }}
    >
      {illustration ? (
        <div style={{ marginBottom: 8 }}>{illustration}</div>
      ) : (
        <span
          style={{
            width: 52,
            height: 52,
            borderRadius: 16,
            background: 'var(--role-bg)',
            color: 'var(--role-ink)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 12,
          }}
        >
          <Ic i={icon} size={24} />
        </span>
      )}
      <h2 className="h2">{title}</h2>
      <p
        className="sm"
        style={{ maxWidth: 420, color: 'var(--muted-foreground)' }}
      >
        {text}
      </p>
      {action && <div style={{ marginTop: 12 }}>{action}</div>}
    </div>
  );
}

/** Lỗi: chuyện gì + làm gì tiếp (DESIGN.md §8). */
export function ErrorState({
  title,
  text,
  onRetry,
  bare,
  illustration,
}: {
  title?: string;
  text?: string;
  onRetry?: () => void;
  bare?: boolean;
  /** Mặc định là đèn huỳnh quang chập chờn (máy chủ lỗi); không tìm thấy thì truyền IllNotFound. */
  illustration?: React.ReactNode;
}) {
  const t = useT(aUi);
  const tc = useT(common);
  const body = (
    <EmptyState
      icon={TriangleAlert}
      illustration={illustration ?? <IllServerError size={120} />}
      title={title ?? t('feedback.errorTitle')}
      text={text ?? t('feedback.errorText')}
      action={
        onRetry && (
          <Button variant="secondary" icon={RefreshCw} onClick={onRetry}>
            {tc('action.retry')}
          </Button>
        )
      }
    />
  );
  return bare ? body : <Card>{body}</Card>;
}

/** Khung tải (skeleton): không dùng spinner toàn trang (DESIGN.md §6). */
export function Skel({ w = '100%' }: { w?: number | string }) {
  return <span className="skel skel-pulse" style={{ width: w }} />;
}

export function SkelCards({ n = 3 }: { n?: number }) {
  const t = useT(aUi);
  const ws = [180, 150, 200, 170, 190, 160];
  return (
    <div
      aria-busy="true"
      aria-label={t('feedback.loading')}
      style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
    >
      {ws.slice(0, n).map((w, i) => (
        <div
          key={i}
          className="card"
          style={{
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            boxShadow: 'var(--shadow-xs)',
          }}
        >
          <Skel w={w} />
          <Skel w="90%" />
          <Skel w="45%" />
        </div>
      ))}
    </div>
  );
}

export function SkelTable({
  heads,
  rows = 5,
}: {
  heads: string[];
  rows?: number;
}) {
  const ws = [180, 90, 60, 120, 100, 80];
  return (
    <div className="card" style={{ overflow: 'hidden' }} aria-busy="true">
      <table className="table">
        <thead>
          <tr>
            {heads.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }).map((_, i) => (
            <tr key={i}>
              {heads.map((h, j) => (
                <td key={h}>
                  <Skel w={ws[(i + j) % ws.length]} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
