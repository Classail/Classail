'use client';

import { useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from '@/lib/router';
import { DoorClosed, Hourglass, Lock } from 'lucide-react';
import { GuestShell } from '../../shells';
import {
  AvatarFace,
  Button,
  Dialog,
  Notice,
  StatusBadge,
  TextField,
  avatarFor,
  type AvatarConfig,
} from '../../ui';
import { P } from '../../routes';
import { useMe, useStore } from '../../mock/store';
import { AvatarPicker, CenterMessage, setPid } from './common';

const fmt = (d: string) =>
  d.length > 3 ? `${d.slice(0, 3)} ${d.slice(3)}` : d;

/**
 * S-10 Vào live lớp: người học có tài khoản vào live của lớp bằng PIN hoặc link/QR, không nhập tên (BR-LRN-08).
 * Người không thuộc lớp thấy thông báo riêng và không vào được dù biết PIN (RB-22). Sau khi vào dùng `/room/:sid`.
 */
export default function ClassLive() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const me = useMe();
  const joinLive = useStore((s) => s.joinLive);
  const initial = (sp.get('pin') ?? '').replace(/\D/g, '').slice(0, 6);
  const prefilled = initial.length === 6;
  const [pin, setPin] = useState(initial);
  const [checked, setChecked] = useState(prefilled);
  const [error, setError] = useState<string | undefined>();
  const [avatar, setAvatar] = useState<AvatarConfig>(() =>
    avatarFor(me?.name ?? 'khach'),
  );
  const [edit, setEdit] = useState(false);
  const [draft, setDraft] = useState<AvatarConfig>(avatar);
  const live = useStore((s) => s.lives.find((l) => l.pin === pin));
  const cls = useStore((s) => s.classes.find((c) => c.id === live?.classId));

  const mine = live?.participants.find(
    (p) => p.accountId === me?.id && !p.kicked,
  );
  const member = Boolean(
    live?.kind === 'class' && cls?.members.some((m) => m.accountId === me?.id),
  );
  const resolved = checked && pin.length === 6 && live;

  if (resolved && live.kind === 'open')
    return <Navigate to={P.joinRoom(pin)} replace />;

  const shell = (
    children: React.ReactNode,
    footer?: React.ReactNode,
    right?: React.ReactNode,
  ) => (
    <GuestShell title="Live lớp" role="learner" right={right} footer={footer}>
      {children}
    </GuestShell>
  );
  const home = (
    <Button full variant="ghost" to={P.learnerHome}>
      Về trang chính
    </Button>
  );

  if (resolved && !member)
    return shell(
      <CenterMessage icon={Lock} tone="warning" title="Bạn không thuộc lớp này">
        Phòng này dành cho lớp {live.className ?? 'khác'}. Nhập mã lớp ở Trang
        chính nếu giáo viên đã đưa mã, hoặc hỏi giáo viên.
      </CenterMessage>,
      <>
        <Button full to={P.joinClass()}>
          Vào lớp bằng mã
        </Button>
        {home}
      </>,
    );

  if (
    resolved &&
    live.status !== 'waiting' &&
    !(mine && live.status === 'running')
  )
    return shell(
      <CenterMessage
        icon={live.status === 'ended' ? DoorClosed : Hourglass}
        title={
          live.status === 'ended' ? 'Phòng đã kết thúc' : 'Phòng đã bắt đầu'
        }
      >
        {live.status === 'ended'
          ? 'Phiên này đã kết thúc. Xem lại kết quả ở Lịch sử hoặc hỏi giáo viên.'
          : 'Phòng không nhận thêm người sau khi bắt đầu. Hỏi giáo viên mở phiên mới hoặc chờ phiên tiếp theo của lớp.'}
      </CenterMessage>,
      <Button full to={P.learnerHome}>
        Về trang chính
      </Button>,
    );

  const enter = () => {
    if (pin.length !== 6) return setError('Nhập mã PIN gồm 6 số.');
    if (!live) {
      setChecked(true);
      return setError(
        'Không tìm thấy phòng với mã này. Kiểm tra lại mã PIN với giáo viên.',
      );
    }
    setError(undefined);
    setChecked(true);
    if (live.kind === 'open') return;
    if (!member || !me) return;
    if (mine) {
      setPid(live.id, mine.id);
      nav(P.room(live.id), { state: { joined: true } });
      return;
    }
    const r = joinLive(pin, me.name, avatar, me.id);
    if (r.ok) {
      setPid(r.sessionId, r.participantId);
      nav(P.room(r.sessionId), { state: { joined: true } });
    }
  };

  return shell(
    <>
      <div>
        <h1 className="h3">Vào live của lớp</h1>
        <p className="sm muted">
          {live
            ? `${live.title} · ${live.className ?? ''}`
            : 'Nhập mã PIN giáo viên chiếu trên màn hình lớp.'}
        </p>
      </div>
      <TextField
        label="Mã PIN"
        inputMode="numeric"
        autoComplete="off"
        placeholder="000 000"
        value={fmt(pin)}
        readOnly={prefilled}
        error={error}
        onChange={(e) => {
          setPin(e.target.value.replace(/\D/g, '').slice(0, 6));
          setError(undefined);
          setChecked(false);
        }}
      />
      <div
        className="card"
        style={{ padding: 16, display: 'flex', gap: 12, alignItems: 'center' }}
      >
        <AvatarFace avatar={mine?.avatar ?? avatar} size={44} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <span className="cap muted" style={{ display: 'block' }}>
            Tên trong phòng
          </span>
          <span className="md" style={{ display: 'block' }}>
            {me?.name}
          </span>
        </span>
        <Button
          size="sm"
          variant="secondary"
          aria-label="Sửa nhân vật"
          onClick={() => {
            setDraft(avatar);
            setEdit(true);
          }}
        >
          Sửa
        </Button>
      </div>
      <Notice tone="info" title="Không cần nhập tên">
        Live lớp nhận diện bạn bằng tài khoản; kết quả ghi vào lịch sử của bạn
        và hồ sơ lớp.
      </Notice>
      {edit && (
        <Dialog
          title="Sửa nhân vật"
          onClose={() => setEdit(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setEdit(false)}>
                Huỷ
              </Button>
              <Button
                onClick={() => {
                  setAvatar(draft);
                  setEdit(false);
                }}
              >
                Lưu
              </Button>
            </>
          }
        >
          <AvatarPicker value={draft} onChange={setDraft} />
        </Dialog>
      )}
    </>,
    <Button full onClick={enter}>
      {mine ? 'Vào lại phòng' : 'Vào phòng'}
    </Button>,
    live?.status === 'waiting' ? (
      <StatusBadge kind="live-waiting" />
    ) : undefined,
  );
}
