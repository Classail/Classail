'use client';

import {
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import type {
  AnswerValue,
  AnyQuestionForPlayer,
  LeaderboardView,
  LiveParticipantResult,
  LiveQuestionOutcome,
  ParticipantStateView,
} from '@classail/contracts';
import { Check, Minus, X } from 'lucide-react';
import {
  useNavigate,
  useParams,
  useSearchParams,
} from '@classail/web-core/router';
import { GuestShell } from '../../shells';
import styles from './live.module.css';
import {
  Avatar,
  AvatarFace,
  Button,
  Card,
  Dialog,
  Ic,
  IllCeilingFan,
  IllCertificate,
  IllIcedTea,
  IllOffline,
  IllSchoolBag,
  IllSchoolDrum,
  RankMark,
  Stat,
  StatusBadge,
  toast,
  type AvatarConfig,
} from '@classail/ui';
import { P } from '../../routes';
import { AvatarPicker, LiveAnswerEditor, useLiveSync } from './common';
import {
  clearParticipantToken,
  getParticipantToken,
  getRoomInfo,
  liveApi,
  liveErrorText,
} from './api';
import { isApiError } from '@classail/web-core/api';
import { common, tr, useT } from '@classail/web-core/i18n';
import { bLivePlayer } from '@/lib/i18n/messages/b-live-player';
import { correctAnswerText, nextRetryDelay } from './outcome';
import { useSoundPlayer } from '@/lib/sound/useSound';
import { PLAYER_SOUNDS } from './liveSounds';
import { SoundControl } from './SoundControl';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function RealRoom() {
  const { sid = '' } = useParams();
  const [sp] = useSearchParams();
  const rawTid = sp.get('tournamentId');
  const tournamentId = rawTid && UUID_RE.test(rawTid) ? rawTid : null;
  const nav = useNavigate();
  const t = useT(bLivePlayer);
  const tc = useT(common);
  const [state, setState] = useState<ParticipantStateView | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<AvatarConfig | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() =>
    typeof performance === 'undefined' ? 0 : performance.now(),
  );
  const [clockOffset, setClockOffset] = useState(0);
  const [token, setToken] = useState<string | null>(null);
  const [room, setRoom] = useState<{ pin: string; title: string } | null>(null);
  const [ready, setReady] = useState(false);
  const [board, setBoard] = useState<LeaderboardView | null>(null);
  const [boardError, setBoardError] = useState('');
  const [myResult, setMyResult] = useState<LiveParticipantResult | null>(null);
  const [myResultError, setMyResultError] = useState('');
  // Máy người học chỉ có tiếng ngắn, mặc định tắt để lớp không ồn (SCRUM-344).
  const sound = useSoundPlayer('player', PLAYER_SOUNDS);
  const busyRef = useRef(false);
  const mutationVersion = useRef(0);
  const latestServerTime = useRef(0);
  const expiredDeadline = useRef('');
  /** Số lần đã gọi lại sau mốc hết giờ của câu `deadline` để chờ lastResult; đổi câu thì đếm lại từ 0. */
  const outcomeRetry = useRef({ deadline: '', count: 0 });
  /** Đích focus khi đổi câu (chữ câu hỏi), sau khi đã ghi nhận đáp án, khi có đúng sai của câu vừa khoá và khi
   *  phiên kết thúc, để người dùng bàn phím không rơi về đầu trang. */
  const questionRef = useRef<HTMLHeadingElement>(null);
  const recordedRef = useRef<HTMLParagraphElement>(null);
  const outcomeRef = useRef<HTMLHeadingElement>(null);
  const endedRef = useRef<HTMLHeadingElement>(null);
  const roomStatus = state?.status;
  const questionIndex = state?.question?.index;
  const answeredCurrent = !!state?.participant.answeredCurrent;
  // Đúng sai của chính mình ở câu vừa khoá; chỉ chế độ giáo viên chuyển câu mới có (RB-16, RB-39).
  const outcome =
    state?.status === 'RUNNING' &&
    state.question &&
    state.lastResult?.questionIndex === state.question.index
      ? state.lastResult
      : null;
  const outcomeShown = !!outcome;
  useEffect(() => {
    // Nút của câu cũ (hoặc câu "đã ghi nhận" vừa bị bảng kết quả thay) đã gỡ nên focus đang ở body; chỉ dời focus
    // khi đó để không giành focus người dùng đang đặt.
    const target =
      roomStatus === 'ENDED'
        ? endedRef.current
        : questionIndex === undefined
          ? null
          : outcomeShown
            ? outcomeRef.current
            : answeredCurrent
              ? recordedRef.current
              : questionRef.current;
    if (
      target &&
      (!document.activeElement || document.activeElement === document.body)
    )
      target.focus();
  }, [roomStatus, questionIndex, answeredCurrent, outcomeShown]);

  useEffect(() => {
    setToken(getParticipantToken(sid));
    setRoom(getRoomInfo(sid));
    setReady(true);
  }, [sid]);

  const refresh = useCallback(async () => {
    const version = mutationVersion.current;
    const current = getParticipantToken(sid);
    if (!current) throw new Error(tr(bLivePlayer, 'room.noTicketError'));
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

  const handleSyncError = useCallback((failure: unknown) => {
    setError(liveErrorText(failure, tr(bLivePlayer, 'room.lostConnection')));
  }, []);

  const connected = useLiveSync(
    sid,
    token,
    refresh,
    handleSyncError,
    ready && !!token && !state?.kicked && state?.status !== 'ENDED',
  );
  useEffect(() => {
    const clock = setInterval(() => setNow(performance.now()), 250);
    return () => {
      clearInterval(clock);
    };
  }, []);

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
        setError(tr(bLivePlayer, 'room.afterTimeFailed')),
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

  // Câu khoá ở chế độ giáo viên chuyển câu thì API trả lastResult (RB-16, AC-58). Lần gọi lại ngay sau mốc hết giờ
  // có thể tới trước giờ máy chủ (lệch đồng hồ): câu vẫn còn đó mà chưa có kết quả thì gọi lại theo serverTime của
  // phản hồi (nextRetryDelay), tới khi có lastResult, đổi câu, phiên không còn chạy hay hết số lần cho phép.
  const pendingOutcome =
    state?.status === 'RUNNING' &&
    !state.kicked &&
    !!state.question &&
    !!state.questionEndsAt &&
    expiredDeadline.current === state.questionEndsAt &&
    !state.lastResult;
  const stateServerTime = state?.serverTime;
  useEffect(() => {
    const deadline = state?.questionEndsAt;
    if (!pendingOutcome || !deadline || !stateServerTime) return;
    if (outcomeRetry.current.deadline !== deadline)
      outcomeRetry.current = { deadline, count: 0 };
    const delay = nextRetryDelay(
      Date.parse(stateServerTime),
      deadline,
      outcomeRetry.current.count,
    );
    if (delay === null) return;
    const timer = setTimeout(() => {
      outcomeRetry.current.count += 1;
      void refresh().catch(() => undefined);
    }, delay);
    return () => clearTimeout(timer);
  }, [pendingOutcome, state?.questionEndsAt, stateServerTime, refresh]);

  // Kết quả chỉ công bố khi phiên đã kết thúc (RB-16, RB-28): tải bảng xếp hạng một lần, lỗi thì cho thử lại.
  const loadBoard = useCallback(async () => {
    const current = getParticipantToken(sid);
    if (!current) return;
    try {
      setBoard(await liveApi.leaderboard(sid, current));
      setBoardError('');
    } catch (e) {
      setBoardError(liveErrorText(e, tr(bLivePlayer, 'room.boardFailed')));
    }
  }, [sid]);
  const loadMyResult = useCallback(async () => {
    const current = getParticipantToken(sid);
    if (!current) return;
    try {
      setMyResult(await liveApi.myResult(sid, current));
      setMyResultError('');
    } catch (e) {
      setMyResultError(
        e instanceof Error ? e.message : tr(bLivePlayer, 'room.resultFailed'),
      );
    }
  }, [sid]);
  const ended = state?.status === 'ENDED' && !state.kicked;
  useEffect(() => {
    if (ended && !board) void loadBoard();
  }, [ended, board, loadBoard]);
  useEffect(() => {
    if (ended && !myResult) void loadMyResult();
  }, [ended, myResult, loadMyResult]);

  // Đúng sai chỉ công bố khi phiên kết thúc (RB-16): phát một tiếng theo kết quả của mình, đúng từ một nửa số câu
  // chấm điểm trở lên là tiếng "đúng". Chỉ khi phiên kết thúc lúc màn đang mở, tải lại trang không phát lại.
  const lastStatus = useRef(state?.status);
  const endedHere = useRef(false);
  useEffect(() => {
    const previous = lastStatus.current;
    lastStatus.current = state?.status;
    if (state?.status === 'ENDED' && previous && previous !== 'ENDED')
      endedHere.current = true;
  }, [state?.status]);
  const resultPlayed = useRef(false);
  useEffect(() => {
    const me = board?.me;
    if (!me || !endedHere.current || resultPlayed.current) return;
    const graded = board.gradedQuestionCount ?? state?.questionCount ?? 0;
    if (graded <= 0) return;
    resultPlayed.current = true;
    sound.player.play(me.correctCount * 2 >= graded ? 'correct' : 'wrong');
  }, [board, state?.questionCount, sound.player]);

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
      toast(tr(bLivePlayer, 'room.avatarSaved'));
    } catch (e) {
      toast(liveErrorText(e, tr(bLivePlayer, 'room.avatarFailed')), 'danger');
    } finally {
      mutationVersion.current++;
      busyRef.current = false;
      setBusy(false);
    }
  };
  // Về trang đầu từ sảnh là rời phòng: báo máy chủ để giảng viên thấy số người giảm. Đóng tab hay mất mạng
  // không đi qua đây nên vẫn giữ chỗ (NFR-04).
  const leave = async () => {
    if (!token || busyRef.current) return;
    busyRef.current = true;
    mutationVersion.current++;
    setBusy(true);
    try {
      await liveApi.leave(sid, token);
    } catch (e) {
      // Token đã hết hiệu lực thì coi như đã rời. Lỗi khác (mất mạng, phòng vừa bắt đầu) thì ở lại để không mất chỗ.
      if (!isApiError(e, 'PARTICIPANT_NOT_FOUND')) {
        toast(liveErrorText(e, tr(bLivePlayer, 'api.network')), 'danger');
        await refresh().catch(() => undefined);
        mutationVersion.current++;
        busyRef.current = false;
        setBusy(false);
        return;
      }
    }
    clearParticipantToken(sid);
    nav(tournamentId ? P.tournament(tournamentId) : P.enter);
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
    sound.player.play('tap');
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
        setError(tr(bLivePlayer, 'room.answerReceived')),
      );
    } catch (e) {
      await refresh().catch(() =>
        setError(tr(bLivePlayer, 'room.answerUnconfirmed')),
      );
      toast(liveErrorText(e, tr(bLivePlayer, 'room.answerFailed')), 'danger');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  if (!ready)
    return (
      <GuestShell title={t('room.title')}>
        <p>{t('room.connecting')}</p>
      </GuestShell>
    );
  if (!token)
    return (
      <GuestShell title={t('room.title')}>
        <p>{t('room.noTicket')}</p>
        <Button to={P.joinRoom(room?.pin)}>{t('room.enterPin')}</Button>
        <Button variant="ghost" to={P.enter}>
          {t('home')}
        </Button>
      </GuestShell>
    );
  if (error && !state)
    return (
      <GuestShell title={room?.title ?? t('room.title')}>
        <p role="alert">{error}</p>
        <Button
          onClick={() =>
            void refresh().catch(() =>
              setError(tr(bLivePlayer, 'room.loadRetry')),
            )
          }
        >
          {tc('action.retry')}
        </Button>
        <Button variant="ghost" to={P.joinRoom(room?.pin)}>
          {t('room.rejoinPin')}
        </Button>
        <Button variant="ghost" to={P.enter}>
          {t('home')}
        </Button>
      </GuestShell>
    );
  if (!state)
    return (
      <GuestShell title={room?.title ?? t('room.title')}>
        <p>{t('room.connecting')}</p>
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
  const locked = state.participant.answeredCurrent || seconds === 0 || !!error;
  const outcomeText =
    outcome && state.question
      ? outcomeSummary(outcome, state.question, {
          correct: t('outcome.correct'),
          wrong: t('outcome.wrong'),
          recorded: t('outcome.recorded'),
          notAnswered: t('outcome.notAnswered'),
          correctAnswer: (answer) => t('outcome.correctAnswer', { answer }),
          true: t('answer.true'),
          false: t('answer.false'),
        })
      : null;
  // Một vùng aria-live cho cả phòng, chỉ đổi chữ khi sang câu, còn 10 giây và hết giờ (không đọc từng giây).
  // Đã ghi nhận đáp án thì focus chuyển tới câu báo trên màn nên vùng này để trống.
  const announcement = outcomeText
    ? [outcomeText.title, outcomeText.note, outcomeText.answer]
        .filter(Boolean)
        .join('. ')
    : state.status !== 'RUNNING' ||
        !state.question ||
        state.participant.finished ||
        state.participant.answeredCurrent
      ? ''
      : seconds === 0
        ? t('room.questionExpired')
        : seconds <= 10
          ? t('room.tenSecondsLeft')
          : t('room.questionOf', {
              n: state.question.index + 1,
              total: state.questionCount,
            });

  return (
    <GuestShell
      title={room?.title ?? t('room.title')}
      right={
        <>
          <StatusBadge
            kind={
              state.status === 'WAITING'
                ? 'live-waiting'
                : state.status === 'RUNNING'
                  ? 'live-running'
                  : 'live-ended'
            }
          />
          <SoundControl player={sound.player} state={sound.state} compact />
        </>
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
              {t('room.editAvatar')}
            </Button>
            <Button
              full
              variant="ghost"
              disabled={busy}
              onClick={() => void leave()}
            >
              {tournamentId ? t('backToTournament') : t('home')}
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
        <p role="status" className="sr-only">
          {announcement}
        </p>
        {!connected && !state.kicked && state.status !== 'ENDED' && (
          <p role="status">{t('room.fallbackSync')}</p>
        )}
        {error && (
          <div role="alert" style={{ width: '100%', textAlign: 'center' }}>
            <IllOffline size={120} />
            <p>{error}</p>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() =>
                void refresh().catch(() =>
                  setError(tr(bLivePlayer, 'room.connectRetry')),
                )
              }
            >
              {t('reconnect')}
            </Button>
          </div>
        )}
        {state.kicked ? (
          <>
            <IllSchoolBag size={120} />
            <h1 className={styles.statusTitle}>{t('room.kickedTitle')}</h1>
            <p>{t('room.kickedText')}</p>
            <Button
              onClick={() => {
                clearParticipantToken(sid);
                nav(
                  P.joinRoom(room?.pin, undefined, tournamentId ?? undefined),
                );
              }}
            >
              {t('room.rejoin')}
            </Button>
            <Button variant="ghost" to={P.enter}>
              {t('home')}
            </Button>
          </>
        ) : state.status === 'WAITING' ? (
          <>
            <Avatar {...avatar} size={150} bounce />
            <h1 className={styles.statusTitle}>{t('room.joinedTitle')}</h1>
            <p>{t('room.waitText')}</p>
            <p>
              {t('room.inRoom')} <AvatarFace avatar={avatar} size={28} />{' '}
              {state.participant.name}
            </p>
          </>
        ) : state.status === 'RUNNING' ? (
          <>
            {state.participant.finished ? (
              <>
                <IllIcedTea size={120} />
                <h1 className={styles.statusTitle}>
                  {t('room.finishedTitle', { count: state.questionCount })}
                </h1>
                <p role="status">{t('room.finishedWait')}</p>
                <p>{t('room.resultsHidden')}</p>
              </>
            ) : (
              <>
                <h1>
                  {t('room.questionOf', {
                    n: state.question
                      ? state.question.index + 1
                      : state.participant.currentIndex + 1,
                    total: state.questionCount,
                  })}
                </h1>
                {state.question ? (
                  <>
                    <p role="timer">
                      {seconds > 0
                        ? t('room.secondsLeft', { seconds })
                        : t('room.timeUp')}
                    </p>
                    <h2
                      ref={questionRef}
                      tabIndex={-1}
                      className={styles.questionTitle}
                    >
                      {state.question.text}
                    </h2>
                    <LiveAnswerEditor
                      key={`${sid}-${state.question.index}`}
                      question={state.question}
                      locked={locked || state.participant.answeredCurrent}
                      busy={busy}
                      onSubmit={(value) => void answer(value)}
                    />
                    {outcome && outcomeText ? (
                      <OutcomePanel
                        headingRef={outcomeRef}
                        outcome={outcome}
                        title={outcomeText.title}
                        answer={outcomeText.answer}
                        note={outcomeText.note}
                        waitText={t('outcome.waitNext')}
                      />
                    ) : (
                      <>
                        {state.participant.answeredCurrent && (
                          <>
                            <IllIcedTea size={120} />
                            <p ref={recordedRef} tabIndex={-1}>
                              {t('room.answerRecorded')}
                            </p>
                          </>
                        )}
                        {!state.participant.answeredCurrent &&
                          seconds === 0 && (
                            <>
                              <IllSchoolDrum size={120} />
                              <p>{t('room.questionExpired')}</p>
                            </>
                          )}
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <IllCeilingFan size={88} />
                    <p>{t('room.waitingNext')}</p>
                  </>
                )}
              </>
            )}
          </>
        ) : (
          <>
            <IllCertificate size={120} />
            <h1 ref={endedRef} tabIndex={-1} className={styles.statusTitle}>
              {t('room.endedTitle')}
            </h1>
            <p>{t('room.thanks', { name: state.participant.name })}</p>
            {board ? (
              <FinalResult
                board={board}
                questionCount={state.questionCount}
                result={myResult}
                resultError={myResultError}
                onRetryResult={() => void loadMyResult()}
              />
            ) : boardError ? (
              <div role="alert" style={{ width: '100%' }}>
                <p>{boardError}</p>
                <Button
                  variant="secondary"
                  className={styles.endAction}
                  onClick={() => void loadBoard()}
                >
                  {t('room.reloadResults')}
                </Button>
              </div>
            ) : (
              <p role="status">{t('room.loadingResults')}</p>
            )}
            {tournamentId ? (
              <Button
                to={P.tournament(tournamentId)}
                className={styles.endAction}
              >
                {t('backToTournament')}
              </Button>
            ) : (
              <Button to={P.enter} className={styles.endAction}>
                {t('home')}
              </Button>
            )}
          </>
        )}
      </div>
      {editing && draft && state.status === 'WAITING' && !state.kicked && (
        <Dialog
          title={t('room.editAvatar')}
          onClose={() => setEditing(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setEditing(false)}>
                {t('room.cancel')}
              </Button>
              <Button disabled={busy} onClick={() => void saveAvatar()}>
                {t('room.save')}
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
  result,
  resultError,
  onRetryResult,
}: {
  board: LeaderboardView;
  questionCount: number;
  result: LiveParticipantResult | null;
  resultError: string;
  onRetryResult: () => void;
}) {
  const t = useT(bLivePlayer);
  const { me } = board;
  questionCount = board.gradedQuestionCount ?? questionCount;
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
            label={t('result.yourRank')}
            value={`${me.rank} / ${board.total}`}
            color="var(--primary)"
          />
          <Stat label={t('result.score')} value={me.score} />
          <Stat
            label={t('result.correct')}
            value={`${me.correctCount} / ${questionCount}`}
            sub={
              accuracy === null
                ? undefined
                : t('result.accuracy', { percent: accuracy })
            }
          />
        </div>
      )}
      <Card style={{ overflowX: 'auto', width: '100%' }}>
        <table className="table" aria-label={t('result.tableLabel')}>
          <thead>
            <tr>
              <th>{t('result.rank')}</th>
              <th>{t('result.player')}</th>
              <th>{t('result.score')}</th>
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
                  <td className="num">
                    <RankMark rank={row.rank} />
                  </td>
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
                      {mine && t('result.you')}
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
          <p>{t('result.outsideTop', { rank: me.rank, score: me.score })}</p>
        )}
      {result ? (
        <Card style={{ overflow: 'hidden', width: '100%' }}>
          <div
            style={{
              padding: '14px 16px',
              borderBottom: '1px solid var(--border)',
            }}
          >
            <span className="label">{t('result.review')}</span>
          </div>
          <ul>
            {result.items.map((item, index) => (
              <li
                key={item.index}
                style={{
                  padding: '12px 16px',
                  borderBottom:
                    index < result.items.length - 1
                      ? '1px solid var(--border)'
                      : undefined,
                }}
              >
                <div className="sm md">
                  {t('result.questionLine', {
                    n: item.index + 1,
                    text: item.text,
                  })}
                </div>
                {item.explanation && (
                  <div className="cap" style={{ color: 'var(--primary)' }}>
                    {t('result.explanation', { text: item.explanation })}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
      ) : resultError ? (
        <div role="alert" style={{ width: '100%' }}>
          <p>{resultError}</p>
          <Button onClick={onRetryResult} className={styles.endAction}>
            {t('room.reloadResults')}
          </Button>
        </div>
      ) : (
        <p role="status">{t('room.loadingResults')}</p>
      )}
    </>
  );
}

/** Chữ báo kết quả câu vừa khoá: Đúng, Sai kèm đáp án đúng; câu không chấm chỉ báo đã ghi nhận (AC-58). */
function outcomeSummary(
  outcome: LiveQuestionOutcome,
  question: AnyQuestionForPlayer,
  labels: {
    correct: string;
    wrong: string;
    recorded: string;
    notAnswered: string;
    correctAnswer: (answer: string) => string;
    true: string;
    false: string;
  },
): { title: string; answer: string | null; note: string | null } {
  if (outcome.correct === null)
    return {
      title: outcome.answered ? labels.recorded : labels.notAnswered,
      answer: null,
      note: null,
    };
  const answer = outcome.correctAnswer
    ? correctAnswerText(question, outcome.correctAnswer, labels)
    : '';
  return {
    title: outcome.correct ? labels.correct : labels.wrong,
    answer: answer ? labels.correctAnswer(answer) : null,
    note: outcome.answered ? null : labels.notAnswered,
  };
}

/**
 * G-04 sau khi câu khoá ở chế độ giáo viên chuyển câu: Đúng hoặc Sai và đáp án đúng; không điểm, không hạng.
 * headingRef: tiêu đề nhận focus khi bảng này thay câu "đã ghi nhận" (người dùng bàn phím không rơi về body).
 */
function OutcomePanel({
  headingRef,
  outcome,
  title,
  answer,
  note,
  waitText,
}: {
  headingRef: RefObject<HTMLHeadingElement | null>;
  outcome: LiveQuestionOutcome;
  title: string;
  answer: string | null;
  note: string | null;
  waitText: string;
}) {
  const tone =
    outcome.correct === null ? 'neutral' : outcome.correct ? 'right' : 'wrong';
  const color =
    tone === 'right'
      ? 'var(--success)'
      : tone === 'wrong'
        ? 'var(--danger)'
        : 'var(--muted-foreground)';
  const background =
    tone === 'right'
      ? 'var(--success-bg)'
      : tone === 'wrong'
        ? 'var(--danger-bg)'
        : 'var(--muted)';
  return (
    <div
      data-testid="live-outcome"
      data-outcome={tone}
      style={{
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 8,
        textAlign: 'center',
      }}
    >
      <span
        aria-hidden
        style={{
          width: 64,
          height: 64,
          borderRadius: 999,
          background,
          color,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ic
          i={tone === 'right' ? Check : tone === 'wrong' ? X : Minus}
          size={32}
        />
      </span>
      <h3
        ref={headingRef}
        tabIndex={-1}
        className="h1"
        style={{ color, margin: 0 }}
      >
        {title}
      </h3>
      {note && <p style={{ margin: 0 }}>{note}</p>}
      {answer && <p style={{ margin: 0 }}>{answer}</p>}
      <p className="muted" style={{ margin: 0 }}>
        {waitText}
      </p>
    </div>
  );
}
