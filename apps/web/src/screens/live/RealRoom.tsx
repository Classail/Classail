'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AnswerValue,
  LeaderboardView,
  ParticipantStateView,
} from '@aquora/contracts';
import { useNavigate, useParams } from '@/lib/router';
import { GuestShell } from '../../shells';
import {
  Avatar,
  AvatarFace,
  Button,
  Card,
  Choice,
  Dialog,
  TextArea,
  TextField,
  Stat,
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
  const [board, setBoard] = useState<LeaderboardView | null>(null);
  const [boardError, setBoardError] = useState('');
  const [draftAnswer, setDraftAnswer] = useState<AnswerValue | null>(null);
  const busyRef = useRef(false);
  const mutationVersion = useRef(0);
  const latestServerTime = useRef(0);
  const expiredDeadline = useRef('');

  useEffect(() => {
    setToken(getParticipantToken(sid));
    setRoom(getRoomInfo(sid));
    setReady(true);
  }, [sid]);

  const refresh = useCallback(async () => {
    const version = mutationVersion.current;
    const current = getParticipantToken(sid);
    if (!current)
      throw new Error('Không tìm thấy vé vào phòng trên trình duyệt này.');
    const sentAt = performance.now();
    const next = await liveApi.me(sid, current);
    const receivedAt = performance.now();
    const serverTime = Date.parse(next.serverTime);
    if (
      version !== mutationVersion.current ||
      serverTime < latestServerTime.current
    )
      return;
    latestServerTime.current = serverTime;
    setNow(receivedAt);
    setClockOffset(serverTime - (sentAt + receivedAt) / 2);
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
          setError('Mất kết nối với phòng. Đang thử lại…'),
        ),
      2000,
    );
    const clock = setInterval(() => setNow(performance.now()), 250);
    return () => {
      clearInterval(poll);
      clearInterval(clock);
    };
  }, [refresh]);

  useEffect(() => {
    const deadline = state?.questionEndsAt;
    if (
      !deadline ||
      expiredDeadline.current === deadline ||
      state?.kicked ||
      state?.status !== 'RUNNING'
    )
      return;
    const delay =
      Math.max(0, Date.parse(deadline) - performance.now() - clockOffset) + 300;
    const timer = setTimeout(() => {
      expiredDeadline.current = deadline;
      void refresh().catch(() =>
        setError('Không tải được trạng thái sau khi hết giờ. Đang thử lại…'),
      );
    }, delay);
    return () => clearTimeout(timer);
  }, [
    state?.questionEndsAt,
    state?.kicked,
    state?.status,
    clockOffset,
    refresh,
  ]);

  useEffect(() => {
    setDraftAnswer(null);
  }, [state?.question?.index]);

  // Kết quả chỉ công bố khi phiên đã kết thúc (RB-16, RB-28): tải bảng xếp hạng một lần, lỗi thì cho thử lại.
  const loadBoard = useCallback(async () => {
    const current = getParticipantToken(sid);
    if (!current) return;
    try {
      setBoard(await liveApi.leaderboard(sid, current));
      setBoardError('');
    } catch (e) {
      setBoardError(
        e instanceof Error ? e.message : 'Không tải được kết quả cuối phiên.',
      );
    }
  }, [sid]);
  const ended = state?.status === 'ENDED' && !state.kicked;
  useEffect(() => {
    if (ended && !board) void loadBoard();
  }, [ended, board, loadBoard]);

  const saveAvatar = async () => {
    if (
      !token ||
      !draft ||
      busyRef.current ||
      state?.kicked ||
      state?.status !== 'WAITING'
    )
      return;
    busyRef.current = true;
    mutationVersion.current++;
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
      mutationVersion.current++;
      busyRef.current = false;
      setBusy(false);
    }
  };
  const answer = async (value: number | AnswerValue) => {
    if (
      !token ||
      !state?.question ||
      busyRef.current ||
      error ||
      state.kicked ||
      state.status !== 'RUNNING' ||
      state.participant.answeredCurrent ||
      !state.questionEndsAt ||
      performance.now() + clockOffset >= Date.parse(state.questionEndsAt)
    )
      return;
    const index = state.question.index;
    busyRef.current = true;
    mutationVersion.current++;
    setBusy(true);
    try {
      const result = await liveApi.answer(sid, token, index, value);
      mutationVersion.current++;
      setState((current) =>
        current?.question?.index === index
          ? {
              ...current,
              myChoice: result.choice,
              myResponse: result.response ?? null,
              participant: { ...current.participant, answeredCurrent: true },
            }
          : current,
      );
      await refresh().catch(() =>
        setError('Đáp án đã được nhận. Đang tải lại trạng thái…'),
      );
    } catch (e) {
      await refresh().catch(() =>
        setError(
          'Chưa xác nhận được đáp án. Hãy kết nối lại để kiểm tra trước khi gửi tiếp.',
        ),
      );
      toast(
        e instanceof Error ? e.message : 'Không gửi được câu trả lời.',
        'danger',
      );
    } finally {
      busyRef.current = false;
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
        <Button variant="ghost" to={P.enter}>
          Về trang đầu
        </Button>
      </GuestShell>
    );
  if (error && !state)
    return (
      <GuestShell title={room?.title ?? 'Phòng live'}>
        <p role="alert">{error}</p>
        <Button
          onClick={() =>
            void refresh().catch(() =>
              setError('Không tải được phòng. Hãy thử lại.'),
            )
          }
        >
          Thử lại
        </Button>
        <Button variant="ghost" to={P.joinRoom(room?.pin)}>
          Vào lại bằng PIN
        </Button>
        <Button variant="ghost" to={P.enter}>
          Về trang đầu
        </Button>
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
  const locked =
    state.participant.answeredCurrent ||
    state.myChoice !== null ||
    seconds === 0 ||
    !!error;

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
        state.status === 'WAITING' && !state.kicked ? (
          <>
            <Button
              full
              variant="secondary"
              disabled={busy || !!error}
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
        {error && (
          <div role="alert" style={{ width: '100%' }}>
            <p>{error}</p>
            <Button
              disabled={busy}
              onClick={() =>
                void refresh().catch(() =>
                  setError('Chưa kết nối được phòng. Hãy thử lại.'),
                )
              }
            >
              Thử kết nối lại
            </Button>
          </div>
        )}
        {state.kicked ? (
          <>
            <h1>Bạn đã được mời ra khỏi phòng</h1>
            <p>
              Bạn có thể thử vào lại khi phòng còn chờ. Với live mở, hãy dùng
              tên hiển thị khác.
            </p>
            <Button to={P.joinRoom(room?.pin)}>Vào lại</Button>
            <Button variant="ghost" to={P.enter}>
              Về trang đầu
            </Button>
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
          </>
        ) : state.status === 'RUNNING' ? (
          <>
            {state.participant.finished ? (
              <>
                <h1>Đã hoàn thành {state.questionCount} câu</h1>
                <p role="status">
                  Đang chờ những người còn lại hoàn tất hoặc giáo viên kết thúc
                  phiên. Giữ màn hình này mở.
                </p>
                <p>Kết quả chưa được công bố khi phiên còn chạy.</p>
              </>
            ) : (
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
                    <p role="timer">
                      {seconds > 0
                        ? `Còn ${seconds} giây`
                        : 'Hết giờ, đã khóa nhận đáp án'}
                    </p>
                    <h2>{state.question.text}</h2>
                    {('options' in state.question ||
                      state.question.type === 'TRUE_FALSE') && (
                      <div style={{ display: 'grid', gap: 20, width: '100%' }}>
                        {('options' in state.question
                          ? state.question.options
                          : ['Đúng', 'Sai']
                        ).map((option, i) => (
                          <Choice
                            key={i}
                            letter={(['a', 'b', 'c', 'd'] as const)[i]}
                            state={
                              state.myChoice === i
                                ? 'locked-selected'
                                : locked
                                  ? 'locked'
                                  : 'default'
                            }
                            disabled={locked || busy}
                            onClick={() => void answer(i)}
                          >
                            {option}
                          </Choice>
                        ))}
                      </div>
                    )}
                    {state.question.type === 'FILL_IN' && (
                      <>
                        <TextField
                          label="Câu trả lời"
                          type={state.question.numeric ? 'number' : 'text'}
                          value={
                            draftAnswer && 'text' in draftAnswer
                              ? draftAnswer.text
                              : ''
                          }
                          disabled={locked || busy}
                          onChange={(event) =>
                            setDraftAnswer({ text: event.target.value })
                          }
                        />
                        <Button
                          disabled={locked || busy}
                          onClick={() =>
                            draftAnswer && void answer(draftAnswer)
                          }
                        >
                          Gửi câu trả lời
                        </Button>
                      </>
                    )}
                    {state.question.type === 'OPEN_ENDED' && (
                      <>
                        <TextArea
                          label="Câu trả lời"
                          maxLength={state.question.maxLength}
                          rows={6}
                          value={
                            draftAnswer && 'text' in draftAnswer
                              ? draftAnswer.text
                              : ''
                          }
                          disabled={locked || busy}
                          onChange={(event) =>
                            setDraftAnswer({ text: event.target.value })
                          }
                        />
                        <Button
                          disabled={locked || busy}
                          onClick={() =>
                            draftAnswer && void answer(draftAnswer)
                          }
                        >
                          Gửi câu trả lời
                        </Button>
                      </>
                    )}
                    {state.question.type === 'ORDERING' && (
                      <Button
                        disabled={locked || busy}
                        onClick={() => {
                          if (state.question?.type !== 'ORDERING') return;
                          void answer({
                            order: state.question.items.map((_, i) => i),
                          });
                        }}
                      >
                        Gửi thứ tự hiện tại
                      </Button>
                    )}
                    {state.question.type === 'MATCHING' && (
                      <Button
                        disabled={locked || busy}
                        onClick={() => {
                          if (state.question?.type !== 'MATCHING') return;
                          void answer({
                            matches: state.question.left.map(() => null),
                          });
                        }}
                      >
                        Gửi ghép đôi
                      </Button>
                    )}
                    {state.participant.answeredCurrent && (
                      <p>Đã ghi nhận đáp án. Đang chờ câu tiếp theo…</p>
                    )}
                    {!state.participant.answeredCurrent && seconds === 0 && (
                      <p role="status">
                        Câu này đã hết giờ. Đang cập nhật trạng thái phòng…
                      </p>
                    )}
                  </>
                ) : (
                  <p>Đang chờ câu hỏi tiếp theo…</p>
                )}
              </>
            )}
          </>
        ) : (
          <>
            <h1>Phiên đã kết thúc</h1>
            <p>Cảm ơn {state.participant.name} đã tham gia.</p>
            {board ? (
              <FinalResult board={board} questionCount={state.questionCount} />
            ) : boardError ? (
              <div role="alert" style={{ width: '100%' }}>
                <p>{boardError}</p>
                <Button onClick={() => void loadBoard()}>
                  Tải lại kết quả
                </Button>
              </div>
            ) : (
              <p role="status">Đang tải kết quả…</p>
            )}
            <Button to={P.enter}>Về trang đầu</Button>
          </>
        )}
      </div>
      {editing && draft && state.status === 'WAITING' && !state.kicked && (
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

/** G-05: kết quả của mình (hạng, điểm, số câu đúng) và top 10; đồng điểm đồng hạng, không có email (RB-28, RB-29). */
function FinalResult({
  board,
  questionCount,
}: {
  board: LeaderboardView;
  questionCount: number;
}) {
  const { me } = board;
  const accuracy =
    me && questionCount > 0
      ? Math.round((me.correctCount / questionCount) * 100)
      : null;
  return (
    <>
      {me && (
        <div
          style={{ display: 'flex', flexWrap: 'wrap', gap: 12, width: '100%' }}
        >
          <Stat
            label="Hạng của bạn"
            value={`${me.rank} / ${board.total}`}
            color="var(--primary)"
          />
          <Stat label="Điểm" value={me.score} />
          <Stat
            label="Câu đúng"
            value={`${me.correctCount} / ${questionCount}`}
            sub={accuracy === null ? undefined : `${accuracy}% chính xác`}
          />
        </div>
      )}
      <Card style={{ overflow: 'hidden', width: '100%' }}>
        <table className="table" aria-label="Bảng xếp hạng top 10">
          <thead>
            <tr>
              <th>Hạng</th>
              <th>Người tham gia</th>
              <th>Điểm</th>
            </tr>
          </thead>
          <tbody>
            {board.rows.map((row) => {
              const mine = row.participantId === me?.participantId;
              return (
                <tr
                  key={row.participantId}
                  aria-current={mine ? 'true' : undefined}
                  style={mine ? { background: 'var(--primary-bg)' } : undefined}
                >
                  <td className="num">{row.rank}</td>
                  <td className="md">
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      {row.avatar && (
                        <AvatarFace
                          avatar={row.avatar as AvatarConfig}
                          size={28}
                        />
                      )}
                      {row.name}
                      {mine && ' (bạn)'}
                    </span>
                  </td>
                  <td className="num md">{row.score}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
      {me &&
        !board.rows.some((row) => row.participantId === me.participantId) && (
          <p>
            Bạn xếp hạng {me.rank} với {me.score} điểm, ngoài top 10.
          </p>
        )}
    </>
  );
}
