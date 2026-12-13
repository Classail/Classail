'use client';

import { KeyRound, Plus } from 'lucide-react';
import type { TournamentStatus } from '@aquora/contracts';
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  IllNoResults,
  toast,
} from '@aquora/ui';
import { Link, useSearchParams } from '@aquora/web-core/router';
import { tr, useT } from '@aquora/web-core/i18n';
import { common } from '@aquora/web-core/i18n/messages/common';
import { useSession } from '@aquora/web-core/session';
import { P } from '../../routes';
import { gTournaments } from '../../lib/i18n/messages/g-tournaments';
import {
  SAMPLE_CLASSES,
  SAMPLE_TOURNAMENTS,
  type SampleTournament,
} from '../../mock/tournaments';
import {
  ScopeLine,
  TournamentFrame,
  TournamentStatusBadge,
  useAsViewer,
  useCanCreate,
  useViewerRole,
} from './common';
import s from './tournaments.module.css';

const GROUPS = [
  { status: 'RUNNING', key: 'list.groupRunning' },
  { status: 'REGISTRATION', key: 'list.groupRegistration' },
  { status: 'ENDED', key: 'list.groupEnded' },
] as const satisfies readonly { status: TournamentStatus; key: string }[];

/** Chưa nối API: mọi thao tác ghi báo "Tính năng đang được phát triển". */
const soon = () => toast(tr(common, 'inDevelopment'), 'info');

/**
 * Danh sách giải của tổ chức và các lớp mình thuộc về (F61, BR-31, RB-111). KHUNG: dữ liệu mẫu ở mock/tournaments.ts.
 * Lọc theo phạm vi bằng `?scope=org` hoặc `?scope=<id lớp>` (nút Giải đấu ở trang lớp mở sẵn bộ lọc lớp đó).
 */
export default function Tournaments() {
  const t = useT(gTournaments);
  const mode = useSession((s) => s.mode);
  const canCreate = useCanCreate();
  const roleOf = useViewerRole();
  const [params, setParams] = useSearchParams();
  const scope = params.get('scope') ?? 'all';

  // Quản trị tổ chức chỉ quản lý giải cấp tổ chức; giảng viên thấy giải cả tổ chức và giải của lớp mình.
  const asViewer = useAsViewer();
  const visible = SAMPLE_TOURNAMENTS.map(asViewer).filter(
    (x) => roleOf(x) !== 'none',
  );
  const shown =
    scope === 'all' ? visible : visible.filter((x) => x.scope.id === scope);
  const scopes =
    mode === 'admin'
      ? []
      : [
          { id: 'org', label: t('scope.org') },
          ...SAMPLE_CLASSES.map((c) => ({ id: c.id, label: c.code })),
        ];
  const setScope = (id: string) =>
    setParams(id === 'all' ? {} : { scope: id }, { replace: true });

  const actions = (
    <>
      {mode !== 'admin' && (
        <Button
          variant={canCreate ? 'secondary' : 'primary'}
          icon={KeyRound}
          to={P.tournamentJoin()}
        >
          {t('list.joinByCode')}
        </Button>
      )}
      {canCreate && (
        <Button
          icon={Plus}
          to={P.tournamentNew(scope === 'all' ? undefined : scope)}
        >
          {t('list.create')}
        </Button>
      )}
    </>
  );

  return (
    <TournamentFrame
      title={t('list.title')}
      sub={t('list.sub')}
      actions={actions}
    >
      {scopes.length > 0 && (
        <div className={s.filters} role="group" aria-label={t('list.filter')}>
          <Chip active={scope === 'all'} onClick={() => setScope('all')}>
            {t('list.all')}
          </Chip>
          {scopes.map((sc) => (
            <Chip
              key={sc.id}
              active={scope === sc.id}
              onClick={() => setScope(sc.id)}
            >
              {sc.label}
            </Chip>
          ))}
        </div>
      )}

      {shown.length === 0 ? (
        <EmptyState
          illustration={<IllNoResults />}
          title={
            scope === 'all' ? t('list.emptyTitle') : t('list.emptyScopeTitle')
          }
          text={
            scope !== 'all'
              ? t('list.emptyScopeText')
              : canCreate
                ? t('list.emptyManager')
                : t('list.emptyLearner')
          }
        />
      ) : (
        GROUPS.map((g) => {
          const items = shown.filter((x) => x.status === g.status);
          if (items.length === 0) return null;
          return (
            <section key={g.status} className={s.group}>
              <h2 className={`h2 ${s.groupTitle}`}>{t(g.key)}</h2>
              <ul className={s.rows}>
                {items.map((x) => (
                  <Row key={x.id} tournament={x} />
                ))}
              </ul>
            </section>
          );
        })
      )}
    </TournamentFrame>
  );
}

function Row({ tournament: x }: { tournament: SampleTournament }) {
  const t = useT(gTournaments);
  const role = useViewerRole()(x);
  const ended = x.rounds.filter((r) => r.status === 'ENDED').length;
  return (
    <Card as="li" className={s.row}>
      <div className={s.rowMain}>
        <h3 className="h3">
          <Link to={P.tournament(x.id)} className={s.rowName}>
            {x.name}
          </Link>
        </h3>
        <ScopeLine scope={x.scope} />
        <p className="sm muted">
          {x.rounds.length > 0
            ? t('list.meta', {
                players: x.playerCount,
                rounds: x.rounds.length,
              })
            : t('list.noRounds', { players: x.playerCount })}
          {'. '}
          {t('list.hosts', { names: x.hosts.join(', ') })}
        </p>
        {x.rounds.length > 0 && (
          <div
            className={s.track}
            role="img"
            aria-label={t('list.track', {
              done: ended,
              total: x.rounds.length,
            })}
          >
            {x.rounds.map((r, i) => (
              <span
                key={i}
                className={`${s.trackStep} ${
                  r.status === 'ENDED'
                    ? s.trackEnded
                    : r.status === 'RUNNING'
                      ? s.trackRunning
                      : ''
                }`}
              />
            ))}
          </div>
        )}
      </div>
      <div className={s.rowSide}>
        <TournamentStatusBadge status={x.status} />
        {role === 'player' && x.joined && (
          <Badge tone="success">{t('list.joined')}</Badge>
        )}
        {role === 'player' && !x.joined && x.status === 'REGISTRATION' && (
          <Button variant="secondary" size="sm" onClick={soon}>
            {t('list.join')}
          </Button>
        )}
        <Button variant="ghost" size="sm" to={P.tournament(x.id)}>
          {role === 'creator' || role === 'host'
            ? t('list.manage')
            : t('list.view')}
        </Button>
      </div>
    </Card>
  );
}
