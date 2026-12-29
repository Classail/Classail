'use client';

import { useState } from 'react';
import { Copy, Flag, Plus, Scissors } from 'lucide-react';
import type {
  JoinTournamentResponse,
  Paginated,
  QuizSummary,
  StartTournamentRoundResponse,
  TournamentDetail as TournamentDetailData,
  TournamentRoundKind,
  TournamentRoundView,
  TournamentStandingRow,
  TournamentStandings,
} from '@classail/contracts';
import {
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  IllNotFound,
  Notice,
  Radio,
  RankMark,
  SelectField,
  SkelTable,
  Switch,
  TextField,
  toast,
} from '@classail/ui';
import { api, errorMessage, isApiError } from '@classail/web-core/api';
import { common, useT } from '@classail/web-core/i18n';
import { useApiQuery } from '@classail/web-core/query';
import { useNavigate, useParams } from '@classail/web-core/router';
import { P } from '../../routes';
import { gTournaments } from '../../lib/i18n/messages/g-tournaments';
import {
  ScopeLine,
  TournamentFrame,
  TournamentStatusBadge,
  viewerRoleOf,
  type ViewerRole,
} from './common';
import s from './tournaments.module.css';

async function loadTournament(id: string): Promise<{
  detail: TournamentDetailData;
  standings: TournamentStandings | null;
}> {
  const detail = await api<TournamentDetailData>(`/tournaments/${id}`);
  const canReadStandings =
    detail.viewer.isCreator || detail.viewer.isHost || detail.viewer.joined;
  if (!canReadStandings) return { detail, standings: null };
  try {
    const standings = await api<TournamentStandings>(
      `/tournaments/${id}/standings`,
    );
    return { detail, standings };
  } catch (err) {
    if (isApiError(err, 'NOT_A_TOURNAMENT_PLAYER')) {
      return { detail, standings: null };
    }
    throw err;
  }
}

/**
 * Trang một giải (F61, RB-111 đến RB-113): các vòng theo thứ tự và bảng xếp hạng cộng dồn có vạch cắt top N.
 * Người dẫn giải mở, chốt vòng; người tạo kết thúc giải; người tham gia vào giải, vào vòng đang chạy.
 */
