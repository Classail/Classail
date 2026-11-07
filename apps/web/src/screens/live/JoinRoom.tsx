'use client';

import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from '@/lib/router';
import { Rocket } from 'lucide-react';
import { GuestShell } from '../../shells';
import {
  Button,
  Notice,
  StatusBadge,
  TextField,
  randomAvatar,
  type AvatarConfig,
} from '../../ui';
import { P } from '../../routes';
import { useMe, useStore } from '../../mock/store';
import { AvatarPicker, setPid } from './common';

const fmt = (digits: string) =>
  digits.length > 3 ? `${digits.slice(0, 3)} ${digits.slice(3)}` : digits;

/** G-01 Nhập PIN + tên + chọn nhân vật. Khách không cần tài khoản (BR-GST-01). */
export default function JoinRoom() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const me = useMe();
  const joinLive = useStore((s) => s.joinLive);
  const initial = (sp.get('pin') ?? '').replace(/\D/g, '').slice(0, 6);
  const prefilled = initial.length === 6;
  const [pin, setPin] = useState(initial);
  const [name, setName] = useState(me ? me.name.slice(0, 16) : '');
  const [avatar, setAvatar] = useState<AvatarConfig>(() => randomAvatar());
  const [errors, setErrors] = useState<{ pin?: string; name?: string }>({});
  const live = useStore((s) => s.lives.find((l) => l.pin === pin));
  const pinRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title = 'Vào phòng · Aquora';
  }, []);

  if (prefilled && live && live.status !== 'waiting')
    return (
      <Navigate
        to={P.roomClosed(live.status === 'running' ? 'started' : 'ended')}
        replace
      />
    );

  const shell = (children: React.ReactNode, footer?: React.ReactNode) => (
    <GuestShell
      title={live ? live.title : 'Vào phòng'}
      right={
        live?.status === 'waiting' ? (
          <StatusBadge kind="live-waiting" />
        ) : undefined
      }
      footer={footer}
    >
      {children}
    </GuestShell>
  );

  if (live?.kind === 'class') {
    const to = `${P.classLive}?pin=${live.pin}`;
    return shell(
      <>
        <h1 className="h3">Phòng của lớp</h1>
        <Notice tone="info" title="Đây là live của lớp">
          {live.className ? `${live.className}: ` : ''}vào bằng tài khoản của
          bạn, không cần nhập tên.
        </Notice>
      </>,
      me ? (
        <Button full to={to}>
          Vào live của lớp
        </Button>
      ) : (
        <Button full to={P.login(to)}>
          Đăng nhập để vào
        </Button>
      ),
    );
  }

  const submit = () => {
    const e: { pin?: string; name?: string } = {};
    if (pin.length !== 6) e.pin = 'Nhập mã PIN gồm 6 số.';
    const t = name.trim();
    if (!t) e.name = 'Nhập tên hiển thị để vào phòng.';
    else if (t.length > 16) e.name = 'Tên tối đa 16 ký tự.';
    setErrors(e);
    if (e.pin) return pinRef.current?.focus();
    if (e.name) return nameRef.current?.focus();
    const r = joinLive(pin, t, avatar);
    if (r.ok) {
      setPid(r.sessionId, r.participantId);
      nav(P.room(r.sessionId), { state: { joined: true } });
      return;
    }
    if (r.reason === 'not_found') nav(P.roomClosed('not_found'));
    else if (r.reason === 'started') nav(P.roomClosed('started'));
    else if (r.reason === 'ended') nav(P.roomClosed('ended'));
    else if (r.reason === 'name')
      setErrors({ name: 'Tên cần từ 1 đến 16 ký tự.' });
    else nav(P.roomClosed('not_found'));
  };

  return shell(
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      noValidate
      style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
    >
      <div>
        <h1 className="h3">Vào phòng</h1>
        <p className="sm muted">
          {prefilled
            ? 'Mã PIN đã điền sẵn từ link của giáo viên.'
            : 'Nhập mã PIN giáo viên đưa cho bạn.'}
        </p>
      </div>
      <TextField
        ref={pinRef}
        label="Mã PIN"
        inputMode="numeric"
        autoComplete="off"
        value={fmt(pin)}
        readOnly={prefilled}
        placeholder="000 000"
        error={errors.pin}
        onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
      />
      <TextField
        ref={nameRef}
        label="Tên hiển thị"
        placeholder="Tên hiện trên bảng xếp hạng"
        value={name}
        autoComplete="nickname"
        hint="Bắt buộc, tối đa 16 ký tự. Tên trùng trong phòng sẽ được đánh số."
        error={errors.name}
        onChange={(e) => setName(e.target.value)}
      />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <span className="label">
          Nhân vật <span className="cap muted">không bắt buộc</span>
        </span>
        <AvatarPicker value={avatar} onChange={setAvatar} />
      </div>
      <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
    </form>,
    <>
      <Button full variant="success" icon={Rocket} onClick={submit}>
        Sẵn sàng chiến!
      </Button>
      <p className="cap muted" style={{ textAlign: 'center' }}>
        Không cần tài khoản.
        {!me && (
          <>
            {' '}
            Có tài khoản?{' '}
            <Link to={P.login(P.joinRoom(pin.length === 6 ? pin : undefined))}>
              Đăng nhập
            </Link>{' '}
            để lưu kết quả.
          </>
        )}
      </p>
    </>,
  );
}
