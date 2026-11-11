'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { LiveHostView, ParticipantView } from '@aquora/contracts';
import { useParams } from '@/lib/router';
import { HostShell } from '../../shells';
import { AvatarFace, Button, StatusBadge, toast } from '../../ui';
import { P } from '../../routes';
import { LiveApiError, liveApi } from './api';

export default function RealHostLive() {
  const { sid = '' } = useParams();
  const [session, setSession] = useState<LiveHostView | null>(null);
  const [people, setPeople] = useState<ParticipantView[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [clockOffset, setClockOffset] = useState(0);
  const [accessError, setAccessError] = useState<number | null>(null);
  const stopPolling = useRef(false);

  const handleError = useCallback((failure: unknown) => {
    if (
      failure instanceof LiveApiError &&
      [401, 403, 404].includes(failure.status)
    ) {
      stopPolling.current = true;
      setAccessError(failure.status);
      setSession(null);
      setPeople([]);
    }
    setError(
      failure instanceof Error
        ? failure.message
        : 'Không kết nối được API. Hãy thử lại.',
    );
  }, []);

  const refresh = useCallback(async () => {
    if (stopPolling.current) return;
    const [nextSession, nextPeople] = await Promise.all([
      liveApi.host(sid),
      liveApi.participants(sid),
    ]);
    setSession(nextSession);
    setClockOffset(Date.parse(nextSession.serverTime) - Date.now());
    setPeople(nextPeople);
    setError('');
  }, [sid]);

  useEffect(() => {
    stopPolling.current = false;
    setAccessError(null);
    void refresh().catch(handleError);
    const timer = setInterval(() => void refresh().catch(handleError), 2000);
    const clock = setInterval(() => setNow(Date.now()), 500);
    return () => {
      clearInterval(timer);
      clearInterval(clock);
    };
  }, [refresh, handleError]);

  const act = async (operation: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    try {
      await operation();
      await refresh();
    } catch (e) {
      handleError(e);
      toast(e instanceof Error ? e.message : 'Thao tác thất bại.', 'danger');
    } finally {
      setBusy(false);
    }
  };

  if (accessError)
    return (
      <HostShell title="Phiên live">
        <div className="card-host" style={{ padding: 24 }}>
          <h1 className="h2">
            {accessError === 401
              ? 'Bạn cần đăng nhập'
              : accessError === 403
                ? 'Bạn không có quyền điều khiển phòng này'
                : 'Không tìm thấy phòng'}
          </h1>
          <p role="alert" style={{ margin: '16px 0' }}>
            {accessError === 401
              ? 'Phiên đăng nhập chưa có hoặc đã hết hạn. Đăng nhập tài khoản giáo viên để tiếp tục.'
              : error}
          </p>
          {accessError === 401 && (
            <Button to={P.login(P.host(sid))}>Đăng nhập</Button>
          )}
          <Button variant="dark" to={P.enter}>
            Về trang đầu
          </Button>
        </div>
      </HostShell>
    );

  if (error && !session)
    return (
      <HostShell title="Phiên live">
        <p className="card-host" style={{ padding: 24 }}>
          {error}{' '}
          <Button onClick={() => void refresh().catch(handleError)}>
            Thử lại
          </Button>
        </p>
      </HostShell>
    );
  if (!session)
    return (
      <HostShell title="Phiên live">
        <p style={{ padding: 24 }}>Đang tải phiên từ API…</p>
      </HostShell>
    );

  const link =
    typeof window === 'undefined'
      ? ''
      : `${window.location.origin}${P.joinRoom(session.pin)}`;
  const seconds = session.questionEndsAt
    ? Math.max(
        0,
        Math.ceil(
          (Date.parse(session.questionEndsAt) - now - clockOffset) / 1000,
        ),
      )
    : 0;
  const question = session.currentQuestion;

  return (
    <HostShell
      title={session.title}
      badge={
        <StatusBadge
          kind={
            session.status === 'WAITING'
              ? 'live-waiting'
              : session.status === 'RUNNING'
                ? 'live-running'
                : 'live-ended'
          }
          dark
        />
      }
      right={`${people.length} người`}
      footer={
        <div
          style={{
            display: 'flex',
            gap: 12,
            justifyContent: 'flex-end',
            width: '100%',
          }}
        >
          {session.status === 'WAITING' && (
            <Button
              disabled={busy || people.length === 0}
              onClick={() => void act(() => liveApi.start(sid))}
            >
              Bắt đầu phiên
            </Button>
          )}
          {session.status === 'RUNNING' &&
            session.advanceMode === 'TEACHER' && (
              <Button
                disabled={busy || session.currentIndex === null}
                onClick={() => {
                  const index = session.currentIndex;
                  if (index !== null) void act(() => liveApi.next(sid, index));
                }}
              >
                Chuyển câu
              </Button>
            )}
          {session.status !== 'ENDED' && (
            <Button
              variant="dark"
              disabled={busy}
              onClick={() => void act(() => liveApi.end(sid))}
            >
              Kết thúc phiên
            </Button>
          )}
        </div>
      }
    >
      <div
        style={{
          width: '100%',
          maxWidth: 980,
          margin: 'auto',
          padding: 24,
          display: 'grid',
          gap: 24,
          gridTemplateColumns: 'minmax(0,1fr) minmax(260px,380px)',
        }}
      >
        <section className="card-host" style={{ padding: 28 }}>
          {session.status === 'WAITING' ? (
            <>
              <p>
                Vào <b>{link}</b> hoặc nhập PIN:
              </p>
              <p className="pin">
                {session.pin.slice(0, 3)} {session.pin.slice(3)}
              </p>
              <Button
                variant="dark"
                onClick={() =>
                  void navigator.clipboard
                    .writeText(link)
                    .then(() => toast('Đã sao chép link'))
                }
              >
                Sao chép link
              </Button>
              <p style={{ marginTop: 20 }}>
                Có {people.length} người đã vào. Cần ít nhất một người để bắt
                đầu.
              </p>
              <label style={{ display: 'flex', gap: 10, marginTop: 16 }}>
                <input
                  type="checkbox"
                  checked={!session.hideAvatars}
                  onChange={(e) =>
                    void act(() => liveApi.updateHost(sid, !e.target.checked))
                  }
                />{' '}
                Hiện nhân vật trên màn chiếu
              </label>
            </>
          ) : session.status === 'RUNNING' ? (
            <>
              <h2>
                Câu{' '}
                {session.currentIndex === null ? '—' : session.currentIndex + 1}{' '}
                / {session.questionCount}
              </h2>
              {session.advanceMode === 'TEACHER' && (
                <p>
                  Còn {seconds} giây · {session.answeredCount}/{people.length}{' '}
                  đã trả lời
                </p>
              )}
              {session.advanceMode === 'AUTO' && (
                <p>
                  Người tham gia tự chuyển câu sau khi trả lời hoặc hết giờ.
                </p>
              )}
              {question && (
                <>
                  <h3>{question.text}</h3>
                  <ol type="A">
                    {question.options.map((choice, i) => (
                      <li
                        key={i}
                        style={{
                          padding: 8,
                          fontWeight: question.correctIndex === i ? 700 : 400,
                        }}
                      >
                        {choice}
                      </li>
                    ))}
                  </ol>
                </>
              )}
            </>
          ) : (
            <>
              <h2>Phiên đã kết thúc</h2>
              <p>{people.length} người đã tham gia.</p>
              <div style={{ marginTop: 24 }}>
                <Button to={P.enter}>Về trang đầu</Button>
              </div>
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </section>
        <section className="card-host" style={{ padding: 24 }}>
          <h2>Người tham gia</h2>
          {people.length === 0 && <p>Chưa có ai vào phòng.</p>}
          <ul style={{ listStyle: 'none', padding: 0 }}>
            {people.map((person) => (
              <li
                key={person.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: 8,
                }}
              >
                {!session.hideAvatars && (
                  <AvatarFace
                    avatar={
                      person.avatar as Parameters<
                        typeof AvatarFace
                      >[0]['avatar']
                    }
                    size={30}
                  />
                )}
                <span style={{ flex: 1 }}>{person.name}</span>
                {session.status === 'WAITING' && (
                  <Button
                    variant="dark"
                    size="sm"
                    disabled={busy}
                    onClick={() => void act(() => liveApi.kick(sid, person.id))}
                  >
                    Loại
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </HostShell>
  );
}
