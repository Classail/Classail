'use client';

import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AnyQuestionForPlayer,
  LiveForm,
  LiveHostView,
  LiveSignal,
  ParticipantView,
  LiveQuestionResults,
  ClassMemberView,
  LeaderboardView,
  UpdateLiveRequest,
} from '@classail/contracts';
import { useParams, useSearchParams } from '@classail/web-core/router';
import { HostShell } from '../../shells';
import {
  AvatarFace,
  Button,
  Ic,
  IllBoatAshore,
  RankMark,
  toast,
} from '@classail/ui';
import { Dialog } from '@classail/ui';
import {
  ArrowRight,
  Flag,
  TriangleAlert,
  UserX,
  Users,
  WifiOff,
} from 'lucide-react';
import { P } from '../../routes';
import {
  AnswerGrid,
  QuestionBelow,
  QuestionTop,
  TimeBar,
  answerOptions,
  isChoiceQuestion,
  useLiveSync,
} from './common';
import { QuestionImageSurroundings } from '@/components/QuestionImage';
import {
  isBoardHidden,
  liveApi,
  liveErrorText,
  RESULT_RETRY_DELAYS_MS,
  saveBoardHidden,
} from './api';
import { ApiError, retryTransient } from '@classail/web-core/api';
import { HostChoice } from '@classail/ui';
import styles from './live.module.css';
import { common, tr, useT } from '@classail/web-core/i18n';
import { bLiveHost } from '@/lib/i18n/messages/b-live-host';
import { supportedLiveTheme } from '@/lib/liveTheme';
import { useSoundPlayer } from '@/lib/sound/useSound';
import { HOST_SOUNDS, secondsUntil, useHostLiveSounds } from './liveSounds';
import { nextRetryDelay } from './outcome';
import {
  hostNeedsRefreshAfterWrite,
  mergeHostView,
  routeHostSignal,
  type DeferredHostSignals,
  type SignalHandling,
} from './signalState';
import { SoundControl } from './SoundControl';
import { useSettingsQueue, withSettingsDraft } from './useSettingsQueue';
import { HostLobby } from './HostLobby';
import { useIsMobile, useMediaQuery } from '../../lib/useIsMobile';
import { useFitText } from './useFitText';
import { usePageName } from '@/lib/pageTitle';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function RealHostLive() {
  const { sid = '' } = useParams();
  const [sp] = useSearchParams();
  const rawTid = sp.get('tournamentId');
  const tournamentId = rawTid && UUID_RE.test(rawTid) ? rawTid : null;
  const t = useT(bLiveHost);
  const tc = useT(common);
  /** Bản máy chủ trả về; `session` bên dưới là bản này kèm cài đặt đang lưu. */
  const [savedSession, setSession] = useState<LiveHostView | null>(null);
  usePageName(savedSession?.title);
  /** Bản mới nhất của `savedSession`, đọc được ngay trong callback của socket (không chờ lượt vẽ lại). */
  const sessionRef = useRef<LiveHostView | null>(null);
  const [people, setPeople] = useState<ParticipantView[]>([]);
  /** Số thứ tự lượt tải danh sách người: lượt cũ về sau lượt mới thì bỏ (danh sách không có serverTime để so). */
  const peopleRequest = useRef(0);
  /** Đã có danh sách người lần đầu chưa (xem refresh). */
  const peopleLoaded = useRef(false);
  /** Tới 1000px sảnh chờ xếp một cột và cuộn cả trang; rộng hơn thì sảnh chờ vừa một màn (SCRUM-407). */
  const narrow = useIsMobile(1001);
  // Máy cầm tay: hẹp dưới 768px (DESIGN.md §5) hoặc thấp dưới 500px (điện thoại xoay ngang). Người cầm máy cuộn được
  // nên không co chữ như màn chiếu: câu hỏi và đáp án dài thì cột câu hỏi cuộn dọc (`handheld`). Điện thoại cầm dọc
  // còn xếp đầu trang và chân trang thành hai hàng (`stacked`); các ngưỡng này trùng với media query trong
  // live.module.css.
  const phone = useMediaQuery('(max-width: 767.98px)');
  const short = useMediaQuery('(max-height: 499.98px)');
  const handheld = phone || short;
  const [results, setResults] = useState<LiveQuestionResults | null>(null);
  const [reviewingAnswers, setReviewingAnswers] = useState(false);
  const [showResponses, setShowResponses] = useState(false);
  /** T-06: cột "Người tham gia" bên phải màn câu hỏi (chế độ giáo viên chuyển câu); mặc định đóng để lưới rộng hết. */
  const [peopleOpen, setPeopleOpen] = useState(false);
  const peopleOpenRef = useRef(false);
  useEffect(() => {
    peopleOpenRef.current = peopleOpen;
  }, [peopleOpen]);
  useEffect(() => {
    setShowResponses(false);
    setReviewingAnswers(false);
  }, [results?.index]);
  const [roster, setRoster] = useState<ClassMemberView[]>([]);
  const [selectedStudents, setSelectedStudents] = useState<
    Record<string, string>
  >({});
  const [rosterError, setRosterError] = useState('');
  const [kickCandidate, setKickCandidate] = useState<ParticipantView | null>(
    null,
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [clockOffset, setClockOffset] = useState(0);
  const latestServerTime = useRef(0);
  const expiredDeadline = useRef('');
  /** Số lần đã gọi lại sau mốc hết giờ của câu `deadline` vì máy chủ chưa khoá câu (lệch đồng hồ). */
  const lockRetry = useRef({ deadline: '', count: 0 });
  /** Số thao tác ghi của tab này đang chạy (nút điều khiển và lưu cài đặt sảnh); xem onSignal. */
  const writing = useRef(0);
  /**
   * Tín hiệu tới trong lúc một thao tác ghi của tab này đang chạy: `viewAt` là serverTime lớn nhất của các tín hiệu
   * mà host view phủ hết, `people` là có tín hiệu đổi danh sách người.
   */
  const pendingSignals = useRef<DeferredHostSignals>({
    viewAt: 0,
    people: false,
  });
  /** serverTime của host view mới nhất nhận từ response của chính một thao tác ghi (dựng sau tín hiệu của thao tác đó). */
  const ownViewAt = useRef(0);
  const [accessError, setAccessError] = useState<number | null>(null);
  /** Công tắc bảng xếp hạng trên màn chiếu: chỉ ở trình duyệt này, mặc định hiện (xem saveBoardHidden). */
  const [boardHidden, setBoardHidden] = useState(false);
  const [board, setBoard] = useState<LeaderboardView | null>(null);
  const [boardError, setBoardError] = useState('');
  const [boardAttempt, setBoardAttempt] = useState(0);
  useEffect(() => setBoardHidden(isBoardHidden(sid)), [sid]);
  const stopPolling = useRef(false);

  const handleError = useCallback((failure: unknown) => {
    if (
      failure instanceof ApiError &&
      [401, 403, 404].includes(failure.status) &&
      !['NOT_IN_CLASS_ROSTER', 'PARTICIPANT_NOT_FOUND'].includes(failure.code)
    ) {
      stopPolling.current = true;
      setAccessError(failure.status);
      sessionRef.current = null;
      setSession(null);
      peopleLoaded.current = false;
      setPeople([]);
    }
    setError(liveErrorText(failure, tr(bLiveHost, 'error.connect')));
  }, []);
  const busyRef = useRef(false);
  const [confirmation, setConfirmation] = useState<
    { kind: 'next'; fromIndex: number } | { kind: 'end' } | null
  >(null);

  const putSession = useCallback((next: LiveHostView) => {
    sessionRef.current = next;
    setSession(next);
  }, []);
  /**
   * Áp một LiveHostView máy chủ trả về, từ GET lẫn từ response của thao tác ghi (start, next, end, cài đặt). Bản có
   * serverTime cũ hơn bản đang hiển thị thì bỏ (ADR-0003 mục 2). `timing` chỉ truyền với GET: độ lệch đồng hồ đo
   * quanh đúng request đó, không gộp thời gian của request khác (NFR-09).
   */
  const applyHostView = useCallback(
    (next: LiveHostView, timing?: { sentAt: number; receivedAt: number }) => {
      const serverTime = Date.parse(next.serverTime);
      if (serverTime < latestServerTime.current) return false;
      latestServerTime.current = serverTime;
      // Số đã trả lời không nhảy lùi khi một GET đếm trước các tín hiệu vừa áp về sau (mergeHostView).
      putSession(mergeHostView(sessionRef.current, next));
      if (timing)
        setClockOffset(serverTime - (timing.sentAt + timing.receivedAt) / 2);
      return true;
    },
    [putSession],
  );
  /** Thống kê của câu đang mở chỉ đọc được khi câu đã khoá theo giờ máy chủ (RB-16); câu còn mở thì bỏ bản cũ. */
  const loadResults = useCallback(
    async (view: LiveHostView) => {
      if (
        view.currentIndex !== null &&
        view.questionEndsAt &&
        Date.parse(view.serverTime) >= Date.parse(view.questionEndsAt)
      )
        setResults(await liveApi.questionResults(sid, view.currentIndex));
      else if (view.advanceMode !== 'AUTO') setResults(null);
    },
    [sid],
  );
  const refreshPeople = useCallback(async () => {
    const request = ++peopleRequest.current;
    const next = await liveApi.participants(sid);
    if (request === peopleRequest.current) setPeople(next);
  }, [sid]);
  const refresh = useCallback(async () => {
    if (stopPolling.current) return;
    if (!peopleLoaded.current) {
      // Lần tải đầu: áp phiên và danh sách người trong cùng một lượt vẽ. Áp phiên trước thì màn có một nhịp "0 người"
      // (nút Bắt đầu khoá, và bước 0 → N bị coi là có người vừa vào nên phát tiếng join).
      const request = ++peopleRequest.current;
      const sentAt = performance.now();
      // Mốc nhận lấy ngay khi GET host về: độ lệch đồng hồ chỉ đo quanh request đó, như các lượt sau.
      const [[nextSession, receivedAt], nextPeople] = await Promise.all([
        liveApi.host(sid).then((view) => [view, performance.now()] as const),
        liveApi.participants(sid),
      ]);
      // Chưa có danh sách nào thì nhận luôn danh sách của lượt về trước; lượt mới hơn về sau vẫn ghi đè, lượt cũ
      // về sau khi đã có danh sách thì bỏ.
      if (request === peopleRequest.current || !peopleLoaded.current)
        setPeople(nextPeople);
      peopleLoaded.current = true;
      if (applyHostView(nextSession, { sentAt, receivedAt }))
        await loadResults(nextSession);
      setError('');
      return;
    }
    // Các lần sau: danh sách người (nặng hơn) tải song song nhưng không giữ chân màn chính, host view về trước thì
    // hiện trước.
    const peopleTask = refreshPeople();
    peopleTask.catch(() => undefined);
    const sentAt = performance.now();
    const nextSession = await liveApi.host(sid);
    const receivedAt = performance.now();
    if (applyHostView(nextSession, { sentAt, receivedAt }))
      await loadResults(nextSession);
    await peopleTask;
    setError('');
  }, [sid, applyHostView, loadResults, refreshPeople]);
  /**
   * Một thao tác ghi của tab này vừa xong. Khi không còn thao tác nào chạy: tín hiệu đã gác lại trong lúc đó mà bản
   * đang hiển thị chưa phủ (đổi danh sách người, hoặc mới hơn host view vừa áp) thì giờ mới đồng bộ.
   */
  const settleWrite = useCallback(() => {
    writing.current = Math.max(0, writing.current - 1);
    if (writing.current > 0) return;
    const pending = pendingSignals.current;
    pendingSignals.current = { viewAt: 0, people: false };
    if (hostNeedsRefreshAfterWrite(pending, latestServerTime.current))
      void refresh().catch(handleError);
  }, [refresh, handleError]);

  /** Cài đặt sảnh chờ lưu ở nền, không dùng `busy`: khoá màn mỗi lần gạt làm mọi nút nháy. */
  const sendSettings = useCallback(
    async (patch: UpdateLiveRequest) => {
      writing.current += 1;
      try {
        // PATCH đã trả LiveHostView sau khi lưu: dùng luôn, không gọi lại hai GET cho mỗi lần gạt.
        const view = await liveApi.updateSettings(sid, patch);
        if (applyHostView(view))
          ownViewAt.current = Date.parse(view.serverTime);
        setError('');
        return true;
      } catch (e) {
        handleError(e);
        toast(liveErrorText(e, tr(bLiveHost, 'error.actionFailed')), 'danger');
        return false;
      } finally {
        settleWrite();
      }
    },
    [sid, applyHostView, handleError, settleWrite],
  );
  const {
    draft: settingsDraft,
    save: saveSettings,
    settled: settingsSettled,
  } = useSettingsQueue(sendSettings);
  const session = useMemo(
    () => savedSession && withSettingsDraft(savedSession, settingsDraft),
    [savedSession, settingsDraft],
  );

  useEffect(() => {
    stopPolling.current = false;
    setAccessError(null);
  }, [sid]);

  /** Tín hiệu tới màn chủ phiên: quyết định ở routeHostSignal (signalState.ts), ở đây chỉ áp kết quả. */
  const onSignal = useCallback(
    (signal: LiveSignal): SignalHandling => {
      const route = routeHostSignal(signal, {
        session: sessionRef.current,
        writing: writing.current > 0,
        peopleOpen: peopleOpenRef.current,
        ownViewAt: ownViewAt.current,
      });
      if (route.session) putSession(route.session);
      if (route.defer === 'people') pendingSignals.current.people = true;
      else if (route.defer === 'view')
        pendingSignals.current.viewAt = Math.max(
          pendingSignals.current.viewAt,
          Date.parse(signal.serverTime),
        );
      return route.handling;
    },
    [putSession],
  );
  const { connected } = useLiveSync(
    sid,
    undefined,
    refresh,
    handleError,
    !accessError && session?.status !== 'ENDED',
    onSignal,
  );
  useEffect(() => {
    // Tiến độ AUTO được máy chủ tính khi đọc, kể cả lúc không có tín hiệu (ADR-0003).
    if (
      !connected ||
      session?.status !== 'RUNNING' ||
      session.advanceMode !== 'AUTO'
    )
      return;
    const timer = setInterval(() => void refresh().catch(handleError), 5000);
    return () => clearInterval(timer);
  }, [connected, session?.status, session?.advanceMode, refresh, handleError]);
  useEffect(() => {
    if (
      !session?.questionEndsAt ||
      expiredDeadline.current === session.questionEndsAt
    )
      return;
    const delay =
      Math.max(
        0,
        Date.parse(session.questionEndsAt) - performance.now() - clockOffset,
      ) + 100;
    const deadline = session.questionEndsAt;
    const timeout = setTimeout(() => {
      expiredDeadline.current = deadline;
      void refresh().catch(handleError);
    }, delay);
    return () => clearTimeout(timeout);
  }, [session?.questionEndsAt, clockOffset, refresh, handleError]);
  // Lượt gọi lại ở mốc hết giờ có thể tới trước giờ máy chủ (lệch đồng hồ): máy chủ chưa khoá câu nên chưa có đáp
  // án và thống kê, mà sau hạn không còn tín hiệu nào kéo màn chiếu. Gọi lại theo serverTime của phản hồi, như màn
  // người chơi (nextRetryDelay), tới khi câu khoá, đổi câu hay hết số lần cho phép.
  const lockPending =
    session?.status === 'RUNNING' &&
    session.advanceMode === 'TEACHER' &&
    !!session.questionEndsAt &&
    expiredDeadline.current === session.questionEndsAt &&
    Date.parse(session.serverTime) < Date.parse(session.questionEndsAt);
  const sessionServerTime = session?.serverTime;
  useEffect(() => {
    const deadline = session?.questionEndsAt;
    if (!lockPending || !deadline || !sessionServerTime) return;
    if (lockRetry.current.deadline !== deadline)
      lockRetry.current = { deadline, count: 0 };
    const delay = nextRetryDelay(
      Date.parse(sessionServerTime),
      deadline,
      lockRetry.current.count,
    );
    if (delay === null) return;
    const timer = setTimeout(() => {
      lockRetry.current.count += 1;
      void refresh().catch(handleError);
    }, delay);
    return () => clearTimeout(timer);
  }, [
    lockPending,
    session?.questionEndsAt,
    sessionServerTime,
    refresh,
    handleError,
  ]);

  /** Hàng nút điều khiển: đích trả focus khi nút vừa bấm bị khoá hoặc hộp thoại xác nhận đã đóng. */
  const controlsRef = useRef<HTMLDivElement>(null);
  /**
   * Chạy một thao tác của chủ phiên dưới khoá `busy`. `after` nói cách đưa kết quả lên màn:
   * - bỏ trống: thao tác không trả trạng thái (loại người, duyệt câu trả lời, ghép sinh viên) nên tải lại.
   * - hàm: thao tác đã trả trạng thái mới (start, next, end trả LiveHostView), áp luôn, không tải lại.
   * - null: bản thân thao tác đã là tải lại (nút thử lại).
   */
  const act = useCallback(
    async <T,>(
      operation: () => Promise<T>,
      after?: ((result: T) => void) | null,
    ) => {
      if (busyRef.current) return;
      const origin = document.activeElement as HTMLElement | null;
      busyRef.current = true;
      writing.current += 1;
      setBusy(true);
      try {
        // Lưu cài đặt lỗi thì đã có thông báo; dừng để chủ phòng xem lại, không bắt đầu với cài đặt cũ.
        if (!(await settingsSettled())) return;
        const result = await operation();
        // Lượt tải danh sách người bắt đầu từ đây (refresh, hoặc refreshPeople trong applyActionView) phủ mọi tín
        // hiệu đổi danh sách đã tới trước lúc này; chỉ tín hiệu tới sau mới cần tải thêm lần nữa.
        if (after !== null) pendingSignals.current.people = false;
        if (after === undefined) await refresh();
        else after?.(result);
      } catch (e) {
        handleError(e);
        toast(liveErrorText(e, tr(bLiveHost, 'error.actionFailed')), 'danger');
      } finally {
        busyRef.current = false;
        setBusy(false);
        settleWrite();
        // Nút bị khoá trong lúc chờ nên focus rơi về body: trả về nút cũ, hoặc nút điều khiển đầu tiên còn bật.
        requestAnimationFrame(() => {
          if (
            document.activeElement &&
            document.activeElement !== document.body
          )
            return;
          const selector = 'button:not([disabled]), a[href]';
          const fallback =
            controlsRef.current?.querySelector<HTMLElement>(selector) ??
            document
              .querySelector('main')
              ?.querySelector<HTMLElement>(selector);
          (origin?.isConnected && !(origin as HTMLButtonElement).disabled
            ? origin
            : fallback
          )?.focus();
        });
      }
    },
    [refresh, handleError, settingsSettled, settleWrite],
  );
  /**
   * Áp LiveHostView mà start, next, end trả về: màn chiếu đổi ngay khi response về, không thêm hai GET. Danh sách
   * người (đã trả lời câu mới hay chưa) và thống kê tải ở nền, không giữ khoá nút.
   */
  const applyActionView = useCallback(
    (view: LiveHostView) => {
      // Danh sách người (ai đã trả lời câu mới) tải ở nền dù view có được áp hay không: act đã coi lượt tải này là
      // lượt phủ các tín hiệu đổi danh sách tới trong lúc thao tác.
      void refreshPeople().catch(handleError);
      if (!applyHostView(view)) return;
      ownViewAt.current = Date.parse(view.serverTime);
      setError('');
      void loadResults(view).catch(handleError);
    },
    [applyHostView, loadResults, refreshPeople, handleError],
  );

  // Hàm ổn định cho từng dòng người tham gia (memo): luôn gọi act của lần dựng mới nhất.
  const actRef = useRef(act);
  useEffect(() => {
    actRef.current = act;
  });
  const onRowAct = useCallback(
    (operation: () => Promise<unknown>) => void actRef.current(operation),
    [],
  );
  const onRowSelect = useCallback(
    (personId: string, accountId: string) =>
      setSelectedStudents((previous) => ({
        ...previous,
        [personId]: accountId,
      })),
    [],
  );
  /** Tài khoản sinh viên đã gắn với người tham gia nào, để khoá lựa chọn đã dùng ở dòng khác. */
  const linkedAccounts = useMemo(() => {
    const linked = new Map<string, string>();
    for (const person of people)
      if (person.studentLink?.accountId)
        linked.set(person.studentLink.accountId, person.id);
    return linked;
  }, [people]);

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
          setRosterError(liveErrorText(failure, tr(bLiveHost, 'error.roster')));
      });
    return () => {
      active = false;
    };
  }, [session?.classId, session?.status]);

  useEffect(() => {
    // T-07: bảng xếp hạng chỉ có sau khi phiên kết thúc (RB-28).
    if (session?.status !== 'ENDED') return;
    let active = true;
    setBoardError('');
    retryTransient(() => liveApi.hostLeaderboard(sid), {
      delays: RESULT_RETRY_DELAYS_MS,
    }).then(
      (next) => {
        if (active) setBoard(next);
      },
      (failure) => {
        if (active)
          setBoardError(liveErrorText(failure, tr(bLiveHost, 'board.failed')));
      },
    );
    return () => {
      active = false;
    };
  }, [sid, session?.status, boardAttempt]);

  // Âm thanh màn chiếu (SCRUM-344): nhạc và tiếng báo theo trạng thái phiên; nút bật tắt ở đầu trang.
  const sound = useSoundPlayer('host', HOST_SOUNDS);
  useHostLiveSounds(sound.player, {
    status: session?.status,
    advanceMode: session?.advanceMode,
    currentIndex: session?.currentIndex,
    questionEndsAt: session?.questionEndsAt,
    clockOffset,
    peopleCount: people.length,
    resultsIndex:
      results && results.index === session?.currentIndex ? results.index : null,
    boardShown: session?.status === 'ENDED' && !boardHidden && !!board,
  });

  if (accessError)
    return (
      <HostShell title={t('title')}>
        <div className="card-host" style={{ padding: 24 }}>
          <h1 className="h2">
            {accessError === 401
              ? t('access.signInTitle')
              : accessError === 403
                ? t('access.forbiddenTitle')
                : t('access.notFoundTitle')}
          </h1>
          <p role="alert" style={{ margin: '16px 0' }}>
            {accessError === 401 ? t('access.signInText') : error}
          </p>
          {accessError === 401 && (
            <Button to={P.login(P.host(sid))}>{t('access.signIn')}</Button>
          )}
          <Button
            variant={accessError === 401 ? 'secondary' : 'primary'}
            to={P.enter}
          >
            {t('home')}
          </Button>
        </div>
      </HostShell>
    );

  if (error && !session)
    return (
      <HostShell title={t('title')}>
        <p className="card-host" style={{ padding: 24 }}>
          {error}{' '}
          <Button onClick={() => void act(refresh, null)}>
            {tc('action.retry')}
          </Button>
          <Button variant="secondary" to={P.enter}>
            {t('home')}
          </Button>
        </p>
      </HostShell>
    );
  if (!session)
    return (
      <HostShell title={t('title')}>
        <p style={{ padding: 24 }}>{t('loading')}</p>
      </HostShell>
    );

  const question = session.currentQuestion;
  const changeBoardHidden = (hidden: boolean) => {
    setBoardHidden(hidden);
    saveBoardHidden(sid, hidden);
  };
  const statusNote = (
    <>
      {!connected && session.status !== 'ENDED' && (
        <p role="status">{t('error.fallbackSync')}</p>
      )}
      {error && (
        <div role="alert">
          <p>{error}</p>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => void act(refresh, null)}
          >
            {t('action.reconnect')}
          </Button>
        </div>
      )}
    </>
  );
  const personRows = people.map((person) => (
    <PersonRow
      key={person.id}
      sid={sid}
      person={person}
      hideAvatars={session.hideAvatars}
      status={session.status}
      kind={session.kind}
      advanceMode={session.advanceMode}
      questionCount={session.questionCount}
      form={session.form}
      busy={busy}
      blocked={!!error}
      roster={roster}
      selected={selectedStudents[person.id] ?? ''}
      linkedAccounts={linkedAccounts}
      onAct={onRowAct}
      onSelect={onRowSelect}
      onKick={setKickCandidate}
    />
  ));
  const boardToggle = (
    <label style={{ display: 'flex', gap: 10, marginTop: 16 }}>
      <input
        type="checkbox"
        checked={!boardHidden}
        onChange={(e) => changeBoardHidden(!e.target.checked)}
      />{' '}
      {t('lobby.showBoard')}
    </label>
  );

  const running = session.status === 'RUNNING';
  const teacherMode = session.advanceMode === 'TEACHER';
  // T-06: cột "Người tham gia" mở bằng nút số người ở đầu trang; chế độ tự động luôn hiện cột này.
  const peopleShown = running && (!teacherMode || peopleOpen);
  const resultsNow =
    question && results && results.index === question.index ? results : null;
  const peopleColumn = (
    <aside
      id="live-people"
      aria-labelledby="live-people-title"
      className={styles.peopleCol}
    >
      <h2 id="live-people-title">{t('people.title')}</h2>
      {rosterError && <p role="alert">{rosterError}</p>}
      {people.length === 0 && <p>{t('people.empty')}</p>}
      <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>{personRows}</ul>
      {boardToggle}
    </aside>
  );
  const openEndedTools = (current: LiveQuestionResults) =>
    current.type === 'OPEN_ENDED' && (
      <div className={styles.actions}>
        <Button variant="secondary" onClick={() => setReviewingAnswers(true)}>
          {t('stats.review')}
        </Button>
        <Button
          variant="soft"
          onClick={() => setShowResponses((previous) => !previous)}
        >
          {showResponses ? t('stats.hideOnScreen') : t('stats.showOnScreen')}
        </Button>
        {showResponses && (
          <ul style={{ width: '100%' }}>
            {current.responses
              .filter((response) => !response.hidden)
              .map((response) => (
                <li key={response.participantId}>{response.text}</li>
              ))}
          </ul>
        )}
      </div>
    );
  const distribution = (current: LiveQuestionResults) =>
    current.distribution.map((item, index) => {
      // Lựa chọn chỉ có ảnh thì nhãn rỗng: gọi theo chữ cái.
      const label = item.label || String.fromCharCode(65 + index);
      return (
        <div key={`${index}-${label}`} style={{ padding: 8 }}>
          <p>
            {label}: {item.count}
          </p>
          <meter
            aria-label={label}
            min={0}
            max={Math.max(1, current.total)}
            value={item.count}
            style={{ width: '100%' }}
          />
        </div>
      );
    });
  // Câu chọn đáp án (một, nhiều, Đúng/Sai, khảo sát): lưới 2×2 cao 40% màn, số người chọn trong từng ô và dấu tích ở
  // ô đúng khi câu đã khoá (API chỉ trả thống kê, đáp án đúng sau mốc khoá câu, RB-16). Dạng khác: danh sách mục và
  // thống kê như cũ, cuộn trong cột.
  // `key` theo câu: sang câu mới thì cột dựng lại, vùng cuộn (cột trên máy cầm tay, khung câu hỏi và ô đáp án trên
  // màn chiếu khi tràn) về đầu, ảnh đang phóng to của câu trước đóng lại.
  const questionView = question && (
    <div key={question.index} className={styles.hostCol}>
      {isChoiceQuestion(question) ? (
        <>
          <HostQuestionTitle
            question={question}
            min={handheld ? null : HOST_MIN_TEXT}
            layout={`${peopleShown}-${narrow}`}
          />
          <AnswerGrid
            label={t('stats.gridLabel')}
            options={
              question.type === 'TRUE_FALSE'
                ? [
                    {
                      key: t('running.trueKey'),
                      text: t('running.true'),
                      tone: 3,
                    },
                    {
                      key: t('running.falseKey'),
                      text: t('running.false'),
                      tone: 1,
                    },
                  ]
                : answerOptions(question)
            }
            questionNumber={question.index + 1}
            counts={resultsNow?.counts}
            countLabel={(count, key) => t('stats.choiceCount', { count, key })}
            correct={question.correctIndex}
            correctLabel={t('running.correctMark')}
            big={question.type === 'TRUE_FALSE'}
            narrow={peopleShown}
            fitMin={handheld ? undefined : HOST_MIN_TEXT}
          />
        </>
      ) : (
        <div className={styles.hostFree}>
          <h2 className={styles.qText}>{question.text}</h2>
          <QuestionBelow question={question} />
          <div
            style={{
              display: 'grid',
              gridTemplateColumns:
                'repeat(auto-fit, minmax(min(100%, 320px), 1fr))',
              gap: 20,
            }}
          >
            {('items' in question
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
          {resultsNow && (
            <section aria-label={t('stats.label')}>
              <p>{t('stats.answers', { count: resultsNow.total })}</p>
              {distribution(resultsNow)}
              {openEndedTools(resultsNow)}
            </section>
          )}
        </div>
      )}
    </div>
  );
  const done = people.filter((person) => person.finished).length;
  const autoStats = (
    <section>
      <h3>{t('stats.byQuestion')}</h3>
      <label>
        {t('stats.pickLocked')}{' '}
        <select
          aria-label={t('stats.selectLabel')}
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
            {t('stats.pick')}
          </option>
          {Array.from({ length: session.questionCount }, (_, index) => (
            <option key={index} value={index}>
              {t('stats.questionN', { n: index + 1 })}
            </option>
          ))}
        </select>
      </label>
      {results && (
        <>
          <p>
            {t('stats.questionAnswers', {
              n: results.index + 1,
              count: results.total,
            })}
          </p>
          {results.counts.map((count, index) => (
            <p key={index}>
              {String.fromCharCode(65 + index)}: {count} (
              {results.total ? Math.round((count / results.total) * 100) : 0}
              %)
            </p>
          ))}
          {distribution(results)}
          {openEndedTools(results)}
        </>
      )}
    </section>
  );
  /** Loại phòng, cách chuyển câu, thời lượng câu: "Mở · Tự động · 20 giây/câu". */
  const sessionInfo = (
    <>
      {session.kind === 'CLASS' ? t('info.classKind') : t('info.openKind')}
      {' · '}
      {session.advanceMode === 'AUTO'
        ? t('info.autoMode')
        : t('info.teacherMode')}
      {' · '}
      {t('info.perQuestion', { seconds: session.questionDuration })}
      {session.speedScoring ? ` · ${t('info.speedScoring')}` : ''}
    </>
  );
  const autoView = (
    <div className={`${styles.hostCol} ${styles.hostFree}`}>
      <h2 className="h2">{t('running.roomProgress')}</h2>
      <p className="sm muted">{sessionInfo}</p>
      <p>{t('running.autoInfo', { done, total: people.length })}</p>
      {autoStats}
    </div>
  );
  const notices = (
    <>
      {error ? (
        <div
          role="alert"
          className={`${styles.stageNotice} ${styles.stageNoticeError}`}
        >
          <Ic i={TriangleAlert} size={18} />
          <span>{error}</span>
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => void act(refresh, null)}
          >
            {t('action.reconnect')}
          </Button>
        </div>
      ) : (
        !connected && (
          <div role="status" className={styles.stageNotice}>
            <Ic i={WifiOff} size={18} />
            <span>{t('error.fallbackSync')}</span>
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => void act(refresh, null)}
            >
              {t('action.reconnect')}
            </Button>
          </div>
        )
      )}
    </>
  );
  const progressTotal = Math.max(people.length, 0);
  const progressValue = teacherMode ? session.answeredCount : done;

  const lobbyFit = session.status === 'WAITING' && !narrow;
  // Điện thoại cầm dọc, màn đang chạy: đầu trang hai hàng, đồng hồ và nút loa lên hàng tên quiz (HostShell `lead`).
  const stacked = running && phone && !short;
  const hostClock = (
    <HostClock endsAt={session.questionEndsAt} clockOffset={clockOffset} />
  );
  const questionOf = t('running.questionOf', {
    n: (session.currentIndex ?? 0) + 1,
    total: session.questionCount,
  });
  // Màn đang chạy dưới 1001px: bỏ thanh âm lượng và chữ của nút loa cho tên quiz có chỗ; khi trình duyệt còn chặn âm
  // thanh thì chỉ một nút biểu tượng mở khoá. Màn kết thúc giữ đủ.
  const soundControl = (
    <SoundControl
      player={sound.player}
      state={sound.state}
      volume={!(running && narrow)}
      compact={running && narrow}
      tight={running && narrow}
    />
  );

  return (
    <HostShell
      title={session.title}
      liveTheme={supportedLiveTheme(session.theme)}
      fit={running || lobbyFit}
      clipTitle={running}
      right={
        running && teacherMode ? (
          <button
            type="button"
            className={styles.peopleToggle}
            aria-expanded={peopleOpen}
            aria-controls={peopleOpen ? 'live-people' : undefined}
            aria-label={t('people.toggle', { count: people.length })}
            onClick={() => {
              const open = !peopleOpenRef.current;
              // Đặt ref ngay: tín hiệu tới trước lượt vẽ kế tiếp phải thấy đúng trạng thái cột.
              peopleOpenRef.current = open;
              setPeopleOpen(open);
              // Cột đóng thì answer.received không tải lại danh sách (onSignal): mở ra phải tải, nếu không từng
              // dòng vẫn hiện "Chưa trả lời" của lúc mở câu.
              if (open) void refreshPeople().catch(handleError);
            }}
          >
            <Ic i={Users} size={20} />
            {t('peopleCount', { count: people.length })}
          </button>
        ) : running ? (
          <span
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
          >
            <Ic i={Users} size={20} />
            {t('peopleCount', { count: people.length })}
          </span>
        ) : (
          t('peopleCount', { count: people.length })
        )
      }
      lead={
        stacked ? (
          <>
            {teacherMode && hostClock}
            {soundControl}
          </>
        ) : undefined
      }
      tools={
        // Sảnh: nút âm thanh nằm ở cột cài đặt (RB-132), không lặp ở đầu trang.
        session.status === 'WAITING' ? undefined : (
          <>
            {running && teacherMode && (
              <>
                <span aria-hidden="true" className={styles.headDivider} />
                {stacked ? (
                  // Điện thoại cầm dọc: chỉ "3 / 10" để hàng hai vừa 320px ở mọi ngôn ngữ; tên đọc được vẫn đủ chữ.
                  <span
                    className={styles.qCount}
                    style={{ fontSize: 17 }}
                    aria-label={questionOf}
                  >
                    <span aria-hidden="true">
                      {(session.currentIndex ?? 0) + 1} /{' '}
                      {session.questionCount}
                    </span>
                  </span>
                ) : (
                  <span className={styles.qCount} style={{ fontSize: 17 }}>
                    {questionOf}
                  </span>
                )}
                {!stacked && hostClock}
              </>
            )}
            {!stacked && soundControl}
          </>
        )
      }
      banner={
        running ? (
          <>
            {teacherMode && (
              <HostTimeBar
                startedAt={session.questionStartedAt}
                endsAt={session.questionEndsAt}
                clockOffset={clockOffset}
              />
            )}
            {notices}
          </>
        ) : undefined
      }
      footer={
        <div
          ref={controlsRef}
          className={`${styles.hostFoot} ${styles.hostControls} ${running ? styles.hostRunning : ''}`}
          style={running ? undefined : { justifyContent: 'flex-end' }}
        >
          {running && (
            <div className={styles.hostProgress}>
              <span className={styles.answeredCount}>
                <b>{progressValue}</b>
                <span className="muted">
                  {teacherMode
                    ? t('running.answeredTail', { total: progressTotal })
                    : t('running.doneTail', { total: progressTotal })}
                </span>
              </span>
              <div
                className={`bar ${styles.hostBar} ${teacherMode ? '' : styles.hostBarAuto}`}
                aria-hidden="true"
              >
                <span
                  style={{
                    width: `${progressTotal ? Math.round((progressValue / progressTotal) * 100) : 0}%`,
                    background: teacherMode
                      ? 'var(--primary)'
                      : 'var(--choice-d)',
                  }}
                />
              </div>
            </div>
          )}
          {session.status === 'WAITING' && (
            <Button
              className={styles.hostStart}
              disabled={busy || !!error || people.length === 0}
              onClick={() =>
                void act(() => liveApi.start(sid), applyActionView)
              }
            >
              {t('action.start')}
            </Button>
          )}
          {running && (
            <Button
              variant="secondary"
              size={teacherMode ? 'md' : 'lg'}
              icon={Flag}
              className={teacherMode ? styles.hostEndRun : styles.hostWide}
              disabled={busy || !!error}
              onClick={() => setConfirmation({ kind: 'end' })}
            >
              {t('action.end')}
            </Button>
          )}
          {running && teacherMode && (
            <Button
              size="lg"
              className={styles.hostWide}
              disabled={busy || !!error || session.currentIndex === null}
              onClick={() => {
                const index = session.currentIndex;
                if (index === null) return;
                if (secondsUntil(session.questionEndsAt, clockOffset) > 0)
                  setConfirmation({ kind: 'next', fromIndex: index });
                else void act(() => liveApi.next(sid, index), applyActionView);
              }}
            >
              {t('action.next')}
              <Ic i={ArrowRight} size={18} />
            </Button>
          )}
          {session.status === 'WAITING' && (
            <Button
              variant="quiet"
              className={styles.hostEnd}
              disabled={busy || !!error}
              onClick={() => setConfirmation({ kind: 'end' })}
            >
              {t('action.end')}
            </Button>
          )}
        </div>
      }
    >
      {session.status === 'WAITING' ? (
        <HostLobby
          sid={sid}
          fit={lobbyFit}
          session={session}
          peopleCount={people.length}
          people={<ul className={styles.lobbyPeople}>{personRows}</ul>}
          busy={busy}
          blocked={!!error}
          onSave={saveSettings}
          boardHidden={boardHidden}
          onBoardHidden={changeBoardHidden}
          sound={sound}
          status={statusNote}
        />
      ) : running ? (
        <div
          className={`${styles.hostStage} ${peopleShown ? styles.withPeople : ''} ${teacherMode ? '' : styles.autoStage}`}
        >
          {teacherMode ? (
            <QuestionImageSurroundings
              value={{
                reload: refresh,
                timer: (
                  <HostClock
                    endsAt={session.questionEndsAt}
                    clockOffset={clockOffset}
                  />
                ),
              }}
            >
              {questionView}
            </QuestionImageSurroundings>
          ) : (
            autoView
          )}
          {peopleShown && peopleColumn}
        </div>
      ) : (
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
            <div className={styles.endedHead}>
              <p className="sm">{sessionInfo}</p>
              <IllBoatAshore size={150} />
              <h2 className={styles.statusTitle}>{t('ended.title')}</h2>
              <p>{t('ended.joined', { count: people.length })}</p>
              {boardToggle}
            </div>
            {boardHidden ? (
              <p style={{ marginTop: 16 }}>{t('board.hidden')}</p>
            ) : board ? (
              <HostLeaderboard board={board} />
            ) : boardError ? (
              <div role="alert" style={{ marginTop: 16 }}>
                <p>{boardError}</p>
                <Button
                  variant="secondary"
                  onClick={() => setBoardAttempt((n) => n + 1)}
                >
                  {tc('action.retry')}
                </Button>
              </div>
            ) : (
              <p role="status" style={{ marginTop: 16 }}>
                {t('board.loading')}
              </p>
            )}
            <div
              className={styles.actions}
              style={{ marginTop: 24, justifyContent: 'center' }}
            >
              {tournamentId ? (
                <>
                  <Button to={P.tournament(tournamentId)}>
                    {t('backToTournament')}
                  </Button>
                  <Button variant="secondary" to={P.report(`live_${sid}`)}>
                    {t('action.viewReport')}
                  </Button>
                </>
              ) : (
                <>
                  <Button to={P.report(`live_${sid}`)}>
                    {t('action.viewReport')}
                  </Button>
                  <Button variant="secondary" to={P.enter}>
                    {t('home')}
                  </Button>
                </>
              )}
            </div>
            {statusNote}
          </section>
          <section className="card-host" style={{ padding: 24 }}>
            {session.advanceMode === 'AUTO' && autoStats}
            <h2 className="h3">{t('people.title')}</h2>
            {rosterError && <p role="alert">{rosterError}</p>}
            {people.length === 0 && <p>{t('people.empty')}</p>}
            <ul style={{ listStyle: 'none', padding: 0 }}>{personRows}</ul>
          </section>
        </div>
      )}
      {reviewingAnswers && results && (
        <div style={{ color: 'var(--ink)' }}>
          <Dialog
            title={t('moderate.title')}
            onClose={() => setReviewingAnswers(false)}
          >
            {results.responses.map((response) => (
              <div key={response.participantId}>
                <p>{response.text}</p>
                <Button
                  variant="secondary"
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
                  {response.hidden ? t('moderate.show') : t('moderate.hide')}
                </Button>
              </div>
            ))}
          </Dialog>
        </div>
      )}
      {kickCandidate && session.status === 'WAITING' && (
        <div style={{ color: 'var(--ink)' }}>
          <Dialog
            title={t('kick.title')}
            onClose={busy ? undefined : () => setKickCandidate(null)}
            actions={
              <>
                <Button
                  variant="ghost"
                  disabled={busy}
                  onClick={() => setKickCandidate(null)}
                >
                  {t('cancel')}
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
                  {t('kick.confirm')}
                </Button>
              </>
            }
          >
            {t('kick.body', { name: kickCandidate.name })}
          </Dialog>
        </div>
      )}
      {confirmation && (
        <div style={{ color: 'var(--ink)' }}>
          <Dialog
            title={
              confirmation.kind === 'next'
                ? t('confirm.nextTitle')
                : t('confirm.endTitle')
            }
            onClose={busy ? undefined : () => setConfirmation(null)}
            actions={
              <>
                <Button
                  variant="ghost"
                  disabled={busy}
                  onClick={() => setConfirmation(null)}
                >
                  {t('cancel')}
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
                        toast(tr(bLiveHost, 'error.questionChanged'));
                        return;
                      }
                      void act(
                        () => liveApi.next(sid, pending.fromIndex),
                        applyActionView,
                      );
                    } else void act(() => liveApi.end(sid), applyActionView);
                  }}
                >
                  {confirmation.kind === 'next'
                    ? t('action.next')
                    : t('action.end')}
                </Button>
              </>
            }
          >
            {confirmation.kind === 'next'
              ? t('confirm.nextBody', {
                  count: Math.max(0, people.length - session.answeredCount),
                })
              : t('confirm.endBody')}
          </Dialog>
        </div>
      )}
    </HostShell>
  );
}

