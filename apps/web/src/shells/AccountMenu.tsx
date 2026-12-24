'use client';

import { useNavigate } from '@classail/web-core/router';
import {
  Building2,
  ChevronDown,
  LifeBuoy,
  LogOut,
  Play,
  Settings,
} from 'lucide-react';
import {
  Ic,
  Menu,
  MenuButton,
  MenuItem,
  RoleAvatar,
  type Role,
} from '@classail/ui';
import {
  activeOrg,
  canRegisterOrg,
  canTeachClasses,
  initials,
  isPersonalAuthor,
  useMe,
  useSession,
} from '@classail/web-core/session';
import { P, homeFor } from '../routes';
import { useSettingsDialog } from '../lib/settingsDialog';
import { modeLabel } from './WorkspaceLinks';
import { useT } from '@classail/web-core/i18n';
import { aShell } from '@classail/web-core/i18n/messages/a-shell';
import { aUi } from '@classail/web-core/i18n/messages/a-ui';
import { gHelp } from '../lib/i18n/messages/g-help';
import { FEATURES } from '../lib/features';

/**
 * Menu tài khoản (Cài đặt, chuyển giao diện tài khoản được dùng, đăng xuất). Mặc định ở chân thanh bên, mở lên trên;
 * `compact` dùng ở thanh trên: chỉ ảnh đại diện, mở xuống dưới, canh phải. `rail` dùng khi thanh bên thu gọn: chỉ ảnh
 * đại diện, mở lên trên, canh trái.
 *
 * Ảnh đại diện mang màu và biểu tượng của vai trò đang dùng (`role`, mặc định theo giao diện đang dùng); nút đọc
 * "Tài khoản: <tên>, <vai trò>". `roleAvatar={false}` giữ ảnh đại diện màu cát khi đầu trang đã có ô vai trò (RoleDot).
 * `onSettings` thay cách mở hộp Cài đặt: drawer mobile đóng mình trước để focus vào được hộp Cài đặt.
 */
export function AccountMenu({
  compact = false,
  rail = false,
  role: roleProp,
  roleAvatar = true,
  onSettings,
}: {
  compact?: boolean;
  rail?: boolean;
  role?: Role;
  roleAvatar?: boolean;
  onSettings?: () => void;
}) {
  const me = useMe();
  const mode = useSession((s) => s.mode);
  const tu = useT(aUi);
  const org = activeOrg(me);
  const setMode = useSession((s) => s.setMode);
  const signOut = useSession((s) => s.signOut);
  const nav = useNavigate();
  const openSettings = useSettingsDialog((s) => s.open);
  const t = useT(aShell);
  const th = useT(gHelp);
  if (!me) return null;
  const role: Role =
    roleProp ??
    (mode === 'admin'
      ? 'admin'
      : mode === 'learner'
        ? 'learner'
        : canTeachClasses(me)
          ? 'teacher'
          : 'personal');
  const roleName = tu(`role.${role}`);
  const accountLabel = t('menu.open', { name: me.name, role: roleName });
  const roleTitle = tu('roleMark', { role: roleName });
  const avatar = roleAvatar ? (
    <RoleAvatar role={role} initials={initials(me.name)} />
  ) : (
    <span className="avatar" aria-hidden="true">
      {initials(me.name)}
    </span>
  );
  const items = (
    <>
      {isPersonalAuthor(me) && (
        <MenuItem icon={Play} onAction={() => nav(P.activities)}>
          {t('menu.activities')}
        </MenuItem>
      )}
      <MenuItem icon={Settings} onAction={onSettings ?? (() => openSettings())}>
        {t('menu.settings')}
      </MenuItem>
      <MenuItem
        icon={LifeBuoy}
        onAction={() => nav(P.help(mode === 'learner' ? 'learner' : 'teacher'))}
      >
        {th('menu')}
      </MenuItem>
      {me.modes
        .filter((m) => m !== mode)
        .map((m) => (
          <MenuItem
            key={m}
            icon={modeLabel(m, me).icon}
            onAction={() => {
              setMode(m);
              nav(homeFor(m, isPersonalAuthor(me)));
            }}
          >
            {t('menu.switchTo', { mode: modeLabel(m, me).label })}
          </MenuItem>
        ))}
      {FEATURES.organizations && canRegisterOrg(me) && (
        <MenuItem icon={Building2} onAction={() => nav(P.orgCreate)}>
          {t('menu.registerOrg')}
        </MenuItem>
      )}
      <MenuItem
        icon={LogOut}
        onAction={() => {
          void signOut('local').then(() => nav(P.login()));
        }}
      >
        {t('menu.signOut')}
      </MenuItem>
    </>
  );
  if (compact || rail)
    return (
      <Menu
        placement={compact ? 'bottom end' : 'top start'}
        offset={compact ? 8 : 16}
        width={260}
        trigger={
          <MenuButton
            aria-label={accountLabel}
            title={roleTitle}
            style={{
              display: 'flex',
              gap: 4,
              alignItems: 'center',
              height: 44,
              padding: '0 4px',
              background: 'transparent',
              border: 0,
              cursor: 'pointer',
              color: 'inherit',
            }}
          >
            {avatar}
            {!rail && (
              <span
                style={{ color: 'var(--muted-foreground)', display: 'flex' }}
              >
                <Ic i={ChevronDown} size={16} />
              </span>
            )}
          </MenuButton>
        }
      >
        {items}
      </Menu>
    );
  return (
    <Menu
      placement="top start"
      offset={8}
      width="trigger"
      trigger={
        <MenuButton
          aria-label={accountLabel}
          title={roleTitle}
          style={{
            display: 'flex',
            gap: 10,
            alignItems: 'center',
            height: 52,
            padding: '0 8px',
            width: '100%',
            background: 'transparent',
            border: 0,
            cursor: 'pointer',
            textAlign: 'left',
            color: 'inherit',
          }}
        >
          {avatar}
          <span
            style={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}
          >
            <span
              className="sm md"
              style={{
                lineHeight: '16px',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {me.name}
            </span>
            <span
              className="cap muted"
              style={{
                display: 'block',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {FEATURES.organizations && org ? org.orgName : me.email}
            </span>
          </span>
          <span
            style={{
              marginLeft: 'auto',
              color: 'var(--muted-foreground)',
              display: 'inline-flex',
            }}
          >
            <Ic i={ChevronDown} size={18} />
          </span>
        </MenuButton>
      }
    >
      {items}
    </Menu>
  );
}
