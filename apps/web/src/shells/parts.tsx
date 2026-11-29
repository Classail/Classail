'use client';

import { Bell, GraduationCap, KeyRound } from 'lucide-react';
import { Link } from '@/lib/router';
import { Ic } from '../ui/Ic';
import { P } from '../routes';
import { useSession } from '../lib/session';
import { useT } from '../lib/i18n';
import { aShell } from '../lib/i18n/messages/a-shell';

/** Logo Aquora: khối tròn màu `c-primary` của vai trò với mũ tốt nghiệp. */
export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: 999,
        background: 'var(--c-primary)',
        color: 'var(--on-primary)',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: 'var(--face-light), var(--face-dark)',
        flex: 'none',
      }}
    >
      <Ic i={GraduationCap} size={Math.round(size / 2)} />
    </span>
  );
}

/** Logo ở đầu thanh bên: bấm để về trang vào (người chơi thường), rời giao diện vai trò. */
export function Brand() {
  const t = useT(aShell);
  return (
    <Link
      to={P.enter}
      aria-label={t('backToEnter')}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        height: 52,
        padding: '0 8px',
        marginBottom: 8,
        color: 'var(--ink)',
        textDecoration: 'none',
      }}
    >
      <LogoMark />
      <span style={{ display: 'flex', flexDirection: 'column' }}>
        <span className="h3" style={{ fontSize: 20, lineHeight: '22px' }}>
          Aquora
        </span>
        <span className="cap muted">{t('tagline')}</span>
      </span>
    </Link>
  );
}

/** Mục thanh bên về trang vào (C-01) để nhập mã PIN tham gia phòng như người chơi thường. */
export function JoinPinNav({ collapsed = false }: { collapsed?: boolean }) {
  const t = useT(aShell);
  return (
    <>
      <span className="navlabel" style={{ marginTop: 8 }}>
        <span className="navtext">{t('join.group')}</span>
      </span>
      <Link
        to={P.enter}
        className="navitem"
        title={collapsed ? t('join.enterCode') : undefined}
      >
        <Ic i={KeyRound} size={18} />
        <span className="navtext">{t('join.enterCode')}</span>
      </Link>
    </>
  );
}

/** Chuông thông báo (mở N-01), có số chưa đọc. */
export function Bell_() {
  const unread = useSession((s) => s.unread);
  const t = useT(aShell);
  return (
    <Link
      to={P.notifications}
      className="btn btn-ghost btn-icon btn-sm"
      aria-label={
        unread ? t('bell.unread', { count: unread }) : t('bell.label')
      }
      style={{ position: 'relative', overflow: 'visible' }}
    >
      <Ic i={Bell} size={18} />
      {unread > 0 && (
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: -4,
            right: -4,
            minWidth: 18,
            height: 18,
            padding: '0 4px',
            borderRadius: 999,
            background: 'var(--c-danger)',
            color: 'var(--on-danger)',
            fontSize: 11,
            lineHeight: '14px',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {unread}
        </span>
      )}
    </Link>
  );
}
