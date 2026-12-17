'use client';

import { useState } from 'react';
import {
  ChevronsUpDown,
  ExternalLink,
  Globe,
  LogOut,
  SunMoon,
} from 'lucide-react';
import {
  Ic,
  LANGUAGE_OPTIONS,
  Menu,
  MenuButton,
  MenuItem,
  MenuSeparator,
  RoleAvatar,
  SubMenu,
  THEME_OPTIONS,
  useLanguageChoice,
  useThemeChoice,
} from '@classail/ui';
import { common, useT } from '@classail/web-core/i18n';
import { aShell } from '@classail/web-core/i18n/messages/a-shell';
import { aUi } from '@classail/web-core/i18n/messages/a-ui';
import { preferences } from '@classail/web-core/i18n/messages/preferences';
import { initials, useMe } from '@classail/web-core/session';
import { admin } from '../messages/admin';
import { WEB } from '../routes';

/**
 * Menu tài khoản của trang quản trị, kiểu menu tài khoản của ứng dụng Claude: chân thanh bên chỉ còn một hàng
 * (ảnh đại diện, tên); bấm vào mở menu có email, Ngôn ngữ, Giao diện (menu con), Mở Classail và Đăng xuất.
 *
 * - `variant="side"`: hàng ở chân thanh bên, menu mở lên trên, menu con mở sang phải. `collapsed`: chỉ ảnh đại diện.
 * - `variant="top"`: nút ảnh đại diện ở thanh trên (màn hẹp), menu mở xuống dưới, canh phải, menu con mở ngay dưới
 *   dòng của nó.
 *
 * Hành vi bàn phím (mũi tên, Home, End, Esc trả con trỏ về nút mở, mũi tên phải mở menu con) do `Menu` của @classail/ui
 * (React Aria, ADR-0011) lo.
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

  if (!me) return null;

  const roleName = tu('role.platform');
  const accountLabel = t('menu.open', { name: me.name, role: roleName });
  const top = variant === 'top';
  // Thanh trên (màn hẹp): menu con mở ngay dưới dòng của nó, không bay sang trái ra ngoài màn hình.
  const subPlacement = top ? 'bottom end' : 'end top';
  // Mục menu chữ màu mực như bảng nổi (navitem mặc định chữ nhạt).
  const row: React.CSSProperties = { color: 'inherit' };

  const header = (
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
  );

  return (
    <Menu
      onOpenChange={setOpen}
      placement={top ? 'bottom end' : collapsed ? 'end bottom' : 'top start'}
      offset={collapsed && !top ? 10 : 6}
      width={top || collapsed ? 248 : 'trigger'}
      header={header}
      trigger={
        <MenuButton
          aria-label={accountLabel}
          title={collapsed || top ? `${me.name} · ${me.email}` : undefined}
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
                  width: '100%',
                  cursor: 'pointer',
                  textDecoration: 'none',
                  color: 'inherit',
                  height: 52,
                  gap: 10,
                  padding: collapsed ? '0 6px' : '0 8px',
                  justifyContent: collapsed ? 'center' : undefined,
                  border: 0,
                  background: open ? 'var(--muted)' : 'transparent',
                }
          }
        >
          <RoleAvatar role="platform" initials={initials(me.name)} />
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
              <span
                style={{ color: 'var(--muted-foreground)', display: 'flex' }}
              >
                <Ic i={ChevronsUpDown} size={16} />
              </span>
            </>
          )}
        </MenuButton>
      }
    >
      <SubMenu
        icon={Globe}
        label={tp('language.label')}
        placement={subPlacement}
        options={LANGUAGE_OPTIONS.map((o) => ({
          id: o.id,
          label: tc(o.label),
          lang: o.id,
        }))}
        value={locale}
        onChange={(v) => void chooseLocale(v)}
      />
      <SubMenu
        icon={SunMoon}
        label={tp('theme.label')}
        placement={subPlacement}
        options={THEME_OPTIONS.map((o) => ({
          id: o.id,
          label: tp(o.label),
          icon: o.icon,
        }))}
        value={preference}
        onChange={(v) => void chooseTheme(v)}
      />
      <MenuItem
        icon={ExternalLink}
        href={WEB.home}
        title={ta('openWebHint')}
        style={row}
      >
        {ta('openWeb')}
      </MenuItem>
      <MenuSeparator />
      <MenuItem icon={LogOut} onAction={onSignOut} style={row}>
        {t('menu.signOut')}
      </MenuItem>
    </Menu>
  );
}
