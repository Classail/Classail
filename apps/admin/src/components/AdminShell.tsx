'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  ChevronsLeft,
  ChevronsRight,
  Crown,
  ExternalLink,
  LogOut,
  ScrollText,
  type LucideIcon,
} from 'lucide-react';
import {
  BoatMark,
  Ic,
  LanguageSwitch,
  RoleAvatar,
  RoleDot,
  ThemeSwitch,
  Wordmark,
  type Role,
} from '@aquora/ui';
import { useT } from '@aquora/web-core/i18n';
import { aShell } from '@aquora/web-core/i18n/messages/a-shell';
import { Link, useNavigate } from '@aquora/web-core/router';
import { initials, useMe, useSession } from '@aquora/web-core/session';
import { isPlatformAdmin } from '../lib/access';
import { admin } from '../messages/admin';
import { P, WEB } from '../routes';

/** Mục thanh bên của trang quản trị. */
export type AdminNav = 'platform' | 'platformAudit';

const COLLAPSE_KEY = 'aq-admin-side-collapsed';

/** Thanh bên thu gọn thành dải icon, nhớ trên máy (khoá riêng với thanh bên của web). */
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

/** Dưới 1024px thanh bên chiếm chỗ: đổi sang thanh trên gọn như khung Giảng viên của web. */
function useNarrow(breakpoint = 1024) {
  const q = `(max-width: ${breakpoint - 1}px)`;
  const [narrow, setNarrow] = useState(() =>
    typeof window === 'undefined' ? false : window.matchMedia(q).matches,
  );
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setNarrow(mq.matches);
    mq.addEventListener('change', on);
    on();
    return () => mq.removeEventListener('change', on);
  }, [q]);
  return narrow;
}

/**
 * Khung trang quản trị (ADR-0009): thanh bên 256px với nhóm Tổ chức (Quản trị tổ chức) và nhóm Nền tảng (quản trị
 * nền tảng), thu gọn được; dưới 1024px thành thanh trên. Chân thanh bên có tài khoản, ngôn ngữ, chủ đề, lối sang
 * web và đăng xuất. Màu theo vai trò: tím cho tổ chức, vương miện cho trang nền tảng.
 */
export function AdminShell({
  title,
  sub,
  actions,
  active,
  banner,
  children,
}: {
  title: React.ReactNode;
  sub?: React.ReactNode;
  actions?: React.ReactNode;
  active?: AdminNav;
  banner?: React.ReactNode;
  children: React.ReactNode;
}) {
  const me = useMe();
  const signOut = useSession((s) => s.signOut);
  const nav = useNavigate();
  const t = useT(aShell);
  const ta = useT(admin);
  const narrow = useNarrow();
  const [collapsed, toggleCollapsed] = useSideCollapsed();
  // Trang chỉ có quản trị nền tảng: ảnh đại diện, ô tròn mang vương miện.
  const userRole: Role = 'platform';
  const groups: {
    label: string;
    items: { id: AdminNav; icon: LucideIcon; to: string }[];
  }[] = [
    ...(isPlatformAdmin(me)
      ? [
          {
            label: ta('groupPlatform'),
            items: [
              { id: 'platform' as const, icon: Crown, to: P.platform },
              {
                id: 'platformAudit' as const,
                icon: ScrollText,
                to: P.platformAudit,
              },
            ],
          },
        ]
      : []),
  ];
  const doSignOut = async () => {
    // Chỉ đăng xuất ở trang quản trị, phiên web (khác địa chỉ) giữ nguyên (ADR-0009 mục 3).
    await signOut('local');
    nav(P.login(), { replace: true });
  };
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
      {actions && (
        <div
          className="shell-actions"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 10,
            alignItems: 'center',
          }}
        >
          {actions}
        </div>
      )}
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
        maxWidth: 1180,
        minWidth: 0,
      }}
    >
      {header}
      {children}
    </div>
  );
  const logo = (
    <Link
      to={P.home}
      aria-label={ta('product')}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        color: 'var(--ink)',
        textDecoration: 'none',
      }}
    >
      <BoatMark size={32} />
      {!collapsed && (
        <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Wordmark size={20} />
          <span className="cap muted">{ta('product')}</span>
        </span>
      )}
    </Link>
  );
  const itemLink = (
    it: { id: AdminNav; icon: LucideIcon; to: string },
    style?: React.CSSProperties,
  ) => (
    <Link
      key={it.id}
      to={it.to}
      className={`navitem ${it.id === active ? 'navitem-active' : ''}`}
      aria-current={it.id === active ? 'page' : undefined}
      title={collapsed && !narrow ? t(`teacherNav.${it.id}`) : undefined}
      style={style}
    >
      <Ic i={it.icon} size={18} />
      <span className="navtext">{t(`teacherNav.${it.id}`)}</span>
    </Link>
  );
  const toWeb = (
    <a
      href={WEB.home}
      className="navitem"
      title={ta('openWebHint')}
      style={{ textDecoration: 'none' }}
    >
      <Ic i={ExternalLink} size={18} />
      <span className="navtext">{ta('openWeb')}</span>
    </a>
  );
  const signOutButton = (
    <button
      type="button"
      className="navitem"
      onClick={() => void doSignOut()}
      style={{ width: '100%', background: 'transparent', cursor: 'pointer' }}
    >
      <Ic i={LogOut} size={18} />
      <span className="navtext">{t('menu.signOut')}</span>
    </button>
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
            {logo}
            <RoleDot role={userRole} />
            <span style={{ flex: 1 }} />
            <LanguageSwitch compact />
            <ThemeSwitch compact />
            <button
              type="button"
              className="btn btn-ghost btn-icon btn-sm"
              onClick={() => void doSignOut()}
              aria-label={t('menu.signOut')}
              title={t('menu.signOut')}
            >
              <Ic i={LogOut} size={18} />
            </button>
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
            {groups
              .flatMap((g) => g.items)
              .map((it) => itemLink(it, compactItem))}
            <a
              href={WEB.home}
              className="navitem"
              style={{ ...compactItem, textDecoration: 'none' }}
            >
              <Ic i={ExternalLink} size={18} />
              {ta('openWeb')}
            </a>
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
        <div className="side-head" style={{ height: 52, marginBottom: 8 }}>
          {logo}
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
        {groups.map((g) => (
          <div
            key={g.label}
            style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
          >
            <span className="navlabel">
              <span className="navtext">{g.label}</span>
            </span>
            {g.items.map((it) => itemLink(it))}
          </div>
        ))}
        <div style={{ flex: 1 }} />
        {toWeb}
        {me && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '8px 6px',
              minWidth: 0,
            }}
            title={collapsed ? `${me.name} · ${me.email}` : undefined}
          >
            <RoleAvatar role={userRole} initials={initials(me.name)} />
            {!collapsed && (
              <span
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  minWidth: 0,
                }}
              >
                <span
                  className="sm"
                  style={{
                    fontWeight: 600,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {me.name}
                </span>
                <span
                  className="cap muted"
                  style={{
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {me.email}
                </span>
              </span>
            )}
          </div>
        )}
        {!collapsed && (
          <div style={{ display: 'flex', gap: 6, padding: '0 2px' }}>
            <LanguageSwitch compact />
            <ThemeSwitch compact />
          </div>
        )}
        {signOutButton}
      </nav>
      <main
        style={{
          flex: '1 1 560px',
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
        }}
      >
        {banner && <div style={{ width: '100%' }}>{banner}</div>}
        {content}
      </main>
    </div>
  );
}
