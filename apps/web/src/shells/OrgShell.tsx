'use client';

import { useCallback, useEffect, useState } from 'react';
import { Link } from '@classail/web-core/router';
import { ChevronsLeft, ChevronsRight, Trophy, Users } from 'lucide-react';
import { Ic, RoleDot } from '@classail/ui';
import { useT } from '@classail/web-core/i18n';
import { aShell } from '@classail/web-core/i18n/messages/a-shell';
import { P } from '../routes';
import { FEATURES } from '../lib/features';
import { useIsMobile } from '../lib/useIsMobile';
import { AccountMenu } from './AccountMenu';
import { NotificationBell } from './NotificationBell';
import { Brand, JoinPinButton, LogoMark } from './parts';

type OrgNavId = 'members' | 'tournaments';

const ITEMS: { id: OrgNavId; icon: typeof Users; to: string }[] = [
  { id: 'members', icon: Users, to: P.orgMembers },
  // Quản trị tổ chức tạo giải cấp tổ chức (BR-31, RB-111); ẩn sau cờ (lib/features.ts).
  ...(FEATURES.tournaments
    ? [{ id: 'tournaments' as const, icon: Trophy, to: P.tournaments() }]
    : []),
];

const COLLAPSE_KEY = 'aq.teacherSide.collapsed';

/** Trạng thái thu gọn thanh bên, nhớ trên máy. Đọc sau khi gắn để HTML máy chủ và máy khách khớp nhau. */
function useSideCollapsed(): [boolean, () => void] {
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(COLLAPSE_KEY) === '1');
    } catch {
      /* chế độ riêng tư chặn localStorage: mặc định mở */
    }
  }, []);
  const toggle = useCallback(() => {
    setCollapsed((v) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, v ? '0' : '1');
      } catch {
        /* bỏ qua */
      }
      return !v;
    });
  }, []);
  return [collapsed, toggle];
}

/**
 * Khung Quản trị tổ chức (từ 1024px): thanh bên 256px chỉ có quản lý thành viên, thu gọn được thành dải icon 76px và nhớ
 * lựa chọn trên máy. Là khung duy nhất của web còn thanh bên: mọi trang của tài khoản thường dùng PageShell có đầu trang
 * năm tab (RB-149).
 */
export function OrgShell({
  title,
  sub,
  actions,
  active,
  children,
  banner,
}: {
  title: React.ReactNode;
  sub?: React.ReactNode;
  actions?: React.ReactNode;
  active: OrgNavId;
  children: React.ReactNode;
  banner?: React.ReactNode;
}) {
  const t = useT(aShell);
  // Dưới 1024px thanh bên 256px chiếm chỗ và đè lên nội dung khi xuống dòng: đổi sang thanh trên gọn.
  const narrow = useIsMobile();
  const [collapsed, toggleCollapsed] = useSideCollapsed();
  const headerActions = (
    <>
      <NotificationBell />
      {actions}
    </>
  );
  const header = (
    <header
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: 16,
        alignItems: 'flex-start',
        justifyContent: 'space-between',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <h1 className="h1">{title}</h1>
        {sub && <p className="sm muted">{sub}</p>}
      </div>
      <div
        className="shell-actions"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 10,
          alignItems: 'center',
        }}
      >
        {headerActions}
      </div>
    </header>
  );
  const content = (
    <div
      style={{
        padding: narrow ? '20px 16px 28px' : 28,
        display: 'flex',
        flexDirection: 'column',
        gap: 22,
        width: '100%',
        minWidth: 0,
      }}
    >
      {header}
      {children}
    </div>
  );
  if (narrow) {
    const compactItem: React.CSSProperties = {
      flex: 'none',
      height: 38,
      padding: '0 12px',
      whiteSpace: 'nowrap',
    };
    return (
      <div
        className="aq page-bg role-admin"
        style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}
      >
        <header
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 20,
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            padding: '8px 16px 6px',
            background: 'var(--sidebar)',
            boxShadow: '0 1px 0 var(--border)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Link
              to={P.enter}
              aria-label={t('backToEnter')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                color: 'var(--ink)',
                textDecoration: 'none',
              }}
            >
              <LogoMark size={32} wordmark />
            </Link>
            <RoleDot role="admin" />
            <span style={{ flex: 1 }} />
            <AccountMenu compact admin />
          </div>
          <nav
            aria-label={t('navigation')}
            className="scroll-x-thin"
            style={{
              display: 'flex',
              gap: 4,
              overflowX: 'auto',
              paddingBottom: 4,
            }}
          >
            {ITEMS.map((it) => (
              <Link
                key={it.id}
                to={it.to}
                className={`navitem ${it.id === active ? 'navitem-active' : ''}`}
                aria-current={it.id === active ? 'page' : undefined}
                style={compactItem}
              >
                <Ic i={it.icon} size={18} />
                {t(`teacherNav.${it.id}`)}
              </Link>
            ))}
          </nav>
        </header>
        <main
          style={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {banner}
          {content}
        </main>
      </div>
    );
  }

  return (
    <div
      className="aq page-bg role-admin"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        width: '100%',
        minHeight: '100vh',
        position: 'relative',
      }}
    >
      <nav
        aria-label={t('navigation')}
        className={`teacher-side ${collapsed ? 'is-collapsed' : ''}`}
        style={{
          flex: collapsed ? '0 0 76px' : '0 0 256px',
          // Không để tên tổ chức dài đẩy thanh bên rộng ra.
          minWidth: 0,
          maxWidth: collapsed ? 76 : 256,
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
          {collapsed ? (
            <Link
              to={P.enter}
              aria-label={t('backToEnter')}
              className="side-logo"
            >
              <LogoMark />
            </Link>
          ) : (
            <Brand />
          )}
          <JoinPinButton />
          <button
            type="button"
            className="btn btn-ghost btn-icon btn-sm side-toggle"
            onClick={toggleCollapsed}
            aria-label={collapsed ? t('expandSide') : t('collapseSide')}
            aria-expanded={!collapsed}
            title={collapsed ? t('expandSide') : t('collapseSide')}
          >
            <Ic i={collapsed ? ChevronsRight : ChevronsLeft} size={18} />
          </button>
        </div>
        <span className="navlabel">
          <span className="navtext">{t('teacherNav.groupOrg')}</span>
        </span>
        {ITEMS.map((it) => (
          <Link
            key={it.id}
            to={it.to}
            className={`navitem ${it.id === active ? 'navitem-active' : ''}`}
            aria-current={it.id === active ? 'page' : undefined}
            title={collapsed ? t(`teacherNav.${it.id}`) : undefined}
          >
            <Ic i={it.icon} size={18} />
            <span className="navtext">{t(`teacherNav.${it.id}`)}</span>
          </Link>
        ))}
        <div style={{ flex: 1 }} />
        <AccountMenu rail={collapsed} admin />
      </nav>
      <main
        style={{
          flex: '999 1 560px',
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {banner}
        {content}
      </main>
    </div>
  );
}
