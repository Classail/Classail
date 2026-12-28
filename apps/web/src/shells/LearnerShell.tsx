'use client';

import type { LiveTheme } from '@classail/contracts';
import { RoleBadge, RoleDot, type Role } from '@classail/ui';
import { LiveBackdrop, liveStageProps } from '../lib/liveTheme';
import { useIsMobile } from '../lib/useIsMobile';
import { LogoMark } from './parts';

type Props = {
  title: React.ReactNode;
  /** Phần bên phải thanh tiêu đề (trạng thái lưu, timer, …). */
  right?: React.ReactNode;
  children: React.ReactNode;
  /** Thanh hành động cố định ở đáy (mobile) hoặc cuối cột (desktop). */
  footer?: React.ReactNode;
  banner?: React.ReactNode;
  role?: Extract<Role, 'learner' | 'guest' | 'invite'>;
  /** Mobile: cuộn bên trong khung thay vì cuộn trang (màn làm bài, live). */
  fixedHeight?: boolean;
  /** Sân khấu (`theme-stage`, nền tối): màn live của khách và người học (DESIGN.md §1, §5). */
  stage?: boolean;
  /** Chủ đề Phòng Live (BRD mục 7.11), chỉ đi cùng `stage`: bộ màu và lớp icon nền. */
  liveTheme?: LiveTheme;
};

/**
 * Khung tập trung, một cột, không điều hướng: làm bài (cột 760px từ 1024px), lời mời vào tổ chức và Phòng Live của
 * khách (GuestShell, cột 640px). Các trang khác của tài khoản thường dùng PageShell có đầu trang năm tab (RB-149).
 */
export function LearnerShell({
  title,
  right,
  children,
  footer,
  banner,
  role = 'learner',
  fixedHeight,
  stage,
  liveTheme,
}: Props) {
  const live = liveStageProps(liveTheme);
  const backdrop = liveTheme && <LiveBackdrop theme={liveTheme} />;
  const mobile = useIsMobile();
  const themeCls = `role-${role === 'invite' ? 'admin' : role}${stage ? ' theme-stage' : ''}`;
  // Vai trò của khách và người chơi Phòng Live bằng ô tròn màu + biểu tượng; lời mời giữ nhãn chữ "Tổ chức" (ngữ cảnh tổ
  // chức, không phải vai trò). Người làm bài không mang vai trò (RB-149). Điện thoại không có ô vai trò, Phòng Live chỉ
  // có logo, tên quiz, nhãn trạng thái (chốt 14/12).
  const roleMark =
    role === 'invite' ? (
      <RoleBadge role="invite" />
    ) : !stage ? null : mobile ? (
      <LogoMark size={28} />
    ) : (
      <RoleDot role={role} />
    );

  if (mobile) {
    return (
      <div
        {...live}
        className={`aq m page-bg ${themeCls}${live.className}`}
        style={{
          width: '100%',
          minHeight: fixedHeight ? undefined : '100dvh',
          height: fixedHeight ? '100dvh' : undefined,
          display: 'flex',
          flexDirection: 'column',
          position: 'relative',
          overflow: fixedHeight ? 'hidden' : undefined,
        }}
      >
        {backdrop}
        <header
          style={{
            height: 60,
            flex: 'none',
            padding: '0 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            background: 'var(--bg)',
            position: 'sticky',
            top: 0,
            zIndex: 20,
          }}
        >
          <span
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              minWidth: 0,
            }}
          >
            {roleMark}
            <span
              className="sm md"
              style={{
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {title}
            </span>
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {right}
          </span>
        </header>
        {banner}
        <main
          style={{
            flex: 1,
            minHeight: 0,
            overflow: fixedHeight ? 'auto' : undefined,
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}
        >
          {children}
        </main>
        {footer && (
          <footer
            style={{
              margin: '0 8px 8px',
              padding: '14px 16px 18px',
              background: 'var(--surface)',
              borderRadius: 28,
              boxShadow: 'var(--shadow-card)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              position: 'sticky',
              bottom: 0,
              zIndex: 20,
            }}
          >
            {footer}
          </footer>
        )}
      </div>
    );
  }

  const width = role === 'learner' && !stage ? 760 : 640;
  const lead = (
    <span
      style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}
    >
      <LogoMark wordmark />
      {roleMark}
      <span
        className="md"
        style={{
          minWidth: 0,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          color: 'var(--muted-foreground)',
        }}
      >
        {title}
      </span>
    </span>
  );
  return (
    <div
      {...live}
      className={`aq page-bg ${themeCls}${live.className}`}
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        width: '100%',
        minHeight: '100vh',
        position: 'relative',
      }}
    >
      {backdrop}
      <div
        style={{
          flex: '999 1 560px',
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            minHeight: 64,
            padding: '0 28px',
            background: 'var(--bg)',
          }}
        >
          {lead}
          <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {right}
          </span>
        </header>
        {banner}
        {/* Vùng nội dung chính (landmark main) để trình đọc màn hình nhảy tới. */}
        <main
          style={{
            flex: 1,
            padding: '28px 24px',
            display: 'flex',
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
            {footer && (
              <div
                className="dfoot"
                style={{
                  marginTop: 'auto',
                  paddingTop: 8,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                {footer}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

/** Khách và người học khi chơi live: cùng khung, không thanh bên, không chuông, Sân khấu. */
export function GuestShell(
  p: Omit<Props, 'role' | 'stage'> & { role?: 'guest' | 'learner' },
) {
  return <LearnerShell {...p} role={p.role ?? 'guest'} stage />;
}