export default function TournamentDetail() {
  const t = useT(gTournaments);
  const tc = useT(common);
  const nav = useNavigate();
  const { id = '' } = useParams<{ id: string }>();

  const q = useApiQuery(['tournament-detail', id], () => loadTournament(id), {
    enabled: !!id,
  });
  const quizzesQuery = useApiQuery(
    ['tournament-host-quizzes'],
    async () => {
      const page = await api<Paginated<QuizSummary>>('/quizzes', {
        query: { status: 'PUBLISHED', pageSize: 100 },
      });
      return page.data;
    },
    { enabled: !!q.data?.detail.viewer.isHost },
  );

  const [busy, setBusy] = useState(false);

  // Hộp thoại thêm vòng
  const [addOpen, setAddOpen] = useState(false);
  const [quizId, setQuizId] = useState('');
  const [kind, setKind] = useState<TournamentRoundKind>('LIVE');
  const [duration, setDuration] = useState('30');
  const [speedScoring, setSpeedScoring] = useState(false);
  const [timeLimit, setTimeLimit] = useState('');
  const [addErr, setAddErr] = useState('');

  // Hộp thoại chốt vòng
  const [finishRoundNo, setFinishRoundNo] = useState<number | null>(null);
  const [keepTopInput, setKeepTopInput] = useState('');
  const [finishErr, setFinishErr] = useState('');

  // Hộp thoại kết thúc giải
  const [endOpen, setEndOpen] = useState(false);

  if (q.state === 'loading') {
    return (
      <TournamentFrame title={t('list.title')}>
        <SkelTable
          heads={[
            t('detail.headRank'),
            t('detail.headName'),
            t('detail.headTotal'),
          ]}
          rows={4}
        />
      </TournamentFrame>
    );
  }

  if (
    q.error &&
    isApiError(
      q.error,
      'TOURNAMENT_NOT_FOUND',
      'TOURNAMENT_OUT_OF_SCOPE',
      'VALIDATION_FAILED',
    )
  ) {
    return (
      <TournamentFrame title={t('detail.notFound')}>
        <EmptyState
          illustration={<IllNotFound />}
          title={t('detail.notFound')}
          text={t('detail.notFoundText')}
          action={
            <Button variant="secondary" to={P.tournaments()}>
              {t('detail.back')}
            </Button>
          }
        />
      </TournamentFrame>
    );
  }

  if (q.state === 'error' || !q.data) {
    return (
      <TournamentFrame title={t('list.title')}>
        <ErrorState title={t('detail.loadFailed')} onRetry={q.retry} />
      </TournamentFrame>
    );
  }

  const { detail: x, standings } = q.data;
  const role = viewerRoleOf(x.viewer);
  const ended = x.rounds.filter((r) => r.status === 'ENDED').length;
  const manager = x.viewer.isCreator || x.viewer.isHost;
  const hostNames = x.hosts.map((h) => h.name).join(', ');
  const published = quizzesQuery.data ?? [];

  const handleJoin = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await api<JoinTournamentResponse>(`/tournaments/${x.id}/join`, {
        method: 'POST',
        body: {},
      });
      toast(t('detail.joinDone'));
      void q.reload();
    } catch (err) {
      toast(errorMessage(err, t('detail.joinFailed')), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const openAddRound = () => {
    setQuizId(published[0]?.id ?? '');
    setKind('LIVE');
    setDuration('30');
    setSpeedScoring(false);
    setTimeLimit('');
    setAddErr('');
    setAddOpen(true);
  };

  const submitAddRound = async () => {
    if (busy || !quizId) return;
    const sec = Number(duration);
    if (
      kind === 'LIVE' &&
      (!/^\d+$/.test(duration.trim()) || sec < 10 || sec > 300)
    ) {
      setAddErr(t('detail.addRoundDurationError'));
      return;
    }
    const mins = timeLimit.trim() ? Number(timeLimit.trim()) : null;
    setBusy(true);
    setAddErr('');
    try {
      await api(`/tournaments/${x.id}/rounds`, {
        method: 'POST',
        body:
          kind === 'LIVE'
            ? {
                quizId,
                kind: 'LIVE',
                live: {
                  advanceMode: 'TEACHER',
                  questionDuration: sec,
                  speedScoring,
                },
              }
            : {
                quizId,
                kind: 'ASSIGNMENT',
                assignment: { timeLimitMinutes: mins },
              },
      });
      setAddOpen(false);
      toast(t('detail.addRoundDone'));
      void q.reload();
    } catch (err) {
      setAddErr(errorMessage(err, t('detail.addRoundFailed')));
    } finally {
      setBusy(false);
    }
  };

  const handleStartRound = async (roundIndex: number) => {
    if (busy) return;
    setBusy(true);
    try {
      await api<StartTournamentRoundResponse>(
        `/tournaments/${x.id}/rounds/${roundIndex}/start`,
        { method: 'POST' },
      );
      toast(t('detail.startDone', { n: roundIndex }));
      void q.reload();
    } catch (err) {
      toast(errorMessage(err, t('detail.startFailed')), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const submitFinishRound = async () => {
    if (busy || finishRoundNo === null) return;
    const raw = keepTopInput.trim();
    let parsed: number | null = null;
    if (raw) {
      const n = Number(raw);
      if (!Number.isInteger(n) || n < 1 || n > 120) {
        setFinishErr(t('detail.keepTopError'));
        return;
      }
      parsed = n;
    }
    setBusy(true);
    setFinishErr('');
    try {
      await api<TournamentStandings>(
        `/tournaments/${x.id}/rounds/${finishRoundNo}/finish`,
        {
          method: 'POST',
          body: parsed !== null ? { keepTopN: parsed } : {},
        },
      );
      toast(t('detail.finishDone', { n: finishRoundNo }));
      setFinishRoundNo(null);
      void q.reload();
    } catch (err) {
      setFinishErr(errorMessage(err, t('detail.finishFailed')));
    } finally {
      setBusy(false);
    }
  };

  const handleEndTournament = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await api(`/tournaments/${x.id}/end`, { method: 'POST' });
      setEndOpen(false);
      toast(t('detail.endDone'));
      void q.reload();
    } catch (err) {
      toast(errorMessage(err, t('detail.endFailed')), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handleEnterRound = (round: TournamentRoundView) => {
    if (round.kind === 'LIVE' && round.pin) {
      nav(P.joinRoom(round.pin, x.me?.name, x.id));
    } else if (round.kind === 'ASSIGNMENT' && round.assignmentId) {
      nav(P.attempt(round.assignmentId, x.id));
    }
  };

  return (
    <TournamentFrame
      title={t('list.title')}
      name={x.name}
      sub={<ScopeLine scope={x.scope} className={x.className} />}
      actions={
        hasActions(x, role) ? (
          <Actions
            tournament={x}
            role={role}
            busy={busy}
            onJoin={() => void handleJoin()}
            onAddRound={openAddRound}
            onStartRound={(n) => void handleStartRound(n)}
            onFinishRound={(n) => {
              setKeepTopInput('');
              setFinishErr('');
              setFinishRoundNo(n);
            }}
            onEnd={() => setEndOpen(true)}
            onEnterRound={handleEnterRound}
          />
        ) : undefined
      }
    >
      <div className={s.facts}>
        {manager && x.status !== 'ENDED' && x.code && (
          <div className={s.fact}>
            <div className={s.factCodeRow}>
              <span className={`${s.factValue} ${s.factCode}`}>{x.code}</span>
              <Button
                variant="ghost"
                size="sm"
                iconOnly
                icon={Copy}
                aria-label={t('detail.copyCode')}
                onClick={() => {
                  void navigator.clipboard?.writeText(x.code ?? '');
                  toast(t('detail.copied'));
                }}
              />
            </div>
            <span className="sm muted">{t('detail.codeHint')}</span>
          </div>
        )}
        <div className={s.fact}>
          <span className={s.factValue}>{x.playerCount}</span>
          <span className="sm muted">{t('detail.players')}</span>
        </div>
        <div className={s.fact}>
          <span className={s.factValue}>
            {ended}/{x.rounds.length}
          </span>
          <span className="sm muted">{t('detail.roundsDone')}</span>
        </div>
        <div className={`${s.fact} ${s.factStatus}`}>
          <span>
            <TournamentStatusBadge status={x.status} />
          </span>
          {hostNames && (
            <span className="sm muted">
              {t('list.hosts', { names: hostNames })}
            </span>
          )}
        </div>
      </div>

      {role === 'player' && x.me && (
        <div className={s.meNote}>
          <Notice
            tone={x.me.eliminatedAfterRound ? 'warning' : 'info'}
            title={
              x.me.eliminatedAfterRound
                ? t('detail.eliminatedNote', { n: x.me.eliminatedAfterRound })
                : t('detail.joinedNote', { name: x.me.name })
            }
          />
        </div>
      )}

      <div className={s.layout}>
        <Card as="section" className={s.panel} aria-labelledby="tn-rounds">
          <div className={s.panelHead}>
            <h2 className="h2" id="tn-rounds">
              {t('detail.roundsTitle')}
            </h2>
          </div>
          {x.rounds.length === 0 ? (
            <p className="sm muted" style={{ marginTop: 8 }}>
              {role === 'host'
                ? t('detail.noRoundsHost')
                : t('detail.noRounds')}
            </p>
          ) : (
            <ol className={s.rounds} style={{ marginTop: 12 }}>
              {x.rounds.map((r) => (
                <Round
                  key={r.roundIndex}
                  round={r}
                  isHost={x.viewer.isHost}
                  tournamentId={x.id}
                />
              ))}
            </ol>
          )}
        </Card>

        <Standings tournament={x} standings={standings} role={role} />
      </div>

      {addOpen && (
        <Dialog
          title={t('detail.addRoundTitle')}
          onClose={() => !busy && setAddOpen(false)}
          actions={
            <>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => setAddOpen(false)}
              >
                {tc('action.cancel')}
              </Button>
              <Button
                disabled={busy || !quizId}
                onClick={() => void submitAddRound()}
              >
                {t('detail.addRoundSubmit')}
              </Button>
            </>
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {published.length === 0 ? (
              <p className="sm muted">{t('create.noQuizzes')}</p>
            ) : (
              <>
                <SelectField
                  label={t('create.quiz')}
                  value={quizId}
                  onChange={(e) => setQuizId(e.target.value)}
                  options={published.map((item) => ({
                    value: item.id,
                    label: item.title,
                  }))}
                />
                <fieldset className="field" style={{ border: 0, padding: 0 }}>
                  <legend className="label">{t('create.kind')}</legend>
                  <Radio
                    name="roundKind"
                    label={t('kind.LIVE')}
                    checked={kind === 'LIVE'}
                    onChange={() => setKind('LIVE')}
                  />
                  <Radio
                    name="roundKind"
                    label={t('kind.ASSIGNMENT')}
                    checked={kind === 'ASSIGNMENT'}
                    onChange={() => setKind('ASSIGNMENT')}
                  />
                </fieldset>
                {kind === 'LIVE' ? (
                  <>
                    <TextField
                      label={t('detail.addRoundDuration')}
                      inputMode="numeric"
                      value={duration}
                      onChange={(e) => setDuration(e.target.value)}
                    />
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 12,
                      }}
                    >
                      <span className="label">{t('detail.addRoundSpeed')}</span>
                      <Switch
                        checked={speedScoring}
                        onChange={setSpeedScoring}
                        label={t('detail.addRoundSpeed')}
                      />
                    </div>
                  </>
                ) : (
                  <TextField
                    label={t('detail.addRoundTimeLimit')}
                    inputMode="numeric"
                    placeholder={t('detail.addRoundTimeLimitPlaceholder')}
                    value={timeLimit}
                    onChange={(e) => setTimeLimit(e.target.value)}
                  />
                )}
              </>
            )}
            {addErr && (
              <p
                className="sm"
                style={{ color: 'var(--destructive)' }}
                role="alert"
              >
                {addErr}
              </p>
            )}
          </div>
        </Dialog>
      )}

      {finishRoundNo !== null && (
        <Dialog
          title={t('detail.finishRoundTitle', { n: finishRoundNo })}
          onClose={() => !busy && setFinishRoundNo(null)}
          actions={
            <>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => setFinishRoundNo(null)}
              >
                {tc('action.cancel')}
              </Button>
              <Button disabled={busy} onClick={() => void submitFinishRound()}>
                {t('detail.finishRoundSubmit')}
              </Button>
            </>
          }
        >
          <p className="sm muted" style={{ marginBottom: 14 }}>
            {t('detail.finishRoundHint')}
          </p>
          <TextField
            label={t('detail.keepTopLabel')}
            inputMode="numeric"
            placeholder={t('detail.keepTopPlaceholder')}
            value={keepTopInput}
            error={finishErr || undefined}
            onChange={(e) => {
              setKeepTopInput(e.target.value);
              if (finishErr) setFinishErr('');
            }}
          />
        </Dialog>
      )}

      {endOpen && (
        <Dialog
          title={t('detail.endTitle')}
          onClose={() => !busy && setEndOpen(false)}
          actions={
            <>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => setEndOpen(false)}
              >
                {tc('action.cancel')}
              </Button>
              <Button
                variant="danger"
                disabled={busy}
                onClick={() => void handleEndTournament()}
              >
                {t('detail.endConfirm')}
              </Button>
            </>
          }
        >
          <p>{t('detail.endText')}</p>
        </Dialog>
      )}
    </TournamentFrame>
  );
}

function hasActions(x: TournamentDetailData, role: ViewerRole) {
  if (x.status === 'ENDED') return false;
  if (role === 'host' || role === 'creator') return true;
  const running = x.rounds.find((r) => r.status === 'RUNNING');
  return (
    (x.status === 'REGISTRATION' && !x.viewer.joined) ||
    (!!running &&
      x.viewer.joined &&
      !x.me?.eliminatedAfterRound &&
      ((running.kind === 'LIVE' && !!running.pin) ||
        (running.kind === 'ASSIGNMENT' && !!running.assignmentId)))
  );
}

/** Hành động trên đầu trang: nhiều nhất một nút nổi (DESIGN.md §3b), còn lại nút phẳng. */
function Actions({
  tournament: x,
  role,
  busy,
  onJoin,
  onAddRound,
  onStartRound,
  onFinishRound,
  onEnd,
  onEnterRound,
}: {
  tournament: TournamentDetailData;
  role: ViewerRole;
  busy: boolean;
  onJoin: () => void;
  onAddRound: () => void;
  onStartRound: (roundIndex: number) => void;
  onFinishRound: (roundIndex: number) => void;
  onEnd: () => void;
  onEnterRound: (round: TournamentRoundView) => void;
}) {
  const t = useT(gTournaments);
  if (x.status === 'ENDED') return null;
  const running = x.rounds.find((r) => r.status === 'RUNNING');
  const next = x.rounds.find((r) => r.status === 'PENDING');

  if (role === 'host') {
    const primary = running ? (
      <Button
        icon={Scissors}
        disabled={busy}
        onClick={() => onFinishRound(running.roundIndex)}
      >
        {t('detail.finishRound', { n: running.roundIndex })}
      </Button>
    ) : next ? (
      <Button disabled={busy} onClick={() => onStartRound(next.roundIndex)}>
        {t('detail.startRound', { n: next.roundIndex })}
      </Button>
    ) : null;
    return (
      <>
        <Button
          variant="secondary"
          icon={Flag}
          disabled={busy || !!running}
          onClick={onEnd}
        >
          {t('detail.endTournament')}
        </Button>
        <Button
          variant={primary ? 'secondary' : 'primary'}
          icon={Plus}
          disabled={busy}
          onClick={onAddRound}
        >
          {t('detail.addRound')}
        </Button>
        {primary}
      </>
    );
  }
  if (role === 'creator') {
    return (
      <Button
        variant="secondary"
        icon={Flag}
        disabled={busy || !!running}
        onClick={onEnd}
      >
        {t('detail.endTournament')}
      </Button>
    );
  }
  if (x.status === 'REGISTRATION' && !x.viewer.joined) {
    return (
      <Button disabled={busy} onClick={onJoin}>
        {t('detail.join')}
      </Button>
    );
  }
  if (running && x.viewer.joined && !x.me?.eliminatedAfterRound) {
    return (
      <Button disabled={busy} onClick={() => onEnterRound(running)}>
        {t('detail.enterRound', { n: running.roundIndex })}
      </Button>
    );
  }
  return null;
}

function Round({
  round: r,
  isHost,
  tournamentId,
}: {
  round: TournamentRoundView;
  isHost: boolean;
  tournamentId: string;
}) {
  const t = useT(gTournaments);
  const noCls =
    r.status === 'ENDED'
      ? s.roundNoEnded
      : r.status === 'RUNNING'
        ? s.roundNoRunning
        : '';
  return (
    <li className={s.round}>
      <span className={`${s.roundNo} ${noCls}`} aria-hidden>
        {r.roundIndex}
      </span>
      <div className={s.roundBody}>
        <div className={s.roundTitle}>
          <h3 className="h3">{t('detail.roundLine', { n: r.roundIndex })}</h3>
          <Badge
            tone={
              r.status === 'RUNNING'
                ? 'live'
                : r.status === 'ENDED'
                  ? 'neutral'
                  : 'info'
            }
          >
            {t(`roundStatus.${r.status}`)}
          </Badge>
        </div>
        <p className="sm">
          {t(`kind.${r.kind}`)}: {r.quizTitle}
        </p>
        {r.keepTopN && (
          <span className={s.keep}>
            <Scissors size={14} aria-hidden />
            {t('detail.keepTop', { n: r.keepTopN })}
          </span>
        )}
        {isHost &&
          r.status === 'RUNNING' &&
          r.kind === 'LIVE' &&
          r.liveSessionId && (
            <div style={{ marginTop: 8 }}>
              <Button
                size="sm"
                variant="secondary"
                to={P.host(r.liveSessionId, tournamentId)}
              >
                {t('detail.openHost')}
              </Button>
            </div>
          )}
        {isHost &&
          r.status === 'RUNNING' &&
          r.kind === 'ASSIGNMENT' &&
          r.assignmentId && (
            <div style={{ marginTop: 8 }}>
              <Button
                size="sm"
                variant="secondary"
                to={P.assignment(r.assignmentId)}
              >
                {t('detail.openAssignment')}
              </Button>
            </div>
          )}
      </div>
    </li>
  );
}

function Standings({
  tournament: x,
  standings,
  role,
}: {
  tournament: TournamentDetailData;
  standings: TournamentStandings | null;
  role: ViewerRole;
}) {
  const t = useT(gTournaments);
  const counted = standings?.roundsCounted ?? 0;
  const rows = standings?.rows ?? [];
  const cuts = x.rounds
    .filter((r) => r.keepTopN && r.status === 'ENDED')
    .map((r) => ({ n: r.keepTopN as number, round: r.roundIndex }));

  return (
    <Card as="section" className={s.panel} aria-labelledby="tn-standings">
      <div className={s.panelHead}>
        <h2 className="h2" id="tn-standings">
          {t('detail.standingsTitle')}
        </h2>
      </div>
      <p className={`sm muted ${s.panelSub}`}>
        {x.status === 'ENDED' ? t('detail.final') : t('detail.standingsSub')}
        {role === 'player' && rows.length > 0
          ? ` ${t('detail.standingsPartial')}`
          : ''}
      </p>
      {counted === 0 || rows.length === 0 ? (
        <p className="sm muted">{t('detail.standingsEmpty')}</p>
      ) : (
        <div className={s.tableWrap}>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">{t('detail.headRank')}</th>
                <th scope="col">{t('detail.headName')}</th>
                {Array.from({ length: counted }, (_, i) => (
                  <th scope="col" key={i} className={`${s.num} ${s.roundCol}`}>
                    <abbr title={t('detail.headRoundFull', { n: i + 1 })}>
                      {t('detail.headRound', { n: i + 1 })}
                    </abbr>
                  </th>
                ))}
                <th scope="col" className={s.num}>
                  {t('detail.headTotal')}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const prev = rows[i - 1];
                const cut = cuts.find(
                  (c) =>
                    prev &&
                    prev.eliminatedAfterRound !== c.round &&
                    r.eliminatedAfterRound === c.round,
                );
                return (
                  <StandingRow
                    key={`${r.rank}-${r.name}-${i}`}
                    row={r}
                    counted={counted}
                    cut={cut ?? null}
                  />
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function StandingRow({
  row: r,
  counted,
  cut,
}: {
  row: TournamentStandingRow;
  counted: number;
  cut: { n: number; round: number } | null;
}) {
  const t = useT(gTournaments);
  const cls = [r.isMe ? s.me : '', r.eliminatedAfterRound ? s.out : '']
    .filter(Boolean)
    .join(' ');
  return (
    <>
      {cut && (
        <tr className={s.cut}>
          <td colSpan={counted + 3}>
            <span className={s.cutLine}>
              {t('detail.cutLine', { n: cut.n, round: cut.round })}
            </span>
          </td>
        </tr>
      )}
      <tr className={cls || undefined}>
        <td>
          <RankMark rank={r.rank} />
        </td>
        <td>
          <span className={s.nameCell}>
            <span>
              {r.name}
              {r.isMe && <span className={s.youTag}>{t('detail.you')}</span>}
            </span>
            <span className={s.roundsInline}>
              {r.rounds
                .slice(0, counted)
                .map((p, i) => `${t('detail.headRound', { n: i + 1 })} ${p}`)
                .join(' · ')}
            </span>
            {r.eliminatedAfterRound && (
              <span className={s.outNote}>
                {t('detail.eliminated', { n: r.eliminatedAfterRound })}
              </span>
            )}
          </span>
        </td>
        {Array.from({ length: counted }, (_, i) => (
          <td key={i} className={`${s.num} ${s.roundCol}`}>
            {r.rounds[i] ?? 0}
          </td>
        ))}
        <td className={s.total}>{r.total}</td>
      </tr>
    </>
  );
}
