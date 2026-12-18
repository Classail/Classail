'use client';

import { RoleDot } from '@classail/ui';

/**
 * Host khi chiếu (T-05 → T-07): Sân khấu (`theme-stage`, nền tối phẳng), không thanh bên, chữ từ 20px trở lên.
 * Trên cùng: tên quiz + nhãn trạng thái + ô vai trò (màu + biểu tượng) + số người + công cụ (âm thanh). Dưới: hàng
 * điều khiển ở góc phải.
 */
export function HostShell({
  title,
  badge,
  right,
  tools,
  children,
  footer,
  banner,
}: {
  title: React.ReactNode;
  badge?: React.ReactNode;
  right?: React.ReactNode;
  /** Nút luôn thấy ở góc phải đầu trang, ví dụ bật tắt âm thanh (SCRUM-344). */
  tools?: React.ReactNode;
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
        className="host-shell-head"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 16,
          minHeight: 76,
          padding: '0 36px',
          flexWrap: 'wrap',
        }}
      >
        <h1 className="h3">{title}</h1>
        {badge}
        <RoleDot role="teacher" />
        <span style={{ flex: 1 }} />
        <span className="md" style={{ color: 'var(--text-muted)' }}>
          {right}
        </span>
        {tools}
      </header>
      {banner}
      <main
        className="host-shell-main"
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
      </main>
      {footer && (
        <footer
          className="host-shell-foot"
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
