'use client';

import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  LiveForm,
  LiveHostView,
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
import { AnswerGrid, TimeBar, isChoiceQuestion, useLiveSync } from './common';
import { isBoardHidden, liveApi, liveErrorText, saveBoardHidden } from './api';
import { ApiError } from '@classail/web-core/api';
import { HostChoice } from '@classail/ui';
import styles from './live.module.css';
import { common, tr, useT } from '@classail/web-core/i18n';
import { bLiveHost } from '@/lib/i18n/messages/b-live-host';
import { supportedLiveTheme } from '@/lib/liveTheme';
import { useSoundPlayer } from '@/lib/sound/useSound';
import { HOST_SOUNDS, secondsUntil, useHostLiveSounds } from './liveSounds';
import { SoundControl } from './SoundControl';
import { useSettingsQueue, withSettingsDraft } from './useSettingsQueue';
import { HostLobby } from './HostLobby';
import { useIsMobile } from '../../lib/useIsMobile';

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
  const [people, setPeople] = useState<ParticipantView[]>([]);
  /** Tới 1000px sảnh chờ xếp một cột và cuộn cả trang; rộng hơn thì sảnh chờ vừa một màn (SCRUM-407). */
  const narrow = useIsMobile(1001);
  const [results, setResults] = useState<LiveQuestionResults | null>(null);
  const [reviewingAnswers, setReviewingAnswers] = useState(false);
  const [showResponses, setShowResponses] = useState(false);
  /** T-06: cột "Người tham gia" bên phải màn câu hỏi (chế độ giáo viên chuyển câu); mặc định đóng để lưới rộng hết. */
  const [peopleOpen, setPeopleOpen] = useState(false);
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
      setSession(null);
      setPeople([]);
    }
    setError(liveErrorText(failure, tr(bLiveHost, 'error.connect')));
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

  /** Cài đặt sảnh chờ lưu ở nền, không dùng `busy`: khoá màn mỗi lần gạt làm mọi nút nháy. */
  const sendSettings = useCallback(
    async (patch: UpdateLiveRequest) => {
      try {
        await liveApi.updateSettings(sid, patch);
        await refresh();
        return true;
      } catch (e) {
        handleError(e);
        toast(liveErrorText(e, tr(bLiveHost, 'error.actionFailed')), 'danger');
        return false;
      }
    },
    [sid, refresh, handleError],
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

  const connected = useLiveSync(
    sid,
    undefined,
    refresh,
    handleError,
    !accessError && session?.status !== 'ENDED',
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

  /** Hàng nút điều khiển: đích trả focus khi nút vừa bấm bị khoá hoặc hộp thoại xác nhận đã đóng. */
  const controlsRef = useRef<HTMLDivElement>(null);
  const act = useCallback(
    async (operation: () => Promise<unknown>) => {
      if (busyRef.current) return;
      const origin = document.activeElement as HTMLElement | null;
      busyRef.current = true;
      setBusy(true);
      try {
        // Lưu cài đặt lỗi thì đã có thông báo; dừng để chủ phòng xem lại, không bắt đầu với cài đặt cũ.
        if (!(await settingsSettled())) return;
        await operation();
        await refresh();
      } catch (e) {
        handleError(e);
        toast(liveErrorText(e, tr(bLiveHost, 'error.actionFailed')), 'danger');
      } finally {
        busyRef.current = false;
        setBusy(false);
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
    [refresh, handleError, settingsSettled],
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
    liveApi.hostLeaderboard(sid).then(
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
          <Button onClick={() => void act(refresh)}>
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
            onClick={() => void act(refresh)}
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
    current.distribution.map((item) => (
      <div key={item.label} style={{ padding: 8 }}>
        <p>
          {item.label}: {item.count}
        </p>
        <meter
          aria-label={item.label}
          min={0}
          max={Math.max(1, current.total)}
          value={item.count}
          style={{ width: '100%' }}
        />
      </div>
    ));
  // Câu chọn đáp án (một, nhiều, Đúng/Sai, khảo sát): lưới 2×2 cao 40% màn, số người chọn trong từng ô và dấu tích ở
  // ô đúng khi câu đã khoá (API chỉ trả thống kê, đáp án đúng sau mốc khoá câu, RB-16). Dạng khác: danh sách mục và
  // thống kê như cũ, cuộn trong cột.
  const questionView = question && (
    <div className={styles.hostCol}>
      {isChoiceQuestion(question) ? (
        <>
          <div className={styles.qTop}>
            <h2 className={styles.qText}>{question.text}</h2>
          </div>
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
                : ('options' in question ? question.options : []).map(
                    (option, index) => ({
                      key: String.fromCharCode(65 + index),
                      text: option,
                    }),
                  )
            }
            counts={resultsNow?.counts}
            countLabel={(count, key) => t('stats.choiceCount', { count, key })}
            correct={question.correctIndex}
            correctLabel={t('running.correctMark')}
            big={question.type === 'TRUE_FALSE'}
            narrow={peopleShown}
          />
        </>
      ) : (
        <div className={styles.hostFree}>
          <h2 className={styles.qText}>{question.text}</h2>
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
            onClick={() => void act(refresh)}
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
              onClick={() => void act(refresh)}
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

  return (
    <HostShell
      title={session.title}
      liveTheme={supportedLiveTheme(session.theme)}
      fit={running || lobbyFit}
      right={
        running && teacherMode ? (
          <button
            type="button"
            className={styles.peopleToggle}
            aria-expanded={peopleOpen}
            aria-controls={peopleOpen ? 'live-people' : undefined}
            aria-label={t('people.toggle', { count: people.length })}
            onClick={() => setPeopleOpen((open) => !open)}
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
      tools={
        // Sảnh: nút âm thanh nằm ở cột cài đặt (RB-132), không lặp ở đầu trang.
        session.status === 'WAITING' ? undefined : (
          <>
            {running && teacherMode && (
              <>
                <span aria-hidden="true" className={styles.headDivider} />
                <span className={styles.qCount} style={{ fontSize: 17 }}>
                  {t('running.questionOf', {
                    n: (session.currentIndex ?? 0) + 1,
                    total: session.questionCount,
                  })}
                </span>
                <HostClock
                  endsAt={session.questionEndsAt}
                  clockOffset={clockOffset}
                />
              </>
            )}
            <SoundControl player={sound.player} state={sound.state} volume />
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
          className={`${styles.hostFoot} ${styles.hostControls}`}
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
                className={`bar ${styles.hostBar}`}
                aria-hidden="true"
                style={teacherMode ? undefined : { width: 220 }}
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
              onClick={() => void act(() => liveApi.start(sid))}
            >
              {t('action.start')}
            </Button>
          )}
          {running && (
            <Button
              variant="secondary"
              size={teacherMode ? 'md' : 'lg'}
              icon={Flag}
              disabled={busy || !!error}
              onClick={() => setConfirmation({ kind: 'end' })}
            >
              {t('action.end')}
            </Button>
          )}
          {running && teacherMode && (
            <Button
              size="lg"
              disabled={busy || !!error || session.currentIndex === null}
              onClick={() => {
                const index = session.currentIndex;
                if (index === null) return;
                if (secondsUntil(session.questionEndsAt, clockOffset) > 0)
                  setConfirmation({ kind: 'next', fromIndex: index });
                else void act(() => liveApi.next(sid, index));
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
          className={`${styles.hostStage} ${peopleShown ? styles.withPeople : ''}`}
        >
          {teacherMode ? questionView : autoView}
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
                      void act(() => liveApi.next(sid, pending.fromIndex));
                    } else void act(() => liveApi.end(sid));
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

/** Đồng hồ mm:ss 40px ở đầu trang màn chiếu (T-06); hết giờ thì chữ xám. */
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
