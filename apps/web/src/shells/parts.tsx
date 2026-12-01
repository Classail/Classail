'use client';

import { Bell, KeyRound } from 'lucide-react';
import { Link } from '@/lib/router';
import { BoatMark, Wordmark } from '../ui/Brand';
import { Ic } from '../ui/Ic';
import { P } from '../routes';
import { useSession } from '../lib/session';
import { useT } from '../lib/i18n';
import { aShell } from '../lib/i18n/messages/a-shell';

/**
 * Logo Aquora (Thuyền giấy) ở thanh bên và đầu trang. Có `wordmark` thì vẽ thêm chữ "Aquora" vẽ tay ngay sau logo;
 * trả về fragment để khoảng cách giữa logo và chữ theo `gap` của khung cha như trước.
 */
export function LogoMark({
  size = 36,
  wordmark,
}: {
  size?: number;
  /** Cỡ chữ "Aquora" gõ phông cũ ở chỗ đặt; chữ vẽ tay cao 1,15 × cỡ này. */
  wordmark?: number;
}) {
  return (
    <>
      <BoatMark size={size} />
      {wordmark !== undefined && <Wordmark size={wordmark} />}
    </>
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
      <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Wordmark size={20} />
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
