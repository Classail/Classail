'use client';

import { RoleDot } from '../ui/Badge';

/**
 * Host khi chiếu (T-05 → T-07): Sân khấu (`theme-stage`, nền tối phẳng), không thanh bên, chữ từ 20px trở lên.
 * Trên cùng: tên quiz + nhãn trạng thái + ô vai trò (màu + biểu tượng) + số người. Dưới: hàng điều khiển ở góc phải.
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
      className="aq m role-teacher theme-stage page-bg"
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        color: 'var(--ink)',
        position: 'relative',
      }}
    >
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 16,
          minHeight: 76,
          padding: '0 36px',
          flexWrap: 'wrap',
        }}
      >
        <span className="h3">{title}</span>
        {badge}
        <RoleDot role="teacher" />
        <span style={{ flex: 1 }} />
        <span className="md" style={{ color: 'var(--text-muted)' }}>
          {right}
        </span>
      </header>
      {banner}
      <section
        style={{
          flex: 1,
          minHeight: 0,
          padding: '24px 36px',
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
            padding: '0 36px',
            flexWrap: 'wrap',
          }}
        >
          {footer}
        </footer>
      )}
    </div>
  );
}
