'use client';

import { Copy, Flag, Plus, Scissors } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  IllNotFound,
  Notice,
  RankMark,
  toast,
} from '@aquora/ui';
import { useParams } from '@aquora/web-core/router';
import { tr, useT } from '@aquora/web-core/i18n';
import { common } from '@aquora/web-core/i18n/messages/common';
import { P } from '../../routes';
import { gTournaments } from '../../lib/i18n/messages/g-tournaments';
import {
  findSampleTournament,
  type SampleRound,
  type SampleTournament,
} from '../../mock/tournaments';
import {
  rankRows,
  ScopeLine,
  TournamentFrame,
  TournamentStatusBadge,
  useAsViewer,
  useViewerRole,
  type RankedRow,
  type ViewerRole,
} from './common';
import s from './tournaments.module.css';

/** Chưa nối API: mọi thao tác ghi báo "Tính năng đang được phát triển". */
const soon = () => toast(tr(common, 'inDevelopment'), 'info');

/**
 * Trang một giải (F61, RB-111 đến RB-113): các vòng theo thứ tự và bảng xếp hạng cộng dồn có vạch cắt top N.
 * Người dẫn giải mở, chốt vòng; người tạo kết thúc giải; người tham gia vào giải, vào vòng đang chạy. KHUNG: dữ liệu
 * mẫu ở mock/tournaments.ts.
 */
export default function TournamentDetail() {
  const t = useT(gTournaments);
  const { id = '' } = useParams<{ id: string }>();
  const asViewer = useAsViewer();
  const found = findSampleTournament(id);
  const x = found && asViewer(found);
  const roleOf = useViewerRole();
  const role = x ? roleOf(x) : 'none';

  if (!x || role === 'none')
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

  const me = x.standings.find((r) => r.isMe);
  const ended = x.rounds.filter((r) => r.status === 'ENDED').length;
  const manager = role === 'creator' || role === 'host';

  return (
    <TournamentFrame
      title={x.name}
      sub={<ScopeLine scope={x.scope} />}
      actions={
        hasActions(x, role) ? <Actions tournament={x} role={role} /> : undefined
      }
    >
      <div className={s.facts}>
        {manager && x.status !== 'ENDED' && (
          <div className={s.fact}>
            <div className={s.factCodeRow}>
              <span className={`${s.factValue} ${s.factCode}`}>{x.code}</span>
              <Button
                variant="ghost"
                size="sm"
                iconOnly
                icon={Copy}
                aria-label={t('detail.copyCode')}
                onClick={() => void navigator.clipboard?.writeText(x.code)}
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
        <div className={s.fact}>
          <span>
            <TournamentStatusBadge status={x.status} />
          </span>
          <span className="sm muted">
            {t('list.hosts', { names: x.hosts.join(', ') })}
          </span>
        </div>
      </div>

      {role === 'player' && me && (
        <div style={{ marginBottom: 24 }}>
          <Notice
            tone={me.eliminatedAfterRound ? 'warning' : 'info'}
            title={
              me.eliminatedAfterRound
                ? t('detail.eliminatedNote', { n: me.eliminatedAfterRound })
                : t('detail.joinedNote', { name: me.name })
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
              {x.rounds.map((r, i) => (
                <Round key={i} round={r} n={i + 1} />
              ))}
            </ol>
          )}
        </Card>

        <Standings tournament={x} role={role} />
      </div>
    </TournamentFrame>
  );
}

/**
 * Có nút nào trên đầu trang không, khớp nhánh của Actions. Cần biết trước vì `<Actions />` luôn là một element: truyền
 * thẳng thì người học trên điện thoại thấy thanh đáy rỗng khi không có nút.
 */
function hasActions(x: SampleTournament, role: ViewerRole) {
  if (x.status === 'ENDED') return false;
  if (role === 'host' || role === 'creator') return true;
  const me = x.standings.find((r) => r.isMe);
  const running = x.rounds.some((r) => r.status === 'RUNNING');
  return (
    (x.status === 'REGISTRATION' && !x.joined) ||
    (running && x.joined && !me?.eliminatedAfterRound)
  );
}

/** Hành động trên đầu trang: nhiều nhất một nút nổi (DESIGN.md §3b), còn lại nút phẳng. */
function Actions({
  tournament: x,
  role,
}: {
  tournament: SampleTournament;
  role: ViewerRole;
}) {
  const t = useT(gTournaments);
  if (x.status === 'ENDED') return null;
  const runningIdx = x.rounds.findIndex((r) => r.status === 'RUNNING');
  const nextIdx = x.rounds.findIndex((r) => r.status === 'PENDING');

  if (role === 'host') {
    const primary =
      runningIdx >= 0 ? (
        <Button icon={Scissors} onClick={soon}>
          {t('detail.finishRound', { n: runningIdx + 1 })}
        </Button>
      ) : nextIdx >= 0 ? (
        <Button onClick={soon}>
          {t('detail.startRound', { n: nextIdx + 1 })}
        </Button>
      ) : null;
    return (
      <>
        <Button variant="secondary" icon={Flag} onClick={soon}>
          {t('detail.endTournament')}
        </Button>
        <Button
          variant={primary ? 'secondary' : 'primary'}
          icon={Plus}
          onClick={soon}
        >
          {t('detail.addRound')}
        </Button>
        {primary}
      </>
    );
  }
  if (role === 'creator')
    return (
      <Button variant="secondary" icon={Flag} onClick={soon}>
        {t('detail.endTournament')}
      </Button>
    );
  // Người tham gia.
  const me = x.standings.find((r) => r.isMe);
  if (x.status === 'REGISTRATION' && !x.joined)
    return <Button onClick={soon}>{t('detail.join')}</Button>;
  if (runningIdx >= 0 && x.joined && !me?.eliminatedAfterRound)
    return (
      <Button onClick={soon}>
        {t('detail.enterRound', { n: runningIdx + 1 })}
      </Button>
    );
  return null;
}

function Round({ round: r, n }: { round: SampleRound; n: number }) {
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
        {n}
      </span>
      <div className={s.roundBody}>
        <div className={s.roundTitle}>
          <h3 className="h3">{t('detail.roundLine', { n })}</h3>
          {/* Vòng đang chạy là vùng `live` duy nhất của màn (DESIGN.md §2). */}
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
        <p className="sm muted">{r.courseCode}</p>
        {r.keepTopN && (
          <span className={s.keep}>
            <Scissors size={14} aria-hidden />
            {t('detail.keepTop', { n: r.keepTopN })}
          </span>
        )}
      </div>
    </li>
  );
}

function Standings({
  tournament: x,
  role,
}: {
  tournament: SampleTournament;
  role: ViewerRole;
}) {
  const t = useT(gTournaments);
  const counted = x.rounds.filter((r) => r.status === 'ENDED').length;
  const all = rankRows(x.standings);
  // Người tham gia thấy 10 dòng đầu và dòng của mình; người tạo, người dẫn thấy toàn bộ (RB-113, RB-29).
  const rows =
    role === 'player' ? all.filter((r) => r.rank <= 10 || r.isMe) : all;
  // Vạch cắt: sau người cuối cùng được giữ ở vòng có giữ top N.
  const cuts = x.rounds
    .map((r, i) => ({
      n: r.keepTopN,
      round: i + 1,
      ended: r.status === 'ENDED',
    }))
    .filter((c) => c.n && c.ended);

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
                    key={r.name}
                    row={r}
                    counted={counted}
                    cut={cut ? { n: cut.n as number, round: cut.round } : null}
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
  row: RankedRow;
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
                .join(', ')}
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
