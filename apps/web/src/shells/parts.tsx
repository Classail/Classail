'use client';

import { Bell, Key } from 'lucide-react';
import { Link } from '@aquora/web-core/router';
import { BoatMark, Wordmark } from '@aquora/ui';
import { Ic } from '@aquora/ui';
import { P } from '../routes';
import { useSession } from '@aquora/web-core/session';
import { useT } from '@aquora/web-core/i18n';
import { aShell } from '@aquora/web-core/i18n/messages/a-shell';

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

/**
 * Logo ở đầu thanh bên: bấm để về trang vào (người chơi thường), rời giao diện vai trò. Logo 32px, lề trái 6px như canvas (không lề phải)
 * để hàng đầu còn chỗ cho nút nhập mã PIN và nút thu gọn mà dòng phụ không xuống dòng.
 */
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
        padding: '0 0 0 6px',
        marginBottom: 8,
        color: 'var(--ink)',
        textDecoration: 'none',
      }}
    >
      <LogoMark size={32} />
      <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Wordmark size={20} />
        <span className="cap muted">{t('tagline')}</span>
      </span>
    </Link>
  );
}

/**
 * Nút nhập mã PIN ở hàng đầu thanh bên, cạnh logo và nút thu gọn: về Trang chủ (C-01), nơi có ô nhập PIN tham gia
 * phòng như người chơi thường. Hình vuông 32px, vùng bấm mở rộng lên 44px bằng `::after` (`.side-pin`, app.css).
 * Thanh bên thu gọn vẫn hiện nút.
 */
export function JoinPinButton() {
  const t = useT(aShell);
  return (
    <Link
      to={P.enter}
      className="side-pin"
      aria-label={t('join.pinLabel')}
      title={t('join.pinTitle')}
    >
      <Ic i={Key} size={18} />
    </Link>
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
        <span aria-hidden="true" className="notify-count">
          {unread > 99 ? '99+' : unread}
        </span>
      )}
    </Link>
  );
}
