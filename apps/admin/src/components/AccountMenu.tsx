'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronRight,
  ChevronsUpDown,
  ExternalLink,
  Globe,
  LogOut,
  SunMoon,
  type LucideIcon,
} from 'lucide-react';
import {
  Ic,
  LANGUAGE_OPTIONS,
  RoleAvatar,
  THEME_OPTIONS,
  useLanguageChoice,
  useThemeChoice,
} from '@aquora/ui';
import { common, useT } from '@aquora/web-core/i18n';
import { aShell } from '@aquora/web-core/i18n/messages/a-shell';
import { aUi } from '@aquora/web-core/i18n/messages/a-ui';
import { preferences } from '@aquora/web-core/i18n/messages/preferences';
import { initials, useMe } from '@aquora/web-core/session';
import { admin } from '../messages/admin';
import { WEB } from '../routes';

type Sub = 'language' | 'theme' | null;

/**
 * Menu tài khoản của trang quản trị, kiểu menu tài khoản của ứng dụng Claude: chân thanh bên chỉ còn một hàng
 * (ảnh đại diện, tên); bấm vào mở menu có email, Ngôn ngữ, Giao diện (menu con), Mở Aquora và Đăng xuất.
 *
 * - `variant="side"`: hàng ở chân thanh bên, menu mở lên trên, menu con mở sang phải. `collapsed`: chỉ ảnh đại diện.
 * - `variant="top"`: nút ảnh đại diện ở thanh trên (màn hẹp), menu mở xuống dưới, canh phải, menu con mở sang trái.
 */
