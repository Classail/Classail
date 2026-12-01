'use client';

import { useEffect, useRef, useState } from 'react';
import { useNavigate } from '@/lib/router';
import {
  Building2,
  ChevronDown,
  LifeBuoy,
  LogOut,
  Play,
  Settings,
  ShieldCheck,
  User,
} from 'lucide-react';
import { Ic } from '../ui/Ic';
import {
  activeOrg,
  canRegisterOrg,
  initials,
  isPersonalAuthor,
  useMe,
  useSession,
} from '../lib/session';
import { P, homeFor } from '../routes';
import { useSettingsDialog } from '../lib/settingsDialog';
import { modeLabel } from './WorkspaceLinks';
import { useT } from '../lib/i18n';
import { aShell } from '../lib/i18n/messages/a-shell';
import { gHelp } from '../lib/i18n/messages/g-help';

/**
 * Menu tài khoản (Cài đặt, chuyển giao diện tài khoản được dùng, đăng xuất). Mặc định ở chân thanh bên, mở lên trên;
 * `compact` dùng ở thanh trên: chỉ ảnh đại diện, mở xuống dưới, canh phải. `rail` dùng khi thanh bên thu gọn: chỉ ảnh
 * đại diện, mở lên trên, canh trái.
 */
export function AccountMenu({
  compact = false,
  rail = false,
}: {
  compact?: boolean;
  rail?: boolean;
}) {
  const me = useMe();
  const mode = useSession((s) => s.mode);
  const org = activeOrg(me);
  const setMode = useSession((s) => s.setMode);
  const signOut = useSession((s) => s.signOut);
  const nav = useNavigate();
  const openSettings = useSettingsDialog((s) => s.open);
  const [open, setOpen] = useState(false);
  const t = useT(aShell);
  const th = useT(gHelp);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const on = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', on);
    return () => document.removeEventListener('mousedown', on);
  }, [open]);
  if (!me) return null;
  const item = (label: string, ic: typeof User, onClick: () => void) => (
    <button
      key={label}
      type="button"
      role="menuitem"
      className="navitem"
      style={{ width: '100%', background: 'transparent', cursor: 'pointer' }}
      onClick={() => {
        setOpen(false);
        onClick();
      }}
    >
      <Ic i={ic} size={18} />
      {label}
    </button>
  );
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      {open && (
        <div
          role="menu"
          className="card"
          style={{
            position: 'absolute',
            ...(compact
              ? { top: 52, right: 0, width: 260 }
              : rail
                ? { bottom: 60, left: 0, width: 260 }
                : { bottom: 60, left: 0, right: 0 }),
            padding: 8,
            zIndex: 30,
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}
        >
          {isPersonalAuthor(me) &&
            item(t('menu.activities'), Play, () => nav(P.activities))}
          {item(t('menu.settings'), Settings, () => openSettings())}
          {item(th('menu'), LifeBuoy, () =>
            nav(P.help(mode === 'learner' ? 'learner' : 'teacher')),
          )}
          {me.isPlatformAdmin &&
            item(t('menu.platform'), ShieldCheck, () => nav(P.platform))}
          {me.modes
            .filter((m) => m !== mode)
            .map((m) =>
              item(
                t('menu.switchTo', { mode: modeLabel(m, me).label }),
                modeLabel(m, me).icon,
                () => {
                  setMode(m);
                  nav(homeFor(m, isPersonalAuthor(me)));
                },
              ),
            )}
          {canRegisterOrg(me) &&
            item(t('menu.registerOrg'), Building2, () => nav(P.orgCreate))}
          {item(t('menu.signOut'), LogOut, () => {
            void signOut().then(() => nav(P.login()));
          })}
        </div>
      )}
      {compact || rail ? (
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={t('menu.open', { name: me.name })}
          onClick={() => setOpen((v) => !v)}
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
          <span className="avatar">{initials(me.name)}</span>
          {!rail && (
            <span style={{ color: 'var(--muted-foreground)', display: 'flex' }}>
              <Ic i={ChevronDown} size={16} />
            </span>
          )}
        </button>
      ) : (
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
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
          <span className="avatar">{initials(me.name)}</span>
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
              {org ? org.orgName : me.email}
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
        </button>
      )}
    </div>
  );
}
