'use client';

import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from '@/lib/router';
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
import { AvatarPicker, setPid } from './common';
import {
  LiveApiError,
  liveApi,
  saveParticipantToken,
  saveRoomInfo,
} from './api';
import type { LiveRoomLookup } from '@aquora/contracts';

const fmt = (digits: string) =>
  digits.length > 3 ? `${digits.slice(0, 3)} ${digits.slice(3)}` : digits;

/** G-01 Nhập PIN + tên + chọn nhân vật. Khách không cần tài khoản (BR-GST-01). */
export default function JoinRoom() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const initial = (sp.get('pin') ?? '').replace(/\D/g, '').slice(0, 6);
  const prefilled = initial.length === 6;
  const [pin, setPin] = useState(initial);
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState<AvatarConfig>(() => randomAvatar());
  const [errors, setErrors] = useState<{ pin?: string; name?: string }>({});
  const [live, setLive] = useState<LiveRoomLookup | null>(null);
  const [lookupError, setLookupError] = useState('');
  const [joining, setJoining] = useState(false);
  const joiningRef = useRef(false);
  const pinRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title = 'Vào phòng · Aquora';
  }, []);

  useEffect(() => {
    if (pin.length !== 6) {
      setLive(null);
      setLookupError('');
      return;
    }
    let active = true;
    liveApi.lookup(pin).then(
      (room) => {
        if (active) {
          setLive(room);
          setLookupError('');
        }
      },
      () => {
        if (active) {
          setLive(null);
          setLookupError('Không tìm thấy phòng hoặc API chưa sẵn sàng.');
        }
      },
    );
    return () => {
      active = false;
    };
  }, [pin]);

  if (prefilled && live && live.status !== 'WAITING')
    return (
      <Navigate
        to={P.roomClosed(live.status === 'RUNNING' ? 'started' : 'ended')}
        replace
      />
    );

  const shell = (children: React.ReactNode, footer?: React.ReactNode) => (
    <GuestShell
      title={live ? live.title : 'Vào phòng'}
      right={
        live?.status === 'WAITING' ? (
          <StatusBadge kind="live-waiting" />
        ) : undefined
      }
      footer={footer}
    >
      {children}
    </GuestShell>
  );

  const joinClass = async () => {
    if (!live || joiningRef.current) return;
    joiningRef.current = true;
    setJoining(true);
    setLookupError('');
    try {
      const result = await liveApi.join(live.sessionId, { avatar }, true);
      saveParticipantToken(live.sessionId, result.participantToken);
      saveRoomInfo(live.sessionId, pin, live.title);
      setPid(live.sessionId, result.participant.id);
      nav(P.room(live.sessionId), { state: { joined: true } });
    } catch (error) {
      if (error instanceof LiveApiError && error.status === 401) {
        nav(P.login(P.joinRoom(pin)));
        return;
      }
      setLookupError(
        error instanceof Error ? error.message : 'Không vào được live của lớp.',
      );
    } finally {
      joiningRef.current = false;
      setJoining(false);
    }
  };

  if (live?.kind === 'CLASS') {
    return shell(
      <>
        <h1 className="h3">Phòng của lớp</h1>
        <Notice tone="info" title="Đây là live của lớp">
          Vào bằng tài khoản của bạn, không cần nhập tên.
        </Notice>
        <AvatarPicker value={avatar} onChange={setAvatar} />
        {lookupError && <Notice tone="warning" title={lookupError} />}
      </>,
      <Button full disabled={joining} onClick={() => void joinClass()}>
        Vào live của lớp
      </Button>,
    );
  }

  const submit = async () => {
    if (joiningRef.current) return;
    const e: { pin?: string; name?: string } = {};
    if (pin.length !== 6) e.pin = 'Nhập mã PIN gồm 6 số.';
    const t = name.trim();
    if (!t) e.name = 'Nhập tên hiển thị để vào phòng.';
    else if (t.length > 16) e.name = 'Tên tối đa 16 ký tự.';
    setErrors(e);
    if (e.pin) return pinRef.current?.focus();
    if (e.name) return nameRef.current?.focus();
    joiningRef.current = true;
    setLookupError('');
    setJoining(true);
    try {
      const room = await liveApi.lookup(pin);
      if (room.status !== 'WAITING') {
        nav(P.roomClosed(room.status === 'RUNNING' ? 'started' : 'ended'));
        return;
      }
      const result = await liveApi.join(room.sessionId, { name: t, avatar });
      saveParticipantToken(room.sessionId, result.participantToken);
      saveRoomInfo(room.sessionId, pin, room.title);
      setPid(room.sessionId, result.participant.id);
      nav(P.room(room.sessionId), { state: { joined: true } });
    } catch (error) {
      if (error instanceof LiveApiError && error.code === 'NAME_INVALID') {
        setErrors({ name: error.message });
        nameRef.current?.focus();
        return;
      }
      setLookupError(
        error instanceof Error ? error.message : 'Không vào được phòng.',
      );
    } finally {
      joiningRef.current = false;
      setJoining(false);
    }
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
      {lookupError && <Notice tone="warning" title={lookupError} />}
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
      <Button
        full
        variant="success"
        icon={Rocket}
        disabled={joining}
        onClick={submit}
      >
        Sẵn sàng chiến!
      </Button>
      <p className="cap muted" style={{ textAlign: 'center' }}>
        Không cần tài khoản.
      </p>
    </>,
  );
}
