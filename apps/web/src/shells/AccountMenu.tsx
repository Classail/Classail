'use client';

import { useNavigate } from '@classail/web-core/router';
import {
  Building2,
  ChevronDown,
  LifeBuoy,
  LogOut,
  MessageSquare,
  Settings,
} from 'lucide-react';
import { Ic, Menu, MenuButton, MenuItem, RoleAvatar } from '@classail/ui';
import {
  activeOrg,
  canRegisterOrg,
  initials,
  useMe,
  useSession,
} from '@classail/web-core/session';
import { MyAvatar } from '../components/AccountAvatar';
import { P } from '../routes';
import { useSettingsDialog } from '../lib/settingsDialog';
import { feedbackChannel, openFeedback } from '../lib/feedback';
import { useT } from '@classail/web-core/i18n';
import { aShell } from '@classail/web-core/i18n/messages/a-shell';
import { aUi } from '@classail/web-core/i18n/messages/a-ui';
import { gHelp } from '../lib/i18n/messages/g-help';
import { gFeedback } from '../lib/i18n/messages/g-feedback';
import { FEATURES } from '../lib/features';

/**
 * Menu tài khoản (Cài đặt, Trợ giúp, đăng xuất). Mặc định ở chân thanh bên, mở lên trên; `compact` dùng ở
 * thanh trên: chỉ ảnh đại diện, mở xuống dưới, canh phải. `rail` dùng khi thanh bên thu gọn: chỉ ảnh đại diện, mở lên
 * trên, canh trái. `showName` (dùng cùng `compact`): thêm tên người dùng cạnh ảnh, tên dài thì cắt bằng dấu ba chấm.
 *
 * Tài khoản thường không mang vai trò (vai trò tính theo từng nhóm, RB-149): ảnh đại diện màu cát, nút đọc
 * "Tài khoản: <tên>". Chỉ khung quản trị tổ chức (`admin`) có màu, biểu tượng và tên vai trò.
 */
export function AccountMenu({
  compact = false,
  showName = false,
  rail = false,
  admin = false,
}: {
  compact?: boolean;
  showName?: boolean;
  rail?: boolean;
  admin?: boolean;
}) {
  const me = useMe();
  const tu = useT(aUi);
  const org = activeOrg(me);
  const signOut = useSession((s) => s.signOut);
  const nav = useNavigate();
  const openSettings = useSettingsDialog((s) => s.open);
  const t = useT(aShell);
  const th = useT(gHelp);
  const tf = useT(gFeedback);
  if (!me) return null;
  const roleName = tu('role.admin');
  const accountLabel = admin
    ? t('menu.open', { name: me.name, role: roleName })
    : t('menu.openPlain', { name: me.name });
  const roleTitle = admin ? tu('roleMark', { role: roleName }) : undefined;
  const avatar = admin ? (
    <RoleAvatar role="admin" initials={initials(me.name)} />
  ) : (
    <MyAvatar />
  );
  const items = (
    <>
      <MenuItem icon={Settings} onAction={() => openSettings()}>
        {t('menu.settings')}
      </MenuItem>
      <MenuItem icon={LifeBuoy} onAction={() => nav(P.help())}>
        {th('menu')}
      </MenuItem>
      {feedbackChannel() && (
        <MenuItem icon={MessageSquare} onAction={() => openFeedback()}>
          {tf('title')}
        </MenuItem>
      )}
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
              // Lề nút 4px và khoảng trống trong biểu tượng mũi tên 3px: kéo ra để mũi tên chạm lề phải của thanh.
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
