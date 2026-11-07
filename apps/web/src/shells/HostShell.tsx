'use client';

import { RoleBadge } from '../ui/Badge';

/**
 * Host khi chiếu (T-05 → T-07): nền tối `host-bg` có chấm bi, không thanh bên, chữ từ cỡ h2 trở lên.
 * Trên cùng: tên quiz + nhãn trạng thái + nhãn vai trò + số người. Dưới: hàng điều khiển ở góc phải.
 */
export function HostShell({
  title,
  badge,
  right,
  children,
  footer,
  banner,
}: {
  title: React.ReactNode;
  badge?: React.ReactNode;
  right?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  banner?: React.ReactNode;
}) {
  return (
    <div
      className="aq m role-teacher dots-host"
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        color: 'var(--text-on-dark)',
        position: 'relative',
      }}
    >
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 16,
          minHeight: 68,
          padding: '0 48px',
          borderBottom: '3px solid var(--host-border)',
          background: 'var(--host-bg)',
          flexWrap: 'wrap',
        }}
      >
        <span className="h3">{title}</span>
        {badge}
        <RoleBadge role="teacher" />
        <span style={{ flex: 1 }} />
        <span className="md" style={{ color: 'var(--text-muted-on-dark)' }}>
          {right}
        </span>
      </header>
      {banner}
      <section
        style={{
          flex: 1,
          minHeight: 0,
          padding: '32px 48px',
          display: 'flex',
          gap: 48,
          flexWrap: 'wrap',
        }}
      >
        {children}
      </section>
      {footer && (
        <footer
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: 12,
            minHeight: 92,
            padding: '0 48px',
            borderTop: '3px solid var(--host-border)',
            background: 'var(--host-bg)',
            flexWrap: 'wrap',
          }}
        >
          {footer}
        </footer>
      )}
    </div>
  );
}
