'use client';

import { Link, useLocation } from '@aquora/web-core/router';
import {
  GraduationCap,
  History,
  House,
  KeyRound,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import { Ic } from '@aquora/ui';
import { RoleBadge, RoleDot, type Role } from '@aquora/ui';
import { WaveBand } from '@aquora/ui';
import { P } from '../routes';
import { useIsMobile } from '../lib/useIsMobile';
import { AccountMenu } from './AccountMenu';
import { useSettingsDialog } from '../lib/settingsDialog';
import { Bell_, Brand, JoinPinButton, LogoMark } from './parts';
import { useT } from '@aquora/web-core/i18n';
import { aShell } from '@aquora/web-core/i18n/messages/a-shell';

/** Mục thanh bên Người học. */
export type LearnerNavId = 'home' | 'grades' | 'history' | 'settings';

export type LearnerNav = LearnerNavId;

const navId = (n: LearnerNav): LearnerNavId => n;

/** Mục dẫn sang trang. Cài đặt là hộp thoại: ở menu tài khoản (desktop) và nút cuối thanh dưới (mobile). */
const NAV: {
  id: Exclude<LearnerNavId, 'settings'>;
  icon: LucideIcon;
  to: string;
}[] = [
  { id: 'home', icon: House, to: P.learnerHome },
  { id: 'grades', icon: GraduationCap, to: P.myGrades },
  { id: 'history', icon: History, to: P.history },
];

type Props = {
  title: React.ReactNode;
  /** Phần bên phải thanh tiêu đề (trạng thái lưu, timer, …). */
  right?: React.ReactNode;
  children: React.ReactNode;
  /** Thanh hành động cố định ở đáy (mobile) hoặc cuối cột (desktop). */
  footer?: React.ReactNode;
  banner?: React.ReactNode;
  active?: LearnerNav;
  role?: Extract<Role, 'learner' | 'guest' | 'invite' | 'admin'>;
  /** Có thanh bên (Người học) hay không (Khách live: không thanh bên, cột 640). */
  sidebar?: boolean;
  /** Thanh tab dưới đáy (mobile) cho các trang chính. */
  tabs?: boolean;
  /** Bỏ chuông thông báo (màn làm bài, live). */
  noBell?: boolean;
  /** Mobile: cuộn bên trong khung thay vì cuộn trang (màn làm bài, live). */
  fixedHeight?: boolean;
  /** Sân khấu (`theme-stage`, nền tối): màn live của khách và người học (DESIGN.md §1, §5). */
  stage?: boolean;
  /**
   * Chỉ S-01 trên máy tính (có thanh bên): thanh tiêu đề thành dải sóng rộng hết vùng nội dung (DESIGN.md §2b), chữ
   * căn theo cột 760px như nội dung bên dưới. Điện thoại giữ thanh tiêu đề thường (dải sóng chưa có thiết kế).
   */
  wave?: {
    hello: React.ReactNode;
    name: React.ReactNode;
    sub?: React.ReactNode;
  };
};

/**
 * Learner / Guest: một cột ở < 1024px (header 52, nội dung, hành động ở đáy), có thanh bên 256px
 * và cột nội dung 760px từ 1024px. Khách live dùng `sidebar={false}`: cột 640, thanh tiêu đề có logo.
 */
export function LearnerShell({
  title,
  right,
  children,
  footer,
  banner,
  active = 'home',
  role = 'learner',
  sidebar = true,
  tabs = true,
  noBell,
  fixedHeight,
  stage,
  wave,
}: Props) {
  const mobile = useIsMobile();
  const t = useT(aShell);
  const activeId = navId(active);
  const themeCls = `role-${role === 'invite' ? 'admin' : role}${stage ? ' theme-stage' : ''}`;
  const bell = !noBell && role === 'learner' ? <Bell_ /> : null;
  // Vai trò bằng ô tròn màu + biểu tượng; trang lời mời giữ nhãn chữ "Tổ chức" (ngữ cảnh tổ chức, không phải vai trò).
  const roleMark =
    role === 'invite' ? <RoleBadge role="invite" /> : <RoleDot role={role} />;

  if (mobile) {
    return (
      <div
        className={`aq m page-bg ${themeCls}`}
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
            {bell}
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
        {tabs && sidebar && <MobileTabs active={active} />}
      </div>
    );
  }

  const waveBand = sidebar && wave;
  const width = waveBand ? 760 : sidebar ? undefined : 640;
  const lead = sidebar ? (
    <span
      className="h3"
      style={{
        minWidth: 0,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      }}
    >
      {title}
    </span>
  ) : (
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
      className={`aq page-bg ${themeCls}`}
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        width: '100%',
        minHeight: '100vh',
        position: 'relative',
      }}
    >
      {sidebar && (
        <nav
          aria-label={t('navigation')}
          style={{
            flex: '0 0 256px',
            minWidth: 0,
            maxWidth: 256,
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            padding: 12,
            background: 'var(--sidebar)',
            borderRight: '1.5px solid var(--sidebar-border)',
            position: 'sticky',
            top: 0,
            alignSelf: 'flex-start',
            minHeight: '100vh',
          }}
        >
          <div className="side-head">
            <Brand />
            <JoinPinButton />
          </div>
          <span className="navlabel">{t('learnerNav.group')}</span>
          {NAV.map((n) => (
            <Link
              key={n.id}
              to={n.to}
              className={`navitem ${n.id === activeId ? 'navitem-active' : ''}`}
              aria-current={n.id === activeId ? 'page' : undefined}
            >
              <Ic i={n.icon} size={18} />
              {t(`learnerNav.${n.id}`)}
            </Link>
          ))}
          <div style={{ flex: 1 }} />
          <AccountMenu role={role === 'invite' ? 'admin' : role} />
        </nav>
      )}
      <div
        style={{
          flex: '999 1 560px',
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {waveBand ? (
          <WaveBand
            aria-labelledby="shell-title"
            boats={[{ size: 80, right: 72, bottom: 30, rotate: -6 }]}
            style={{ padding: '30px 40px 118px' }}
          >
            <div
              style={{
                width: 760,
                maxWidth: '100%',
                margin: '0 auto',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 16,
              }}
            >
              <div
                style={{
                  flex: 1,
                  minWidth: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <span className="wave-hello">{wave.hello}</span>
                <h1
                  id="shell-title"
                  className="wave-title"
                  style={{
                    fontSize: 32,
                    lineHeight: '38px',
                    letterSpacing: '-0.02em',
                  }}
                >
                  {wave.name}
                </h1>
                {wave.sub && <span className="wave-lead">{wave.sub}</span>}
              </div>
              <span
                className="wave-on-sea"
                style={{ display: 'flex', alignItems: 'center', gap: 10 }}
              >
                {right}
                {bell}
              </span>
            </div>
          </WaveBand>
        ) : (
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
              {bell}
            </span>
          </header>
        )}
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

function MobileTabs({ active }: { active: LearnerNav }) {
  const loc = useLocation();
  const t = useT(aShell);
  const activeId = navId(active);
  const settingsOpen = useSettingsDialog((s) => s.section !== null);
  const openSettings = useSettingsDialog((s) => s.open);
  return (
    <nav
      className="tabbar"
      aria-label={t('navigation')}
      style={{ position: 'sticky', bottom: 0, zIndex: 20 }}
    >
      {NAV.map((n) => (
        <Link
          key={n.id}
          to={n.to}
          className={n.id === activeId || loc.pathname === n.to ? 'on' : ''}
          aria-current={n.id === activeId ? 'page' : undefined}
        >
          <Ic i={n.icon} size={20} />
          {t(`learnerNav.${n.id}`)}
        </Link>
      ))}
      <button
        type="button"
        className={settingsOpen ? 'on' : ''}
        aria-haspopup="dialog"
        onClick={() => openSettings()}
      >
        <Ic i={Settings} size={20} />
        {t('learnerNav.settings')}
      </button>
      <Link to={P.enter}>
        <Ic i={KeyRound} size={20} />
        {t('learnerNav.enterCode')}
      </Link>
    </nav>
  );
}

/** Khách và người học khi chơi live: cùng khung, không thanh bên, không chuông, Sân khấu. */
export function GuestShell(
  p: Omit<Props, 'sidebar' | 'role' | 'noBell'> & {
    role?: 'guest' | 'learner';
  },
) {
  return (
    <LearnerShell
      {...p}
      sidebar={false}
      role={p.role ?? 'guest'}
      noBell
      tabs={false}
      stage
    />
  );
}
