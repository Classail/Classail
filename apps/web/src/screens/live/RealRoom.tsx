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
  LiveSignal,
  ParticipantStateView,
} from '@classail/contracts';
import {
  Check,
  Minus,
  TimerOff,
  TriangleAlert,
  WifiOff,
  X,
} from 'lucide-react';
import {
  useNavigate,
  useParams,
  useSearchParams,
} from '@classail/web-core/router';
import { GuestShell } from '../../shells';
import { useIsMobile } from '../../lib/useIsMobile';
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
  RankMark,
  Stat,
  StatusBadge,
  toast,
  type AvatarConfig,
} from '@classail/ui';
import { P } from '../../routes';
import {
  AvatarPicker,
  LiveAnswerEditor,
  QuestionTimer,
  StageFrame,
  StageHeader,
  TimeBar,
  useLiveSync,
} from './common';
import {
  clearParticipantToken,
  getParticipantToken,
  getRoomInfo,
  liveApi,
  liveErrorText,
  RESULT_RETRY_DELAYS_MS,
} from './api';
import { isApiError, retryTransient } from '@classail/web-core/api';
import { common, tr, useT } from '@classail/web-core/i18n';
import { bLivePlayer } from '@/lib/i18n/messages/b-live-player';
import { correctAnswerText, nextRetryDelay } from './outcome';
import { roomNotice } from './roomNotice';
import { applySignalToParticipant, type SignalHandling } from './signalState';
import { supportedLiveTheme } from '@/lib/liveTheme';
import { useSoundPlayer } from '@/lib/sound/useSound';
import { PLAYER_SOUNDS } from './liveSounds';
import { SoundControl } from './SoundControl';
import { usePageName } from '@/lib/pageTitle';
import {
  QuestionImageSurroundings,
  QuestionThumb,
} from '@/components/QuestionImage';
import { eQuestionImage } from '@/lib/i18n/messages/e-question-image';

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
  /** Bản mới nhất của `state`, đọc được ngay trong callback của socket (không chờ lượt vẽ lại). */
  const stateRef = useRef<ParticipantStateView | null>(null);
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
  usePageName(room?.title);
  const [ready, setReady] = useState(false);
  const [board, setBoard] = useState<LeaderboardView | null>(null);
  const [boardError, setBoardError] = useState('');
  const [myResult, setMyResult] = useState<LiveParticipantResult | null>(null);
  const [myResultError, setMyResultError] = useState('');
  // Máy người học chỉ có tiếng ngắn, mặc định tắt để lớp không ồn (SCRUM-344).
  const sound = useSoundPlayer('player', PLAYER_SOUNDS);
  const busyRef = useRef(false);
  const mutationVersion = useRef(0);
  /** Có lượt GET trạng thái bị bỏ vì một thao tác ghi chen vào: thao tác xong thì phải đồng bộ lại. */
  const droppedRefresh = useRef(false);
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
  /** Thời lượng câu đang mở (ms) cho thanh thời gian: API người chơi chỉ có mốc khoá câu, nên lấy thời gian còn lại
   *  lúc mới thấy câu (tải lại giữa câu thì thanh tính từ lúc tải). */
  const questionSpan = useRef({ deadline: '', ms: 0 });
  const mobile = useIsMobile();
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
      // Vùng câu hỏi cuộn được: không để trình duyệt tự cuộn tới tiêu đề, vùng cuộn vừa dựng lại đã ở đầu.
      target.focus({ preventScroll: true });
  }, [roomStatus, questionIndex, answeredCurrent, outcomeShown]);

  useEffect(() => {
    setToken(getParticipantToken(sid));
    setRoom(getRoomInfo(sid));
    setReady(true);
  }, [sid]);

  const putState = useCallback((next: ParticipantStateView) => {
    stateRef.current = next;
    setState(next);
  }, []);
  /**
   * Áp một trạng thái máy chủ trả về (GET trạng thái, PATCH nhân vật, PUT đáp án). Bản có serverTime cũ hơn bản đang
   * hiển thị thì bỏ, kể cả so với tín hiệu đã áp (ADR-0003 mục 2, ADR-0016). `timing` chỉ truyền với GET: độ lệch
   * đồng hồ đo theo điểm giữa lúc gửi và lúc nhận (NFR-09).
   */
  const applyServerState = useCallback(
    (
      next: ParticipantStateView,
      timing?: { sentAt: number; receivedAt: number },
    ) => {
      const serverTime = Date.parse(next.serverTime);
      if (serverTime < latestServerTime.current) return false;
      latestServerTime.current = serverTime;
      // Đồng hồ vẽ theo `now` của nhịp 250 ms gần nhất: đặt lại ngay để câu vừa nhận không hiện dư gần một giây.
      setNow(timing ? timing.receivedAt : performance.now());
      if (timing)
        setClockOffset(serverTime - (timing.sentAt + timing.receivedAt) / 2);
      putState(next);
      setError('');
      return true;
    },
    [putState],
  );
  const refresh = useCallback(async () => {
    const version = mutationVersion.current;
    const current = getParticipantToken(sid);
    if (!current) throw new Error(tr(bLivePlayer, 'room.noTicketError'));
    const sentAt = performance.now();
    const next = await liveApi.me(sid, current);
    const receivedAt = performance.now();
    if (version !== mutationVersion.current) {
      droppedRefresh.current = true;
      return;
    }
    applyServerState(next, { sentAt, receivedAt });
  }, [sid, applyServerState]);
  /** Gọi khi một thao tác ghi xong: lượt GET nào bị bỏ trong lúc đó thì đồng bộ lại ở nền để không kẹt bản cũ. */
  const resyncIfDropped = useCallback(() => {
    if (!droppedRefresh.current) return;
    droppedRefresh.current = false;
    void refresh().catch(() => undefined);
  }, [refresh]);

  /**
   * Tín hiệu cả phòng kèm trạng thái chung (câu vừa mở, phiên kết thúc): đổi màn ngay tại đây, không chờ một lượt
   * REST; hook chỉ đối chiếu lại ở nền (ADR-0016). Không áp được thì gọi lại REST như trước.
   */
  const onSignal = useCallback(
    (signal: LiveSignal): SignalHandling => {
      // Riêng người này bị loại hoặc tự rời ở tab khác: không có ai khác cùng gọi, hỏi lại ngay.
      if (signal.reason === 'participant.left') return 'refresh-now';
      const current = stateRef.current;
      if (!signal.state || !current) return 'refresh';
      const at = Date.parse(signal.serverTime);
      // Bản đang hiển thị do máy chủ dựng sau tín hiệu này nên đã gồm thay đổi đó.
      if (at < latestServerTime.current) return 'handled';
      const next = applySignalToParticipant(current, signal);
      if (!next) return 'refresh';
      latestServerTime.current = at;
      if (next !== current) {
        setNow(performance.now());
        putState(next);
        setError('');
      }
      // Phiên đã kết thúc: bảng xếp hạng và kết quả tải ngay ở dưới, không còn gì để đối chiếu.
      return next.status === 'ENDED' ? 'handled' : 'reconcile';
    },
    [putState],
  );

  const handleSyncError = useCallback((failure: unknown) => {
    setError(liveErrorText(failure, tr(bLivePlayer, 'room.lostConnection')));
  }, []);

  const { connected, markFresh } = useLiveSync(
    sid,
    token,
    refresh,
    handleSyncError,
    ready && !!token && !state?.kicked && state?.status !== 'ENDED',
    onSignal,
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
      setBoard(
        await retryTransient(() => liveApi.leaderboard(sid, current), {
          delays: RESULT_RETRY_DELAYS_MS,
        }),
      );
      setBoardError('');
    } catch (e) {
      setBoardError(liveErrorText(e, tr(bLivePlayer, 'room.boardFailed')));
    }
  }, [sid]);
  const loadMyResult = useCallback(async () => {
    const current = getParticipantToken(sid);
    if (!current) return;
    try {
      setMyResult(
        await retryTransient(() => liveApi.myResult(sid, current), {
          delays: RESULT_RETRY_DELAYS_MS,
        }),
      );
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
      // Phiên bắt đầu đúng lúc đang lưu: tín hiệu đã đưa màn sang câu 0 thì không quay về sảnh bằng bản cũ hơn.
      applyServerState(next);
      setEditing(false);
      toast(tr(bLivePlayer, 'room.avatarSaved'));
    } catch (e) {
      toast(liveErrorText(e, tr(bLivePlayer, 'room.avatarFailed')), 'danger');
    } finally {
      mutationVersion.current++;
      busyRef.current = false;
      setBusy(false);
      resyncIfDropped();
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
      // Máy chủ trả luôn trạng thái sau khi ghi (chế độ tự động: câu kế tiếp), không cần thêm một lượt GET (ADR-0016).
      if (result.state && applyServerState(result.state)) {
        // Trạng thái này mới hơn mọi thứ lượt đối chiếu ở nền sẽ lấy về: huỷ lượt đó, bớt một request mỗi người.
        markFresh();
      } else {
        // Không có `state` (máy chủ cũ), hoặc `state` cũ hơn bản đang hiển thị (một lượt GET hay tín hiệu chuyển câu
        // vừa về trước): đánh dấu đã trả lời nếu màn còn ở đúng câu đó rồi đồng bộ lại.
        const current = stateRef.current;
        if (current?.question?.index === index)
          putState({
            ...current,
            myChoice: result.choice,
            myResponse: result.response ?? null,
            participant: { ...current.participant, answeredCurrent: true },
          });
        const synced = refresh().catch(() =>
          setError(tr(bLivePlayer, 'room.answerReceived')),
        );
        if (!result.state) await synced;
      }
    } catch (e) {
      await refresh().catch(() =>
        setError(tr(bLivePlayer, 'room.answerUnconfirmed')),
      );
      toast(liveErrorText(e, tr(bLivePlayer, 'room.answerFailed')), 'danger');
    } finally {
      busyRef.current = false;
      setBusy(false);
      resyncIfDropped();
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
  const liveTheme = supportedLiveTheme(state.theme);
  const seconds = state.questionEndsAt
    ? Math.max(
        0,
        Math.ceil(
          (Date.parse(state.questionEndsAt) - now - clockOffset) / 1000,
        ),
      )
    : 0;
  const locked = state.participant.answeredCurrent || seconds === 0 || !!error;
  const remaining = state.questionEndsAt
    ? Math.max(0, Date.parse(state.questionEndsAt) - now - clockOffset)
    : 0;
  if (
    state.questionEndsAt &&
    questionSpan.current.deadline !== state.questionEndsAt
  )
    questionSpan.current = {
      deadline: state.questionEndsAt,
      ms: rememberQuestionSpan(
        sid,
        state.questionEndsAt,
        Math.max(remaining, 1000),
      ),
    };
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

  const retry = () =>
    void refresh().catch(() => setError(tr(bLivePlayer, 'room.connectRetry')));
  // Màn trạng thái chỉ hiện một thông báo kết nối; đang lỗi thì ẩn nội dung phòng đã cũ (SCRUM-390).
  const { notice, showBody } = roomNotice({
    error,
    connected,
    kicked: state.kicked,
    status: state.status,
  });

  // G-03 (chốt 18/12/2026): câu đang mở dùng khung riêng cao đúng một màn, không cuộn. Đồng hồ ở đầu trang, câu hỏi ở
  // phần trên, lưới lựa chọn 2×2 cao 40% màn ở phần dưới, nút gửi hoặc thông báo trạng thái ở chân trang.
  if (
    state.status === 'RUNNING' &&
    !state.kicked &&
    !state.participant.finished &&
    state.question
  ) {
    const question = state.question;
    const title = room?.title ?? t('room.title');
    const count = t('room.questionOf', {
      n: question.index + 1,
      total: state.questionCount,
    });
    const response = state.myResponse;
    const initial =
      response && 'choices' in response
        ? response.choices
        : response && 'choice' in response
          ? [response.choice]
          : state.myChoice !== null && state.myChoice !== undefined
            ? [state.myChoice]
            : [];
    const status =
      outcome && outcomeText ? (
        <OutcomePanel
          headingRef={outcomeRef}
          outcome={outcome}
          title={outcomeText.title}
          answer={outcomeText.answer}
          note={outcomeText.note}
          waitText={t('outcome.waitNext')}
        />
      ) : state.participant.answeredCurrent ? (
        <>
          <Ic i={Check} size={22} className={styles.footIcon} />
          <span ref={recordedRef} tabIndex={-1}>
            {t('room.answerRecorded')}
          </span>
        </>
      ) : seconds === 0 ? (
        <>
          <Ic i={TimerOff} size={22} className={styles.timerOutIcon} />
          <span>{t('room.timeUpLocked')}</span>
        </>
      ) : undefined;
    return (
      <StageFrame compact={mobile} liveTheme={liveTheme}>
        <StageHeader compact={mobile} title={title} role="guest">
          {mobile ? (
            <>
              <StatusBadge kind="live-running" />
              <SoundControl player={sound.player} state={sound.state} compact />
            </>
          ) : (
            <>
              <span className={styles.qCount}>{count}</span>
              <QuestionTimer seconds={seconds} />
              <SoundControl player={sound.player} state={sound.state} compact />
            </>
          )}
        </StageHeader>
        <TimeBar
          remaining={remaining}
          total={questionSpan.current.ms}
          label={t('answer.timeBar')}
        />
        {error ? (
          <div
            role="alert"
            className={`${styles.stageNotice} ${styles.stageNoticeError}`}
          >
            <Ic i={TriangleAlert} size={18} />
            <span>{error}</span>
            <Button variant="ghost" size="sm" disabled={busy} onClick={retry}>
              {t('reconnect')}
            </Button>
          </div>
        ) : (
          !connected && (
            <div role="status" className={styles.stageNotice}>
              <Ic i={WifiOff} size={18} />
              <span>{t('room.fallbackSync')}</span>
              <Button variant="ghost" size="sm" onClick={retry}>
                {t('reconnect')}
              </Button>
            </div>
          )
        )}
        <p role="status" className="sr-only">
          {announcement}
        </p>
        <QuestionImageSurroundings
          value={{
            reload: refresh,
            timer: <QuestionTimer seconds={seconds} />,
          }}
        >
          <LiveAnswerEditor
            key={`${sid}-${question.index}`}
            question={question}
            heading={
              <h1 ref={questionRef} tabIndex={-1} className={styles.qText}>
                {question.text}
              </h1>
            }
            before={
              mobile ? (
                <div className={styles.qMeta}>
                  <span className={styles.qCount}>{count}</span>
                  <QuestionTimer seconds={seconds} />
                </div>
              ) : undefined
            }
            initial={initial}
            locked={locked}
            busy={busy}
            status={status}
            compact={mobile}
            onSubmit={(value) => void answer(value)}
          />
        </QuestionImageSurroundings>
      </StageFrame>
    );
  }

  return (
    <GuestShell
      liveTheme={liveTheme}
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
        {notice === 'fallback' && (
          <p role="status" className={styles.statusNoticeText}>
            {t('room.fallbackSync')}
          </p>
        )}
        {notice === 'error' && (
          <div role="alert" className={styles.statusNotice}>
            <IllOffline size={120} />
            <p className={styles.statusNoticeText}>{error}</p>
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
        {!showBody ? null : state.kicked ? (
          <>
            <IllSchoolBag size={120} />
            <h1 className={styles.statusTitle}>{t('room.kickedTitle')}</h1>
            <p className={styles.statusNoticeText}>{t('room.kickedText')}</p>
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
            <p className={styles.statusNoticeText}>{t('room.waitText')}</p>
            <p className={styles.inRoom}>
              <span>{t('room.inRoom')}</span>
              <AvatarFace avatar={avatar} size={28} />
              <strong>{state.participant.name}</strong>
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
                <p className={styles.statusNoticeText} role="status">
                  {t('room.finishedWait')}
                </p>
                <p className={styles.statusNoticeText}>
                  {t('room.resultsHidden')}
                </p>
              </>
            ) : (
              <>
                {/* Câu đang mở dùng khung G-03 ở trên; tới đây là lúc chờ câu tiếp theo. */}
                <h1 className={styles.statusTitle}>
                  {t('room.questionOf', {
                    n: state.participant.currentIndex + 1,
                    total: state.questionCount,
                  })}
                </h1>
                <IllCeilingFan size={88} />
                <p>{t('room.waitingNext')}</p>
              </>
            )}
          </>
        ) : (
          <>
            <IllCertificate size={120} />
            <h1 ref={endedRef} tabIndex={-1} className={styles.statusTitle}>
              {t('room.endedTitle')}
            </h1>
            <p className={styles.statusNoticeText}>
              {t('room.thanks', { name: state.participant.name })}
            </p>
            {board ? (
              <FinalResult
                board={board}
                questionCount={state.questionCount}
                result={myResult}
                resultError={myResultError}
                onRetryResult={loadMyResult}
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
  onRetryResult: () => Promise<void>;
}) {
  const t = useT(bLivePlayer);
  const ti = useT(eQuestionImage);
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
          <QuestionImageSurroundings value={{ reload: onRetryResult }}>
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
                  {item.image && (
                    <div style={{ margin: '8px 0' }}>
                      <QuestionThumb
                        image={item.image}
                        title={ti('questionTitle', { n: item.index + 1 })}
                        label={ti('zoomQuestion')}
                        width={148}
                        height={86}
                      />
                    </div>
                  )}
                  {item.explanation && (
                    <div className="cap" style={{ color: 'var(--primary)' }}>
                      {t('result.explanation', { text: item.explanation })}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </QuestionImageSurroundings>
        </Card>
      ) : resultError ? (
        <div role="alert" style={{ width: '100%' }}>
          <p>{resultError}</p>
          <Button
            onClick={() => void onRetryResult()}
            className={styles.endAction}
          >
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
 * G-04 sau khi câu khoá ở chế độ giáo viên chuyển câu: Đúng hoặc Sai và đáp án đúng; không điểm, không hạng. Nằm ở
 * chân trang màn câu hỏi, thay chỗ nút gửi (lưới lựa chọn vẫn hiện ô đã chọn).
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
      className={styles.outcome}
    >
      <span
        aria-hidden
        className={styles.outcomeMark}
        style={{ background, color }}
      >
        <Ic
          i={tone === 'right' ? Check : tone === 'wrong' ? X : Minus}
          size={24}
        />
      </span>
      <h2
        ref={headingRef}
        tabIndex={-1}
        className={styles.outcomeTitle}
        style={{ color }}
      >
        {title}
      </h2>
      {note && <p>{note}</p>}
      {answer && <p>{answer}</p>}
      <p className="muted">{waitText}</p>
    </div>
  );
}

/**
 * Tổng thời gian của câu để vẽ thanh thời gian. Trạng thái của khách không có thời lượng câu, nên lấy thời gian còn
 * lại lúc thấy câu lần đầu và nhớ theo hạn câu trong sessionStorage: tải lại trang giữa câu thanh vẫn đúng tỉ lệ.
 */
function rememberQuestionSpan(
  sessionId: string,
  deadline: string,
  firstSeenMs: number,
): number {
  const key = `aq-live-span-${sessionId}`;
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? 'null') as {
      deadline?: string;
      ms?: number;
    } | null;
    if (saved?.deadline === deadline && typeof saved.ms === 'number')
      return Math.max(saved.ms, firstSeenMs);
    sessionStorage.setItem(key, JSON.stringify({ deadline, ms: firstSeenMs }));
  } catch {
    // Trình duyệt chặn sessionStorage: dùng thời gian còn lại lúc thấy câu.
  }
  return firstSeenMs;
}
