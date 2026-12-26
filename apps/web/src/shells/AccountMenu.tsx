'use client';

import { useNavigate } from '@classail/web-core/router';
import {
  Building2,
  ChevronDown,
  GraduationCap,
  LifeBuoy,
  LogOut,
  Presentation,
  Settings,
  ShieldCheck,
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
  initials,
  useMe,
  useSession,
} from '@classail/web-core/session';
import type { Mode } from '@classail/contracts';
import { P, homeFor } from '../routes';
import { useSettingsDialog } from '../lib/settingsDialog';
import { tr, useT } from '@classail/web-core/i18n';
import { aShell } from '@classail/web-core/i18n/messages/a-shell';
import { aUi } from '@classail/web-core/i18n/messages/a-ui';
import { gHelp } from '../lib/i18n/messages/g-help';
import { FEATURES } from '../lib/features';

/** Tên và biểu tượng của từng giao diện (biểu tượng trùng biểu tượng vai trò ở ui/Badge.tsx). */
function modeLabel(mode: Mode) {
  // Dịch lúc gọi (trong lúc vẽ) theo ngôn ngữ hiện tại.
  if (mode === 'admin')
    return { label: tr(aShell, 'mode.admin'), icon: ShieldCheck };
  if (mode === 'learner')
    return { label: tr(aShell, 'mode.learner'), icon: GraduationCap };
  return { label: tr(aShell, 'mode.teacher'), icon: Presentation };
}

/**
 * Menu tài khoản (Cài đặt, chuyển giao diện tài khoản được dùng, đăng xuất). Mặc định ở chân thanh bên, mở lên trên;
 * `compact` dùng ở thanh trên: chỉ ảnh đại diện, mở xuống dưới, canh phải. `rail` dùng khi thanh bên thu gọn: chỉ ảnh
 * đại diện, mở lên trên, canh trái.
 *
 * Tài khoản thường không mang vai trò (vai trò tính theo từng nhóm, RB-149): ảnh đại diện màu cát, nút đọc
 * "Tài khoản: <tên>". Chỉ tài khoản quản trị tổ chức (`role="admin"`) có màu, biểu tượng và tên vai trò;
 * `roleAvatar={false}` giữ ảnh màu cát khi đầu trang đã có ô vai trò (RoleDot).
 * `showName` (dùng cùng `compact`): thêm tên người dùng cạnh ảnh đại diện, tên dài thì cắt bằng dấu ba chấm.
 * `noRole`: đầu trang có tab (PublicHeader): không vai trò, không có mục đổi giao diện vì mọi trang nằm sẵn ở tab.
 * `onNavigate` chạy trước khi mục nào đó mở trang khác: drawer của trang ngoài đóng mình cả khi mục trỏ về trang đang mở.
 * `onSettings` thay cách mở hộp Cài đặt: drawer mobile đóng mình trước để focus vào được hộp Cài đặt.
 */
export function AccountMenu({
  compact = false,
  showName = false,
  rail = false,
  role: roleProp,
  roleAvatar = true,
  noRole = false,
  onSettings,
  onNavigate,
}: {
  compact?: boolean;
  showName?: boolean;
  rail?: boolean;
  role?: Role;
  roleAvatar?: boolean;
  noRole?: boolean;
  onSettings?: () => void;
  onNavigate?: () => void;
}) {
  const me = useMe();
  const mode = useSession((s) => s.mode);
  const tu = useT(aUi);
  const org = activeOrg(me);
  const setMode = useSession((s) => s.setMode);
  const signOut = useSession((s) => s.signOut);
  const navigate = useNavigate();
  const nav = (to: string) => {
    onNavigate?.();
    navigate(to);
  };
  const openSettings = useSettingsDialog((s) => s.open);
  const t = useT(aShell);
  const th = useT(gHelp);
  if (!me) return null;
  const admin = !noRole && (roleProp ?? mode) === 'admin';
  const roleName = tu('role.admin');
  const accountLabel = admin
    ? t('menu.open', { name: me.name, role: roleName })
    : t('menu.openPlain', { name: me.name });
  const roleTitle = admin ? tu('roleMark', { role: roleName }) : undefined;
  const avatar =
    admin && roleAvatar ? (
      <RoleAvatar role="admin" initials={initials(me.name)} />
    ) : (
      <span className="avatar" aria-hidden="true">
        {initials(me.name)}
      </span>
    );
  const items = (
    <>
      <MenuItem icon={Settings} onAction={onSettings ?? (() => openSettings())}>
        {t('menu.settings')}
      </MenuItem>
      <MenuItem
        icon={LifeBuoy}
        onAction={() =>
          nav(
            P.help(
              noRole ? undefined : mode === 'learner' ? 'learner' : 'teacher',
            ),
          )
        }
      >
        {th('menu')}
      </MenuItem>
      {(noRole ? [] : me.modes)
        .filter((m) => m !== mode)
        .map((m) => (
          <MenuItem
            key={m}
            icon={modeLabel(m).icon}
            onAction={() => {
              setMode(m);
              nav(homeFor(m));
            }}
          >
            {t('menu.switchTo', { mode: modeLabel(m).label })}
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
              gap: showName ? 8 : 4,
              alignItems: 'center',
              height: 44,
              padding: '0 4px',
              // Lề nút 4px và khoảng trống trong biểu tượng mũi tên 3px: kéo ra để mũi tên chạm mép phải nội dung.
              marginRight: compact ? -7 : undefined,
              background: 'transparent',
              border: 0,
              cursor: 'pointer',
              color: 'inherit',
            }}
          >
            {avatar}
            {showName && <span className="account-name">{me.name}</span>}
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
