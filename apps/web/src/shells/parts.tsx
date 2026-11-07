'use client';

import { Bell, GraduationCap, KeyRound } from 'lucide-react';
import { Link } from '@/lib/router';
import { Ic } from '../ui/Ic';
import { P } from '../routes';
import { useStore } from '../mock/store';

/** Logo Aquora: ô vàng của vai trò với mũ tốt nghiệp. */
export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: 12,
        background: 'var(--c-primary)',
        border: '2.5px solid var(--ink)',
        color: 'var(--ink)',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: '0 3px 0 0 var(--c-primary-shade)',
        flex: 'none',
      }}
    >
      <Ic i={GraduationCap} size={Math.round(size / 2)} />
    </span>
  );
}

/** Logo ở đầu thanh bên: bấm để về trang vào (người chơi thường), rời giao diện vai trò. */
export function Brand() {
  return (
    <Link
      to={P.enter}
      aria-label="Về trang vào Aquora"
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
        <span className="cap muted">Quiz cho lớp học</span>
      </span>
    </Link>
  );
}

/** Mục thanh bên về trang vào (C-01) để nhập mã PIN tham gia phòng như người chơi thường. */
export function JoinPinNav() {
  return (
    <>
      <span className="navlabel" style={{ marginTop: 8 }}>
        Tham gia
      </span>
      <Link to={P.enter} className="navitem">
        <Ic i={KeyRound} size={18} />
        Nhập mã tham gia
      </Link>
    </>
  );
}

/** Chuông thông báo (mở N-01), có số chưa đọc. */
export function Bell_() {
  const unread = useStore(
    (s) =>
      s.notifications.filter((n) => n.accountId === s.currentId && !n.read)
        .length,
  );
  return (
    <Link
      to={P.notifications}
      className="btn btn-ghost btn-icon btn-sm"
      aria-label={unread ? `Thông báo, ${unread} mới` : 'Thông báo'}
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
            border: '2px solid var(--ink)',
            color: 'var(--ink)',
            fontSize: 11,
            lineHeight: '14px',
            fontWeight: 800,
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
