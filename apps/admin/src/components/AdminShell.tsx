'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  Building2,
  ChevronsLeft,
  ChevronsRight,
  Crown,
  Gauge,
  Megaphone,
  Package,
  Plug,
  ScrollText,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { BoatMark, Ic, RoleDot, Wordmark, type Role } from '@classail/ui';
import { useT } from '@classail/web-core/i18n';
import { aShell } from '@classail/web-core/i18n/messages/a-shell';
import { Link, useNavigate } from '@classail/web-core/router';
import { useMe, useSession } from '@classail/web-core/session';
import { isPlatformAdmin } from '../lib/access';
import { admin } from '../messages/admin';
import { system } from '../messages/system';
import { P } from '../routes';
import { AccountMenu } from './AccountMenu';

/** Mục thanh bên của trang quản trị. */
export type AdminNav =
  | 'platform'
  | 'platformAudit'
  | 'systemOverview'
  | 'systemOrgs'
  | 'systemPlans'
  | 'systemAccounts'
  | 'systemAi'
  | 'systemNotices'
  | 'systemLti';

type SystemNav = Extract<AdminNav, `system${string}`>;

const isSystemNav = (id: AdminNav): id is SystemNav => id.startsWith('system');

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
 * Khung trang quản trị (ADR-0009): thanh bên 256px với nhóm Nền tảng, thu gọn được; dưới 1024px thành thanh trên.
 * Chân thanh bên chỉ có một hàng tài khoản; ngôn ngữ, giao diện, lối sang web và đăng xuất nằm trong menu tài khoản
 * (AccountMenu), như ứng dụng Claude. Màu theo vai trò: vương miện cho quản trị nền tảng.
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
  const ts = useT(system);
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
            label: ts('group'),
            items: [
              {
                id: 'systemOverview' as const,
                icon: Gauge,
                to: P.system,
              },
              { id: 'systemOrgs' as const, icon: Building2, to: P.systemOrgs },
              { id: 'systemPlans' as const, icon: Package, to: P.systemPlans },
              {
                id: 'systemAccounts' as const,
                icon: UserRound,
                to: P.systemAccounts,
              },
              { id: 'systemAi' as const, icon: Bot, to: P.systemAi },
              {
                id: 'systemNotices' as const,
                icon: Megaphone,
                to: P.systemNotices,
              },
              { id: 'systemLti' as const, icon: Plug, to: P.systemLti },
            ],
          },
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
          {/* Chữ bằng ô / 1,5 như lockup (ô 32, chữ 21); dòng phụ nằm dưới chữ. */}
          <Wordmark size={21} />
          <span className="cap muted">{ta('product')}</span>
        </span>
      )}
    </Link>
  );
  const itemLink = (
    it: { id: AdminNav; icon: LucideIcon; to: string },
    style?: React.CSSProperties,
  ) => {
    const label = isSystemNav(it.id)
      ? ts(`nav.${it.id}`)
      : t(`teacherNav.${it.id}`);
    return (
      <Link
        key={it.id}
        to={it.to}
        className={`navitem ${it.id === active ? 'navitem-active' : ''}`}
        aria-current={it.id === active ? 'page' : undefined}
        title={collapsed && !narrow ? label : undefined}
        style={style}
      >
        <Ic i={it.icon} size={18} />
        <span className="navtext">{label}</span>
      </Link>
    );
  };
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
            <AccountMenu variant="top" onSignOut={() => void doSignOut()} />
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
        <AccountMenu collapsed={collapsed} onSignOut={() => void doSignOut()} />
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
