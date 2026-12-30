'use client';

import type { LiveTheme } from '@classail/contracts';
import { LiveBackdrop, liveStageProps } from '../lib/liveTheme';

/**
 * Host khi chiếu (T-05 → T-07): Sân khấu (`theme-stage`, nền tối phẳng), không thanh bên, chữ từ 20px trở lên.
 * Trên cùng: tên quiz + số người + công cụ (âm thanh). Dưới: hàng điều khiển ở góc phải. `fit` (màn câu hỏi T-06): khung cao đúng một màn, không cuộn, lề 24px, đầu trang 68, chân 84.
 */
export function HostShell({
  title,
  lead,
  right,
  tools,
  children,
  footer,
  banner,
  fit = false,
  clipTitle = false,
  liveTheme,
}: {
  title: React.ReactNode;
  /**
   * Phần đứng cùng hàng với tên quiz khi đầu trang xếp hai hàng (chủ phiên cầm điện thoại, màn đang chạy: đồng hồ và
   * nút loa). Có `lead` thì `right` và `tools` xuống hàng dưới; thứ tự trong DOM trùng thứ tự nhìn thấy.
   */
  lead?: React.ReactNode;
  right?: React.ReactNode;
  /** Nút luôn thấy ở góc phải đầu trang, ví dụ bật tắt âm thanh (SCRUM-344). */
  tools?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  banner?: React.ReactNode;
  fit?: boolean;
  /**
   * Màn câu hỏi: tên quiz giữ một dòng, dài thì cắt "…" (tên đầy đủ ở `title`), để đầu trang không cao thêm và
   * lấy mất chỗ của câu hỏi.
   */
  clipTitle?: boolean;
  /** Chủ đề của phòng (BRD mục 7.11): bộ màu và lớp icon nền. Chưa biết (đang tải, không vào được) thì Sân khấu trơn. */
  liveTheme?: LiveTheme;
}) {
  const live = liveStageProps(liveTheme);
  return (
    <div
      {...live}
      className={`aq m role-teacher theme-stage page-bg${clipTitle ? ' host-shell-clip' : ''}${lead ? ' host-shell-stack' : ''}${live.className}`}
      style={{
        minHeight: fit ? undefined : '100vh',
        height: fit ? '100dvh' : undefined,
        overflow: fit ? 'hidden' : undefined,
        display: 'flex',
        flexDirection: 'column',
        color: 'var(--ink)',
        position: 'relative',
      }}
    >
      {liveTheme && <LiveBackdrop theme={liveTheme} />}
      <header
        className="host-shell-head"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: fit ? 12 : 16,
          minHeight: fit ? 68 : 76,
          padding: fit ? '0 24px' : '0 36px',
          flexWrap: 'wrap',
          flex: 'none',
        }}
      >
        <h1
          className="h3"
          title={clipTitle && typeof title === 'string' ? title : undefined}
        >
          {title}
        </h1>
        {lead}
        <span className="host-shell-gap" style={{ flex: 1 }} />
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
          padding: fit ? '16px 24px 0' : '24px 36px',
          display: 'flex',
          gap: fit ? 20 : 48,
          flexWrap: fit ? 'nowrap' : 'wrap',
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
            minHeight: fit ? 84 : 92,
            padding: fit ? '0 24px' : '0 36px',
            flexWrap: 'wrap',
            flex: 'none',
          }}
        >
          {footer}
        </footer>
      )}
    </div>
  );
}