export function AccountMenu({
  variant = 'side',
  collapsed = false,
  onSignOut,
}: {
  variant?: 'side' | 'top';
  collapsed?: boolean;
  onSignOut: () => void;
}) {
  const me = useMe();
  const t = useT(aShell);
  const tu = useT(aUi);
  const ta = useT(admin);
  const tc = useT(common);
  const tp = useT(preferences);
  const { locale, choose: chooseLocale } = useLanguageChoice();
  const { preference, choose: chooseTheme } = useThemeChoice();
  const [open, setOpen] = useState(false);
  const [sub, setSub] = useState<Sub>(null);
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const close = (focusTrigger = false) => {
    setOpen(false);
    setSub(null);
    if (focusTrigger) triggerRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      if (sub) setSub(null);
      else close(true);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, sub]);

  // Mở menu thì đưa con trỏ bàn phím vào mục đầu.
  useEffect(() => {
    if (open)
      menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [open]);

  if (!me) return null;

  const roleName = tu('role.platform');
  const accountLabel = t('menu.open', { name: me.name, role: roleName });
  const top = variant === 'top';

  /** Mũi tên lên, xuống chuyển giữa các mục của một menu. */
  const onMenuKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = Array.from(
      e.currentTarget.querySelectorAll<HTMLElement>(
        ':scope > [role^="menuitem"], :scope > a[role="menuitem"]',
      ),
    );
    const i = items.indexOf(document.activeElement as HTMLElement);
    const next =
      e.key === 'ArrowDown'
        ? items[(i + 1) % items.length]
        : items[(i - 1 + items.length) % items.length];
    next?.focus();
  };

  const rowStyle: React.CSSProperties = {
    width: '100%',
    background: 'transparent',
    cursor: 'pointer',
    textDecoration: 'none',
    color: 'inherit',
  };

  const subTrigger = (
    id: Exclude<Sub, null>,
    icon: LucideIcon,
    label: string,
  ) => (
    <button
      type="button"
      role="menuitem"
      aria-haspopup="menu"
      aria-expanded={sub === id}
      className={`navitem ${sub === id ? 'navitem-active' : ''}`}
      style={rowStyle}
      onClick={() => setSub(id)}
      onMouseEnter={top ? undefined : () => setSub(id)}
      onKeyDown={(e) => {
        if ((!top && e.key === 'ArrowRight') || e.key === 'Enter') {
          e.preventDefault();
          setSub(id);
          requestAnimationFrame(() =>
            ref.current
              ?.querySelector<HTMLElement>(
                `[data-sub="${id}"] [role="menuitemradio"]`,
              )
              ?.focus(),
          );
        }
      }}
    >
      <Ic i={icon} size={18} />
      <span style={{ flex: 1, textAlign: 'left' }}>{label}</span>
      <span
        style={{
          display: 'flex',
          transform: top && sub === id ? 'rotate(90deg)' : undefined,
        }}
      >
        <Ic i={ChevronRight} size={16} />
      </span>
    </button>
  );

  const radio = (
    key: string,
    label: string,
    checked: boolean,
    onPick: () => void,
    icon?: LucideIcon,
    lang?: string,
  ) => (
    <button
      key={key}
      type="button"
      role="menuitemradio"
      aria-checked={checked}
      lang={lang}
      className="navitem"
      style={rowStyle}
      onClick={() => {
        onPick();
        close(true);
      }}
    >
      {icon ? <Ic i={icon} size={18} /> : <span style={{ width: 18 }} />}
      <span style={{ flex: 1, textAlign: 'left' }}>{label}</span>
      {checked && <Ic i={Check} size={16} />}
    </button>
  );

  // Bảng nổi riêng (không dùng .card: ở giao diện Tối .card trùng màu thanh bên nên menu không tách khỏi nền).
  const panel: React.CSSProperties = {
    position: 'absolute',
    padding: 6,
    zIndex: 40,
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
    width: 248,
    background: 'var(--surface-raised)',
    color: 'var(--ink)',
    border: '1px solid var(--border)',
    borderRadius: 'var(--radius-xl)',
    boxShadow: '0 12px 32px rgb(0 0 0 / 0.22)',
  };

  const subPanel = (id: Exclude<Sub, null>, children: React.ReactNode) =>
    sub === id && (
      <div
        data-sub={id}
        role="menu"
        aria-label={
          id === 'language' ? tp('language.label') : tp('theme.label')
        }
        onKeyDown={(e) => {
          if (!top && e.key === 'ArrowLeft') {
            e.preventDefault();
            setSub(null);
            menuRef.current
              ?.querySelector<HTMLElement>(`[aria-expanded="true"]`)
              ?.focus();
            return;
          }
          onMenuKey(e);
        }}
        style={
          top
            ? // Thanh trên (màn hẹp): menu con mở ngay dưới dòng của nó, không bay sang trái ra ngoài màn hình.
              {
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
                paddingLeft: 12,
              }
            : {
                ...panel,
                width: 200,
                left: 'calc(100% + 6px)',
                bottom: 0,
              }
        }
      >
        {children}
      </div>
    );

  const languagePanel = subPanel(
    'language',
    LANGUAGE_OPTIONS.map((o) =>
      radio(
        o.id,
        tc(o.label),
        locale === o.id,
        () => void chooseLocale(o.id),
        undefined,
        o.id,
      ),
    ),
  );
  const themePanel = subPanel(
    'theme',
    THEME_OPTIONS.map((o) =>
      radio(
        o.id,
        tp(o.label),
        preference === o.id,
        () => void chooseTheme(o.id),
        o.icon,
      ),
    ),
  );

  const menu = open && (
    <div
      ref={menuRef}
      role="menu"
      aria-label={accountLabel}
      onKeyDown={onMenuKey}
      style={{
        ...panel,
        ...(top
          ? { top: 'calc(100% + 6px)', right: 0 }
          : collapsed
            ? { bottom: 0, left: 'calc(100% + 10px)' }
            : { bottom: 'calc(100% + 6px)', left: 0, right: 0, width: 'auto' }),
      }}
    >
      <div
        className="sm muted"
        style={{
          padding: '6px 10px 8px',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
        title={me.email}
      >
        {me.email}
      </div>
      {subTrigger('language', Globe, tp('language.label'))}
      {top && languagePanel}
      {subTrigger('theme', SunMoon, tp('theme.label'))}
      {top && themePanel}
      <a
        href={WEB.home}
        role="menuitem"
        className="navitem"
        title={ta('openWebHint')}
        style={rowStyle}
        onMouseEnter={() => setSub(null)}
        onClick={() => close()}
      >
        <Ic i={ExternalLink} size={18} />
        <span style={{ flex: 1, textAlign: 'left' }}>{ta('openWeb')}</span>
      </a>
      <div
        role="separator"
        style={{ height: 1, background: 'var(--border)', margin: '4px 6px' }}
      />
      <button
        type="button"
        role="menuitem"
        className="navitem"
        style={rowStyle}
        onMouseEnter={() => setSub(null)}
        onClick={() => {
          close();
          onSignOut();
        }}
      >
        <Ic i={LogOut} size={18} />
        <span style={{ flex: 1, textAlign: 'left' }}>{t('menu.signOut')}</span>
      </button>
      {!top && languagePanel}
      {!top && themePanel}
    </div>
  );

  const avatar = <RoleAvatar role="platform" initials={initials(me.name)} />;

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      {menu}
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={accountLabel}
        title={collapsed || top ? `${me.name} · ${me.email}` : undefined}
        onClick={() => (open ? close() : setOpen(true))}
        className={top ? undefined : 'navitem'}
        style={
          top
            ? {
                display: 'flex',
                alignItems: 'center',
                height: 44,
                padding: '0 4px',
                background: 'transparent',
                border: 0,
                cursor: 'pointer',
                color: 'inherit',
              }
            : {
                ...rowStyle,
                height: 52,
                gap: 10,
                padding: collapsed ? '0 6px' : '0 8px',
                justifyContent: collapsed ? 'center' : undefined,
                background: open ? 'var(--muted)' : 'transparent',
              }
        }
      >
        {avatar}
        {!top && !collapsed && (
          <>
            <span
              className="sm"
              style={{
                flex: 1,
                minWidth: 0,
                textAlign: 'left',
                fontWeight: 600,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {me.name}
            </span>
            <span style={{ color: 'var(--muted-foreground)', display: 'flex' }}>
              <Ic i={ChevronsUpDown} size={16} />
            </span>
          </>
        )}
      </button>
    </div>
  );
}