/** T-07: bảng xếp hạng toàn bộ người tham gia trên màn chiếu; đồng điểm đồng hạng, không có email (RB-28, RB-29). */
function HostLeaderboard({ board }: { board: LeaderboardView }) {
  const t = useT(bLiveHost);
  return (
    <section aria-labelledby="host-board-title" style={{ marginTop: 16 }}>
      <h3 id="host-board-title" className="h3">
        {t('board.title')}
      </h3>
      {/* Màn hẹp thì bảng cuộn ngang trong khung này; tabIndex để cuộn được bằng bàn phím. */}
      <div
        style={{ overflowX: 'auto' }}
        tabIndex={0}
        role="region"
        aria-labelledby="host-board-title"
      >
        <table className="table" aria-label={t('board.tableLabel')}>
          <thead>
            <tr>
              <th>{t('board.rank')}</th>
              <th>{t('board.player')}</th>
              <th>{t('board.score')}</th>
            </tr>
          </thead>
          <tbody>
            {board.rows.map((row) => (
              <tr key={row.participantId}>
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
                    {/* Máy chủ trả avatar null khi giảng viên ẩn nhân vật (RB-42). */}
                    {row.avatar && (
                      <AvatarFace
                        avatar={
                          row.avatar as Parameters<
                            typeof AvatarFace
                          >[0]['avatar']
                        }
                        size={28}
                      />
                    )}
                    {row.name}
                  </span>
                </td>
                <td className="num md">{row.score}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Thời gian còn lại (ms) tới mốc khoá câu theo giờ máy chủ. */
function msUntil(endsAt: string | null, clockOffset: number) {
  if (!endsAt || typeof performance === 'undefined') return 0;
  return Math.max(0, Date.parse(endsAt) - performance.now() - clockOffset);
}

/** Tự đếm mỗi 250 ms trong component dùng nó, để chỉ đồng hồ vẽ lại, không kéo cả màn chủ phiên (SCRUM-289). */
function useRemaining(endsAt: string | null, clockOffset: number) {
  const [ms, setMs] = useState(() => msUntil(endsAt, clockOffset));
  useEffect(() => {
    const tick = () => setMs(msUntil(endsAt, clockOffset));
    tick();
    const clock = setInterval(tick, 250);
    return () => clearInterval(clock);
  }, [endsAt, clockOffset]);
  return ms;
}

/** Màn chiếu: chữ không dưới 20px (DESIGN.md §5, Host khi chiếu). */
const HOST_MIN_TEXT = 20;

/**
 * Câu hỏi trên màn chiếu: chữ 44 (CSS), co lại cho vừa khung khi câu dài (tới 500 ký tự) vì cả phòng nhìn một màn,
 * không ai cuộn được. Không co dưới `min`; tới đó mà vẫn tràn thì khung tự cuộn. `min` là `null` (máy cầm tay) thì
 * giữ cỡ chữ của CSS và để cột câu hỏi cuộn.
 */
function HostQuestionTitle({
  question,
  min,
  layout,
}: {
  question: AnyQuestionForPlayer;
  min: number | null;
  /** Đổi khi bố cục quanh câu hỏi đổi (mở cột người tham gia, đổi khung điện thoại): đo lại. */
  layout: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useFitText(ref, min, [question.text, !!question.image, layout]);
  return (
    <QuestionTop question={question} fitRef={ref}>
      <h2 className={styles.qText} data-fit="">
        {question.text}
      </h2>
    </QuestionTop>
  );
}

/** Đồng hồ mm:ss 40px ở đầu trang màn chiếu (T-06), 28px trên điện thoại; hết giờ thì chữ xám. */
function HostClock({
  endsAt,
  clockOffset,
}: {
  endsAt: string | null;
  clockOffset: number;
}) {
  const t = useT(bLiveHost);
  const seconds = Math.ceil(useRemaining(endsAt, clockOffset) / 1000);
  return (
    <span
      role="timer"
      aria-label={
        seconds > 0
          ? t('running.secondsLeft', { seconds })
          : t('running.timeUp')
      }
      className={`${styles.hostClock} ${seconds === 0 ? styles.hostClockOut : ''}`}
    >
      {`${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(
        seconds % 60,
      ).padStart(2, '0')}`}
    </span>
  );
}

/** Thanh thời gian còn lại cao 6px ngay dưới đầu trang màn chiếu. */
function HostTimeBar({
  startedAt,
  endsAt,
  clockOffset,
}: {
  startedAt: string | null;
  endsAt: string | null;
  clockOffset: number;
}) {
  const t = useT(bLiveHost);
  const remaining = useRemaining(endsAt, clockOffset);
  const total =
    startedAt && endsAt ? Date.parse(endsAt) - Date.parse(startedAt) : 0;
  return (
    <TimeBar remaining={remaining} total={total} label={t('running.timeBar')} />
  );
}

/**
 * Một dòng người tham gia. memo: chỉ vẽ lại khi dữ liệu của dòng đổi, không theo hộp thoại hay thống kê của màn
 * chủ phiên. Các hàm gọi lại phải ổn định (useCallback) để memo có tác dụng.
 */
const PersonRow = memo(function PersonRow({
  sid,
  person,
  hideAvatars,
  status,
  kind,
  advanceMode,
  questionCount,
  form,
  busy,
  blocked,
  roster,
  selected,
  linkedAccounts,
  onAct,
  onSelect,
  onKick,
}: {
  sid: string;
  person: ParticipantView;
  hideAvatars: boolean;
  status: LiveHostView['status'];
  kind: LiveHostView['kind'];
  advanceMode: LiveHostView['advanceMode'];
  questionCount: number;
  form: LiveForm | null;
  busy: boolean;
  /** Đang có lỗi kết nối: khoá nút loại người. */
  blocked: boolean;
  roster: ClassMemberView[];
  /** Tài khoản sinh viên đang chọn để gắn với người này; rỗng khi chưa chọn. */
  selected: string;
  /** accountId → id người tham gia đã gắn tài khoản đó. */
  linkedAccounts: ReadonlyMap<string, string>;
  onAct: (operation: () => Promise<unknown>) => void;
  onSelect: (personId: string, accountId: string) => void;
  onKick: (person: ParticipantView) => void;
}) {
  const t = useT(bLiveHost);
  return (
    <li
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
        padding: 8,
      }}
    >
      {!hideAvatars && status !== 'RUNNING' && (
        <AvatarFace
          avatar={person.avatar as Parameters<typeof AvatarFace>[0]['avatar']}
          size={30}
        />
      )}
      {/* Cột tên rộng ít nhất 120px: thiếu chỗ thì các nút xuống dòng, tên dài cắt bằng "…" và hiện đủ khi rê chuột. */}
      <span
        style={{
          flex: '1 1 120px',
          minWidth: 0,
          overflowWrap: 'anywhere',
        }}
      >
        <span
          title={person.name}
          style={{
            display: 'block',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {person.name}
        </span>
        {person.studentLink && (
          <span style={{ display: 'block' }}>
            {person.studentLink.status === 'MATCHED'
              ? t('people.matched', {
                  id: person.studentLink.studentId ?? '',
                })
              : person.studentLink.status === 'IGNORED'
                ? t('people.ignored')
                : t('people.outside')}
          </span>
        )}
        {form?.fields.map((field) => (
          <span
            key={field.id}
            className="sm muted"
            style={{ display: 'block' }}
          >
            {field.label}: {person.formAnswers?.[field.id] || '—'}
          </span>
        ))}
      </span>
      {kind === 'CLASS' && status !== 'ENDED' && (
        <Button
          size="sm"
          variant="secondary"
          disabled={busy || person.rejoinAllowed}
          onClick={() => onAct(() => liveApi.allowRejoin(sid, person.id))}
        >
          {person.rejoinAllowed
            ? t('people.rejoinAllowed')
            : t('people.allowRejoin')}
        </Button>
      )}
      {kind === 'CLASS' && status === 'ENDED' && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <select
            aria-label={t('people.matchLabel', { name: person.name })}
            value={selected}
            disabled={busy}
            onChange={(event) => onSelect(person.id, event.target.value)}
          >
            <option value="">{t('people.pickStudent')}</option>
            {roster
              .filter((student) => student.studentId)
              .map((student) => {
                const owner = linkedAccounts.get(student.accountId);
                return (
                  <option
                    key={student.accountId}
                    value={student.accountId}
                    disabled={owner !== undefined && owner !== person.id}
                  >
                    {student.studentId} · {student.name}
                  </option>
                );
              })}
          </select>
          <Button
            size="sm"
            variant="secondary"
            disabled={busy || !selected}
            onClick={() =>
              onAct(() => liveApi.matchStudent(sid, person.id, selected))
            }
          >
            {t('people.match')}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={busy || person.studentLink?.status === 'IGNORED'}
            onClick={() =>
              onAct(() => liveApi.matchStudent(sid, person.id, null))
            }
          >
            {person.studentLink?.status === 'MATCHED'
              ? t('people.unlink')
              : t('people.skip')}
          </Button>
        </div>
      )}
      {status === 'RUNNING' && (
        <span className="sm">
          {advanceMode === 'AUTO'
            ? person.finished
              ? t('people.finished')
              : t('people.progress', {
                  n: Math.min(person.currentIndex + 1, questionCount),
                  total: questionCount,
                })
            : person.answeredCurrent
              ? t('people.answered')
              : t('people.notAnswered')}
        </span>
      )}
      {status === 'WAITING' && (
        <Button
          variant="danger-flat"
          size="sm"
          icon={UserX}
          disabled={busy || blocked}
          onClick={() => onKick(person)}
        >
          {t('people.kick')}
        </Button>
      )}
    </li>
  );
});
