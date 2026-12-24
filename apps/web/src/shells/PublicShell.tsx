'use client';

import { PublicHeader } from './PublicHeader';
import { PublicFooter } from './PublicFooter';

/** Trang chung (đăng nhập, lỗi, email, Cộng đồng): đầu trang có tab, footer kẻ nét đứt, một cột ở giữa. */
export function PublicShell({
  children,
  width = 440,
  top = false,
  className = '',
}: {
  children: React.ReactNode;
  width?: number;
  /** Canh nội dung lên trên thay vì giữa trang (trang dài hoặc đổi tab làm chiều cao thay đổi). */
  top?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`aq page-bg ${className}`}
      style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}
    >
      <PublicHeader />
      <main
        className="public-main"
        style={{
          flex: 1,
          display: 'flex',
          alignItems: top ? 'flex-start' : 'center',
          justifyContent: 'center',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: width,
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}
        >
          {children}
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
