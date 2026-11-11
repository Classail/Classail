'use client';

import { useCallback, useEffect, useState } from 'react';
import type { ParticipantStateView } from '@aquora/contracts';
import { useNavigate, useParams } from '@/lib/router';
import { GuestShell } from '../../shells';
import {
  Avatar,
  AvatarFace,
  Button,
  Dialog,
  StatusBadge,
  toast,
  type AvatarConfig,
} from '../../ui';
import { P } from '../../routes';
import { AvatarPicker } from './common';
import { getParticipantToken, getRoomInfo, liveApi } from './api';

export default function RealRoom() {
  const { sid = '' } = useParams();
  const nav = useNavigate();
  const [state, setState] = useState<ParticipantStateView | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<AvatarConfig | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [clockOffset, setClockOffset] = useState(0);
  const [token, setToken] = useState<string | null>(null);
  const [room, setRoom] = useState<{ pin: string; title: string } | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setToken(getParticipantToken(sid));
    setRoom(getRoomInfo(sid));
    setReady(true);
  }, [sid]);

  const refresh = useCallback(async () => {
    const current = getParticipantToken(sid);
    if (!current)
      throw new Error('Không tìm thấy vé vào phòng trên trình duyệt này.');
    const next = await liveApi.me(sid, current);
    setClockOffset(Date.parse(next.serverTime) - Date.now());
    setState(next);
    setError('');
  }, [sid]);

  useEffect(() => {
    void refresh().catch((e: unknown) =>
      setError(e instanceof Error ? e.message : 'Không tải được phòng.'),
    );
    const poll = setInterval(
      () =>
        void refresh().catch(() =>
          setError('Mất kết nối tới API. Đang thử lại…'),
        ),
      2000,
    );
    const clock = setInterval(() => setNow(Date.now()), 500);
    return () => {
      clearInterval(poll);
      clearInterval(clock);
    };
  }, [refresh]);

  const saveAvatar = async () => {
    if (!token || !draft || busy) return;
    setBusy(true);
    try {
      const next = await liveApi.avatar(sid, token, { avatar: draft });
      setState(next);
      setEditing(false);
      toast('Đã lưu nhân vật');
    } catch (e) {
      toast(
        e instanceof Error ? e.message : 'Không lưu được nhân vật.',
        'danger',
      );
    } finally {
      setBusy(false);
    }
  };
  const answer = async (choice: number) => {
    if (!token || !state?.question || busy) return;
    setBusy(true);
    try {
      await liveApi.answer(sid, token, state.question.index, choice);
      await refresh();
    } catch (e) {
      toast(
        e instanceof Error ? e.message : 'Không gửi được câu trả lời.',
        'danger',
      );
    } finally {
      setBusy(false);
    }
  };

  if (!ready)
    return (
      <GuestShell title="Phòng live">
        <p>Đang kết nối với phòng…</p>
      </GuestShell>
    );
  if (!token)
    return (
      <GuestShell title="Phòng live">
        <p>
          Không tìm thấy vé vào phòng. Hãy nhập lại PIN trên cùng trình duyệt.
        </p>
        <Button to={P.joinRoom(room?.pin)}>Nhập PIN</Button>
      </GuestShell>
    );
  if (error && !state)
    return (
      <GuestShell title={room?.title ?? 'Phòng live'}>
        <p role="alert">{error}</p>
        <Button onClick={() => void refresh()}>Thử lại</Button>
      </GuestShell>
    );
  if (!state)
    return (
      <GuestShell title={room?.title ?? 'Phòng live'}>
        <p>Đang kết nối với phòng…</p>
      </GuestShell>
    );
  const avatar = state.participant.avatar as AvatarConfig;
  const seconds = state.questionEndsAt
    ? Math.max(
        0,
        Math.ceil(
          (Date.parse(state.questionEndsAt) - now - clockOffset) / 1000,
        ),
      )
    : 0;
  const locked = state.participant.answeredCurrent || seconds === 0;

  return (
    <GuestShell
      title={room?.title ?? 'Phòng live'}
      right={
        <StatusBadge
          kind={
            state.status === 'WAITING'
              ? 'live-waiting'
              : state.status === 'RUNNING'
                ? 'live-running'
                : 'live-ended'
          }
        />
      }
      footer={
        state.status === 'WAITING' ? (
          <>
            <Button
              full
              variant="secondary"
              onClick={() => {
                setDraft(avatar);
                setEditing(true);
              }}
            >
              Sửa nhân vật
            </Button>
            <Button
              full
              variant="ghost"
              onClick={() => {
                nav(P.enter);
              }}
            >
              Về trang đầu
            </Button>
          </>
        ) : undefined
      }
    >
      <div
        style={{
          width: '100%',
          maxWidth: 700,
          margin: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 20,
          alignItems: 'center',
          padding: 24,
        }}
      >
        {state.kicked ? (
          <>
            <h1>Bạn đã được mời ra khỏi phòng</h1>
            <Button to={P.joinRoom(room?.pin)}>Vào lại</Button>
          </>
        ) : state.status === 'WAITING' ? (
          <>
            <Avatar {...avatar} size={150} bounce />
            <h1>Đã vào phòng</h1>
            <p>Chờ giáo viên bắt đầu. Giữ màn hình này mở.</p>
            <p>
              Trong phòng: <AvatarFace avatar={avatar} size={28} />{' '}
              {state.participant.name}
            </p>
            {error && <p role="alert">{error}</p>}
          </>
        ) : state.status === 'RUNNING' ? (
          <>
            <h1>
              Câu{' '}
              {state.question
                ? state.question.index + 1
                : state.participant.currentIndex + 1}{' '}
              / {state.questionCount}
            </h1>
            {state.question ? (
              <>
                <p>Còn {seconds} giây</p>
                <h2>{state.question.text}</h2>
                <div style={{ display: 'grid', gap: 12, width: '100%' }}>
                  {state.question.options.map((option, i) => (
                    <Button
                      key={i}
                      full
                      variant={state.myChoice === i ? 'success' : 'secondary'}
                      disabled={locked || busy}
                      onClick={() => void answer(i)}
                    >
                      {String.fromCharCode(65 + i)}. {option}
                    </Button>
                  ))}
                </div>
                {state.participant.answeredCurrent && (
                  <p>Đã ghi nhận đáp án. Đang chờ câu tiếp theo…</p>
                )}
              </>
            ) : (
              <p>Đang chờ câu hỏi tiếp theo…</p>
            )}
            {error && <p role="alert">{error}</p>}
          </>
        ) : (
          <>
            <h1>Phiên đã kết thúc</h1>
            <p>Cảm ơn {state.participant.name} đã tham gia.</p>
            <Button to={P.enter}>Về trang đầu</Button>
          </>
        )}
      </div>
      {editing && draft && (
        <Dialog
          title="Sửa nhân vật"
          onClose={() => setEditing(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setEditing(false)}>
                Huỷ
              </Button>
              <Button disabled={busy} onClick={() => void saveAvatar()}>
                Lưu
              </Button>
            </>
          }
        >
          <AvatarPicker value={draft} onChange={setDraft} />
        </Dialog>
      )}
    </GuestShell>
  );
}
