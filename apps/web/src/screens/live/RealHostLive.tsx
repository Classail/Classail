'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  LiveHostView,
  ParticipantView,
  LiveQuestionResults,
  ClassMemberView,
} from '@aquora/contracts';
import { useParams } from '@/lib/router';
import { HostShell } from '../../shells';
import { AvatarFace, Button, StatusBadge, toast } from '../../ui';
import { Dialog } from '../../ui';
import { QRCodeSVG } from 'qrcode.react';
import { P } from '../../routes';
import { LiveApiError, liveApi } from './api';
import { HostChoice } from '../../ui';
import styles from './live.module.css';

export default function RealHostLive() {
  const { sid = '' } = useParams();
  const [session, setSession] = useState<LiveHostView | null>(null);
  const [people, setPeople] = useState<ParticipantView[]>([]);
  const [results, setResults] = useState<LiveQuestionResults | null>(null);
  const [reviewingAnswers, setReviewingAnswers] = useState(false);
  const [showResponses, setShowResponses] = useState(false);
  useEffect(() => {
    setShowResponses(false);
    setReviewingAnswers(false);
  }, [results?.index]);
  const [roster, setRoster] = useState<ClassMemberView[]>([]);
  const [selectedStudents, setSelectedStudents] = useState<
    Record<string, string>
  >({});
  const [rosterError, setRosterError] = useState('');
  const [showQr, setShowQr] = useState(false);
  const [kickCandidate, setKickCandidate] = useState<ParticipantView | null>(
    null,
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [clockOffset, setClockOffset] = useState(0);
  const latestServerTime = useRef(0);
  const [accessError, setAccessError] = useState<number | null>(null);
  const stopPolling = useRef(false);

  const handleError = useCallback((failure: unknown) => {
    if (
      failure instanceof LiveApiError &&
      [401, 403, 404].includes(failure.status) &&
      !['NOT_IN_CLASS_ROSTER', 'PARTICIPANT_NOT_FOUND'].includes(failure.code)
    ) {
      stopPolling.current = true;
      setAccessError(failure.status);
      setSession(null);
      setPeople([]);
    }
    setError(
      failure instanceof Error
        ? failure.message
        : 'Chưa kết nối được với phòng. Hãy thử lại.',
    );
  }, []);
  const busyRef = useRef(false);
  const [confirmation, setConfirmation] = useState<
    { kind: 'next'; fromIndex: number } | { kind: 'end' } | null
  >(null);

  const refresh = useCallback(async () => {
    if (stopPolling.current) return;
    const sentAt = performance.now();
    const [nextSession, nextPeople] = await Promise.all([
      liveApi.host(sid),
      liveApi.participants(sid),
    ]);
    const receivedAt = performance.now();
    const serverTime = Date.parse(nextSession.serverTime);
    if (serverTime < latestServerTime.current) return;
    latestServerTime.current = serverTime;
    setSession(nextSession);
    setNow(receivedAt);
    setClockOffset(serverTime - (sentAt + receivedAt) / 2);
    setPeople(nextPeople);
    if (
      nextSession.currentIndex !== null &&
      nextSession.questionEndsAt &&
      Date.parse(nextSession.serverTime) >=
        Date.parse(nextSession.questionEndsAt)
    ) {
      setResults(await liveApi.questionResults(sid, nextSession.currentIndex));
    } else if (nextSession.advanceMode !== 'AUTO') setResults(null);
    setError('');
  }, [sid]);

  useEffect(() => {
    stopPolling.current = false;
    setAccessError(null);
    void refresh().catch(handleError);
    const timer = setInterval(() => void refresh().catch(handleError), 2000);
    const clock = setInterval(() => setNow(performance.now()), 250);
    return () => {
      clearInterval(timer);
      clearInterval(clock);
    };
  }, [refresh, handleError]);

  const act = async (operation: () => Promise<unknown>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await operation();
      await refresh();
    } catch (e) {
      handleError(e);
      toast(e instanceof Error ? e.message : 'Thao tác thất bại.', 'danger');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!session?.classId || session.status !== 'ENDED') return;
    let active = true;
    void liveApi
      .roster(session.classId)
      .then((rows) => {
        if (active) {
          setRoster(rows);
          setRosterError('');
        }
      })
      .catch((failure) => {
        if (active)
          setRosterError(
            failure instanceof Error
              ? failure.message
              : 'Chưa tải được danh sách lớp.',
          );
      });
    return () => {
      active = false;
    };
  }, [session?.classId, session?.status]);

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
          {error} <Button onClick={() => void act(refresh)}>Thử lại</Button>
          <Button variant="dark" to={P.enter}>
            Về trang đầu
          </Button>
        </p>
      </HostShell>
    );
  if (!session)
    return (
      <HostShell title="Phiên live">
        <p style={{ padding: 24 }}>Đang tải phòng…</p>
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
            flexWrap: 'wrap',
            justifyContent: 'flex-end',
            width: '100%',
          }}
        >
          {session.status === 'WAITING' && (
            <Button
              disabled={busy || !!error || people.length === 0}
              onClick={() => void act(() => liveApi.start(sid))}
            >
              Bắt đầu phiên
            </Button>
          )}
          {session.status === 'RUNNING' &&
            session.advanceMode === 'TEACHER' && (
              <Button
                disabled={busy || !!error || session.currentIndex === null}
                onClick={() => {
                  const index = session.currentIndex;
                  if (index === null) return;
                  if (seconds > 0)
                    setConfirmation({ kind: 'next', fromIndex: index });
                  else void act(() => liveApi.next(sid, index));
                }}
              >
                Chuyển câu
              </Button>
            )}
          {session.status !== 'ENDED' && (
            <Button
              variant="dark"
              disabled={busy || !!error}
              onClick={() => setConfirmation({ kind: 'end' })}
            >
              Kết thúc phiên
            </Button>
          )}
        </div>
      }
    >
      <div
        className={styles.hostGrid}
        style={{
          width: '100%',
          maxWidth: 980,
          margin: 'auto',
          padding: 24,
          display: 'grid',
          gap: 24,
        }}
      >
        <section className="card-host" style={{ padding: 28 }}>
          <p className="sm" style={{ marginBottom: 16 }}>
            {session.kind === 'CLASS'
              ? 'Live lớp · Cần tài khoản thuộc lớp'
              : 'Live mở · Vào bằng PIN'}
            {' · '}
            {session.advanceMode === 'AUTO'
              ? 'Tự động theo từng người'
              : 'Giáo viên chuyển câu'}
            {' · '}
            {session.questionDuration} giây/câu
          </p>
          {session.status === 'WAITING' ? (
            <>
              <p>
                Vào <b style={{ overflowWrap: 'anywhere' }}>{link}</b> hoặc nhập
                PIN:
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
                    .catch(() =>
                      toast(
                        'Không sao chép được. Hãy chọn và sao chép đường dẫn phía trên.',
                        'danger',
                      ),
                    )
                }
              >
                Sao chép link
              </Button>
              <Button variant="dark" onClick={() => setShowQr(true)}>
                Chiếu mã QR
              </Button>
              <p style={{ marginTop: 20 }}>
                Có {people.length} người đã vào. Cần ít nhất một người để bắt
                đầu.
              </p>
              <label style={{ display: 'flex', gap: 10, marginTop: 16 }}>
                <input
                  type="checkbox"
                  checked={!session.hideAvatars}
                  disabled={busy || !!error}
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
                {session.advanceMode === 'AUTO'
                  ? 'Tiến độ của phòng'
                  : `Câu ${(session.currentIndex ?? 0) + 1} / ${session.questionCount}`}
              </h2>
              {session.advanceMode === 'TEACHER' && (
                <p>
                  {seconds > 0
                    ? `Còn ${seconds} giây`
                    : 'Hết giờ, đã khóa nhận đáp án'}
                  {' — '}
                  {session.answeredCount}/{people.length} đã trả lời
                </p>
              )}
              {session.advanceMode === 'AUTO' && (
                <p>
                  Người tham gia tự chuyển câu sau khi trả lời hoặc hết giờ.{' '}
                  {people.filter((person) => person.finished).length}/
                  {people.length} người đã hoàn tất. Phiên tự kết thúc khi tất
                  cả hoàn tất.
                </p>
              )}
              {question && (
                <>
                  <h3>{question.text}</h3>
                  {results && results.index === question.index && (
                    <section aria-label="Thống kê câu hỏi">
                      <p>{results.total} câu trả lời</p>
                      {results.counts.map((count, index) => (
                        <div key={index} style={{ padding: 8 }}>
                          <span>
                            {String.fromCharCode(65 + index)}: {count} (
                            {results.total
                              ? Math.round((count / results.total) * 100)
                              : 0}
                            %)
                          </span>
                          <meter
                            aria-label={`Tỷ lệ đáp án ${index + 1}`}
                            min={0}
                            max={Math.max(1, results.total)}
                            value={count}
                            style={{ width: '100%' }}
                          />
                        </div>
                      ))}
                      {results.distribution.map((item) => (
                        <div key={item.label} style={{ padding: 8 }}>
                          <p>
                            {item.label}: {item.count}
                          </p>
                          <meter
                            aria-label={item.label}
                            min={0}
                            max={Math.max(1, results.total)}
                            value={item.count}
                            style={{ width: '100%' }}
                          />
                        </div>
                      ))}
                      {results.type === 'OPEN_ENDED' && (
                        <>
                          <Button onClick={() => setReviewingAnswers(true)}>
                            Duyệt câu trả lời
                          </Button>{' '}
                          <Button
                            onClick={() =>
                              setShowResponses((previous) => !previous)
                            }
                          >
                            {showResponses
                              ? 'Ẩn câu trả lời trên màn chiếu'
                              : 'Chiếu câu trả lời đã duyệt'}
                          </Button>
                          {showResponses && (
                            <ul>
                              {results.responses
                                .filter((response) => !response.hidden)
                                .map((response) => (
                                  <li key={response.participantId}>
                                    {response.text}
                                  </li>
                                ))}
                            </ul>
                          )}
                        </>
                      )}
                    </section>
                  )}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns:
                        'repeat(auto-fit, minmax(min(100%, 320px), 1fr))',
                      gap: 20,
                      marginTop: 24,
                    }}
                  >
                    {('options' in question
                      ? question.options
                      : question.type === 'TRUE_FALSE'
                        ? ['Đúng', 'Sai']
                        : 'items' in question
                          ? question.items
                          : 'left' in question
                            ? question.left
                            : []
                    ).map((choice, i) => (
                      <HostChoice
                        key={i}
                        letter={(['a', 'b', 'c', 'd'] as const)[i % 4]}
                        label={String.fromCharCode(65 + i)}
                      >
                        {choice}
                      </HostChoice>
                    ))}
                  </div>
                </>
              )}
            </>
          ) : (
            <>
              <h2>Phiên đã kết thúc</h2>
              <p>{people.length} người đã tham gia.</p>
              <div style={{ marginTop: 24 }}>
                <Button to={P.report(`live_${sid}`)}>Xem báo cáo</Button>
                <Button to={P.enter}>Về trang đầu</Button>
              </div>
            </>
          )}
          {error && (
            <div role="alert">
              <p>{error}</p>
              <Button
                variant="dark"
                disabled={busy}
                onClick={() => void act(refresh)}
              >
                Thử kết nối lại
              </Button>
            </div>
          )}
        </section>
        <section className="card-host" style={{ padding: 24 }}>
          {reviewingAnswers && results && (
            <Dialog
              title="Duyệt trước khi trình chiếu"
              onClose={() => setReviewingAnswers(false)}
            >
              {results.responses.map((response) => (
                <div key={response.participantId}>
                  <p>{response.text}</p>
                  <Button
                    disabled={busy}
                    onClick={() =>
                      void act(async () => {
                        await liveApi.moderate(
                          sid,
                          results.index,
                          response.participantId,
                          !response.hidden,
                        );
                        setResults(
                          await liveApi.questionResults(sid, results.index),
                        );
                      })
                    }
                  >
                    {response.hidden ? 'Cho hiện' : 'Ẩn'}
                  </Button>
                </div>
              ))}
            </Dialog>
          )}
          {session.advanceMode === 'AUTO' && (
            <section>
              <h2>Thống kê theo câu</h2>
              <label>
                Chọn câu đã khoá{' '}
                <select
                  aria-label="Câu xem thống kê"
                  defaultValue=""
                  onChange={(event) => {
                    const index = Number(event.target.value);
                    void liveApi
                      .questionResults(sid, index)
                      .then(setResults)
                      .catch(handleError);
                  }}
                >
                  <option value="" disabled>
                    Chọn câu
                  </option>
                  {Array.from({ length: session.questionCount }, (_, index) => (
                    <option key={index} value={index}>
                      Câu {index + 1}
                    </option>
                  ))}
                </select>
              </label>
              {results && (
                <>
                  <p>
                    Câu {results.index + 1}: {results.total} câu trả lời
                  </p>
                  {results.counts.map((count, index) => (
                    <p key={index}>
                      {String.fromCharCode(65 + index)}: {count} (
                      {results.total
                        ? Math.round((count / results.total) * 100)
                        : 0}
                      %)
                    </p>
                  ))}
                  {results.distribution.map((item) => (
                    <div key={item.label} style={{ padding: 8 }}>
                      <p>
                        {item.label}: {item.count}
                      </p>
                      <meter
                        aria-label={item.label}
                        min={0}
                        max={Math.max(1, results.total)}
                        value={item.count}
                        style={{ width: '100%' }}
                      />
                    </div>
                  ))}
                  {results.type === 'OPEN_ENDED' && (
                    <>
                      <Button onClick={() => setReviewingAnswers(true)}>
                        Duyệt câu trả lời
                      </Button>
                      <Button
                        onClick={() => setShowResponses((value) => !value)}
                      >
                        Ẩn / hiện câu trả lời đã duyệt
                      </Button>
                      {showResponses && (
                        <ul>
                          {results.responses
                            .filter((response) => !response.hidden)
                            .map((response) => (
                              <li key={response.participantId}>
                                {response.text}
                              </li>
                            ))}
                        </ul>
                      )}
                    </>
                  )}
                </>
              )}
            </section>
          )}
          <h2>Người tham gia</h2>
          {rosterError && <p role="alert">{rosterError}</p>}
          {people.length === 0 && <p>Chưa có ai vào phòng.</p>}
          {kickCandidate && session.status === 'WAITING' && (
            <div style={{ color: 'var(--ink)' }}>
              <Dialog
                title="Loại người tham gia?"
                onClose={busy ? undefined : () => setKickCandidate(null)}
                actions={
                  <>
                    <Button
                      variant="ghost"
                      disabled={busy}
                      onClick={() => setKickCandidate(null)}
                    >
                      Hủy
                    </Button>
                    <Button
                      variant="danger"
                      disabled={busy || !!error}
                      onClick={() => {
                        const person = kickCandidate;
                        setKickCandidate(null);
                        void act(() => liveApi.kick(sid, person.id));
                      }}
                    >
                      Loại khỏi phòng
                    </Button>
                  </>
                }
              >
                {kickCandidate.name} sẽ bị loại khỏi sảnh chờ. Người này có thể
                vào lại bằng tên khác.
              </Dialog>
            </div>
          )}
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
                {!session.hideAvatars && session.status !== 'RUNNING' && (
                  <AvatarFace
                    avatar={
                      person.avatar as Parameters<
                        typeof AvatarFace
                      >[0]['avatar']
                    }
                    size={30}
                  />
                )}
                <span
                  style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}
                >
                  {person.name}
                  {person.studentLink && (
                    <span style={{ display: 'block' }}>
                      {person.studentLink.status === 'MATCHED'
                        ? `Đã gắn MSSV ${person.studentLink.studentId}`
                        : person.studentLink.status === 'IGNORED'
                          ? 'Đã bỏ qua'
                          : 'Ngoài danh sách'}
                    </span>
                  )}
                  {session.form?.fields.map((field) => (
                    <span
                      key={field.id}
                      className="sm muted"
                      style={{ display: 'block' }}
                    >
                      {field.label}: {person.formAnswers?.[field.id] || '—'}
                    </span>
                  ))}
                </span>
                {session.kind === 'CLASS' && session.status !== 'ENDED' && (
                  <Button
                    size="sm"
                    variant="dark"
                    disabled={busy || person.rejoinAllowed}
                    onClick={() =>
                      void act(() => liveApi.allowRejoin(sid, person.id))
                    }
                  >
                    {person.rejoinAllowed
                      ? 'Đã cho phép vào lại'
                      : 'Cho phép vào lại'}
                  </Button>
                )}
                {session.kind === 'CLASS' && session.status === 'ENDED' && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <select
                      aria-label={`Ghép sinh viên cho ${person.name}`}
                      value={selectedStudents[person.id] ?? ''}
                      disabled={busy}
                      onChange={(event) =>
                        setSelectedStudents((previous) => ({
                          ...previous,
                          [person.id]: event.target.value,
                        }))
                      }
                    >
                      <option value="">Chọn sinh viên</option>
                      {roster
                        .filter((student) => student.studentId)
                        .map((student) => (
                          <option
                            key={student.accountId}
                            value={student.accountId}
                            disabled={people.some(
                              (other) =>
                                other.id !== person.id &&
                                other.studentLink?.accountId ===
                                  student.accountId,
                            )}
                          >
                            {student.studentId} · {student.name}
                          </option>
                        ))}
                    </select>
                    <Button
                      size="sm"
                      disabled={busy || !selectedStudents[person.id]}
                      onClick={() =>
                        void act(() =>
                          liveApi.matchStudent(
                            sid,
                            person.id,
                            selectedStudents[person.id],
                          ),
                        )
                      }
                    >
                      Ghép kết quả
                    </Button>
                    <Button
                      size="sm"
                      variant="dark"
                      disabled={
                        busy || person.studentLink?.status === 'IGNORED'
                      }
                      onClick={() =>
                        void act(() =>
                          liveApi.matchStudent(sid, person.id, null),
                        )
                      }
                    >
                      {person.studentLink?.status === 'MATCHED'
                        ? 'Bỏ liên kết'
                        : 'Bỏ qua'}
                    </Button>
                  </div>
                )}
                {session.status === 'RUNNING' && (
                  <span className="sm">
                    {session.advanceMode === 'AUTO'
                      ? person.finished
                        ? 'Đã hoàn tất'
                        : `Câu ${Math.min(person.currentIndex + 1, session.questionCount)}/${session.questionCount}`
                      : person.answeredCurrent
                        ? 'Đã trả lời'
                        : 'Chưa trả lời'}
                  </span>
                )}
                {session.status === 'WAITING' && (
                  <Button
                    variant="dark"
                    size="sm"
                    disabled={busy || !!error}
                    onClick={() => setKickCandidate(person)}
                  >
                    Loại
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>
      {showQr && session.status === 'WAITING' && (
        <div style={{ color: 'var(--ink)' }}>
          <Dialog
            title="Quét mã để vào phòng"
            onClose={() => setShowQr(false)}
            actions={
              <Button onClick={() => setShowQr(false)}>Đóng mã QR</Button>
            }
          >
            <div
              style={{
                textAlign: 'center',
                display: 'grid',
                gap: 16,
                justifyItems: 'center',
              }}
            >
              <QRCodeSVG
                value={link}
                size={240}
                marginSize={4}
                style={{
                  maxWidth: '100%',
                  height: 'auto',
                  background: 'white',
                }}
              />
              <strong className="h2">
                PIN: {session.pin.slice(0, 3)} {session.pin.slice(3)}
              </strong>
              <p>
                {session.kind === 'CLASS'
                  ? 'Đăng nhập tài khoản thuộc lớp để tham gia.'
                  : 'Không cần tài khoản. Nhập tên để tham gia.'}
              </p>
            </div>
          </Dialog>
        </div>
      )}
      {confirmation && (
        <div style={{ color: 'var(--ink)' }}>
          <Dialog
            title={
              confirmation.kind === 'next'
                ? 'Chuyển câu sớm?'
                : 'Kết thúc phiên?'
            }
            onClose={busy ? undefined : () => setConfirmation(null)}
            actions={
              <>
                <Button
                  variant="ghost"
                  disabled={busy}
                  onClick={() => setConfirmation(null)}
                >
                  Hủy
                </Button>
                <Button
                  variant={confirmation.kind === 'next' ? 'primary' : 'danger'}
                  disabled={busy || !!error}
                  onClick={() => {
                    const pending = confirmation;
                    setConfirmation(null);
                    if (pending.kind === 'next') {
                      if (
                        session.status !== 'RUNNING' ||
                        session.currentIndex !== pending.fromIndex
                      ) {
                        toast('Câu hỏi đã thay đổi. Hãy kiểm tra lại.');
                        return;
                      }
                      void act(() => liveApi.next(sid, pending.fromIndex));
                    } else void act(() => liveApi.end(sid));
                  }}
                >
                  {confirmation.kind === 'next'
                    ? 'Chuyển câu'
                    : 'Kết thúc phiên'}
                </Button>
              </>
            }
          >
            {confirmation.kind === 'next'
              ? `Còn ${Math.max(0, people.length - session.answeredCount)} người chưa trả lời. Chuyển câu sẽ khóa ngay câu hiện tại và không hoàn lại thời gian.`
              : 'Phiên sẽ kết thúc và không thể mở lại. Câu chưa làm được tính là chưa trả lời.'}
          </Dialog>
        </div>
      )}
    </HostShell>
  );
}
