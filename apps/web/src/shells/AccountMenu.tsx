'use client';

import { useEffect, useRef, useState } from 'react';
import { useNavigate } from '@/lib/router';
import { ChevronDown, LogOut, ShieldCheck, User } from 'lucide-react';
import { Ic } from '../ui/Ic';
import { activeOrg, initials, useMe, useSession } from '../lib/session';
import { P, homeFor } from '../routes';
import { modeLabel } from './WorkspaceLinks';
import { useT } from '../lib/i18n';
import { aShell } from '../lib/i18n/messages/a-shell';

/** Chân thanh bên: tên, tổ chức và menu tài khoản (chuyển giao diện tài khoản được dùng, đăng xuất). */
export function AccountMenu() {
  const me = useMe();
  const mode = useSession((s) => s.mode);
  const org = activeOrg(me);
  const setMode = useSession((s) => s.setMode);
  const signOut = useSession((s) => s.signOut);
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const t = useT(aShell);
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
            bottom: 60,
            left: 0,
            right: 0,
            padding: 8,
            zIndex: 30,
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}
        >
          {item(t('menu.account'), User, () => nav(P.account))}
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
                  nav(homeFor(m));
                },
              ),
            )}
          {item(t('menu.signOut'), LogOut, () => {
            void signOut().then(() => nav(P.login()));
          })}
        </div>
      )}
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
        <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}>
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
    </div>
  );
}
