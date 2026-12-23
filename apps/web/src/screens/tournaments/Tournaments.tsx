'use client';

import { useState } from 'react';
import { KeyRound, Plus } from 'lucide-react';
import type {
  ClassSummary,
  JoinTournamentResponse,
  MyClassView,
  Paginated,
  TournamentStatus,
  TournamentSummary,
} from '@classail/contracts';
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  IllNoResults,
  SkelCards,
  toast,
} from '@classail/ui';
import { api, errorMessage } from '@classail/web-core/api';
import { useT } from '@classail/web-core/i18n';
import { useApiQuery } from '@classail/web-core/query';
import { Link, useNavigate, useSearchParams } from '@classail/web-core/router';
import { useMe, useSession } from '@classail/web-core/session';
import { P } from '../../routes';
import { gTournaments } from '../../lib/i18n/messages/g-tournaments';
import { useIsMobile } from '../../lib/useIsMobile';
import {
  ScopeLine,
  TournamentFrame,
  TournamentStatusBadge,
  useCanCreate,
  viewerRoleOf,
} from './common';
import s from './tournaments.module.css';

const GROUPS = [
  { status: 'RUNNING', key: 'list.groupRunning' },
  { status: 'REGISTRATION', key: 'list.groupRegistration' },
  { status: 'ENDED', key: 'list.groupEnded' },
] as const satisfies readonly { status: TournamentStatus; key: string }[];

/**
 * Danh sách giải của tổ chức và các lớp mình thuộc về (F61, BR-31, RB-111).
 * Lọc theo phạm vi bằng `?scope=org` hoặc `?scope=<id lớp>` (nút Giải đấu ở trang lớp mở sẵn bộ lọc lớp đó).
 * Điện thoại: dải chip lọc cuộn ngang, nút Nhập mã giải dính ở đáy; người học chưa có giải nào thì nút nằm trong khung rỗng.
 */
export default function Tournaments() {
  const t = useT(gTournaments);
  const nav = useNavigate();
  const me = useMe();
  const mode = useSession((st) => st.mode);
  const canCreate = useCanCreate();
  // Cùng mốc với TournamentFrame: dưới mốc này nút hành động của người học nằm ở chân màn.
  const mobile = useIsMobile();
  const [params, setParams] = useSearchParams();
  const scope = params.get('scope') ?? 'all';
  const [joiningId, setJoiningId] = useState<string | null>(null);

  const q = useApiQuery(['tournaments', me?.activeOrgId ?? ''], () =>
    api<TournamentSummary[]>('/tournaments'),
  );
  const classesQuery = useApiQuery(
    ['tournaments-filter-classes', mode, me?.activeOrgId ?? ''],
    async (): Promise<{ id: string; label: string }[]> => {
      if (mode === 'admin') return [];
      if (mode === 'teacher') {
        const page = await api<Paginated<ClassSummary>>('/classes', {
          query: { archived: false, pageSize: 100 },
        });
        return page.data.map((c) => ({ id: c.id, label: c.name }));
      }
      const mine = await api<MyClassView[]>('/me/classes');
      return mine
        .filter((c) => !c.archived)
        .map((c) => ({ id: c.id, label: c.name }));
    },
    { enabled: !!me?.activeOrgId },
  );

  const visible = q.data ?? [];
  const shown =
    scope === 'all'
      ? visible
      : scope === 'org'
        ? visible.filter((x) => x.scope === 'ORG')
        : visible.filter((x) => x.classId === scope);

  const scopes =
    mode === 'admin'
      ? []
      : [{ id: 'org', label: t('scope.org') }, ...(classesQuery.data ?? [])];

  const setScope = (id: string) =>
    setParams(id === 'all' ? {} : { scope: id }, { replace: true });

  const handleJoin = async (tournamentId: string) => {
    if (joiningId) return;
    setJoiningId(tournamentId);
    try {
      const res = await api<JoinTournamentResponse>(
        `/tournaments/${tournamentId}/join`,
        { method: 'POST', body: {} },
      );
      toast(t('list.joinedToast'));
      void q.reload();
      nav(P.tournament(res.tournamentId));
    } catch (e) {
      toast(errorMessage(e, t('list.joinFailed')), 'danger');
    } finally {
      setJoiningId(null);
    }
  };

  const learnerEmptyMobile =
    mobile &&
    mode === 'learner' &&
    scope === 'all' &&
    q.state === 'ready' &&
    shown.length === 0;

  const actions = learnerEmptyMobile ? undefined : (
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

      {q.state === 'loading' && <SkelCards n={3} />}
      {q.state === 'error' && (
        <ErrorState title={t('list.loadFailed')} onRetry={q.retry} />
      )}
      {learnerEmptyMobile && (
        <Card>
          <EmptyState
            illustration={<IllNoResults />}
            title={t('list.emptyTitle')}
            text={t('list.emptyLearner')}
            action={
              <Button icon={KeyRound} to={P.tournamentJoin()}>
                {t('list.joinByCode')}
              </Button>
            }
          />
        </Card>
      )}
      {!learnerEmptyMobile && q.state === 'ready' && shown.length === 0 && (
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
      )}
      {q.state === 'ready' &&
        shown.length > 0 &&
        GROUPS.map((g) => {
          const items = shown.filter((x) => x.status === g.status);
          if (items.length === 0) return null;
          return (
            <section key={g.status} className={s.group}>
              <h2 className={`h2 ${s.groupTitle}`}>{t(g.key)}</h2>
              <ul className={s.rows}>
                {items.map((x) => (
                  <Row
                    key={x.id}
                    tournament={x}
                    joining={joiningId === x.id}
                    onJoin={() => void handleJoin(x.id)}
                  />
                ))}
              </ul>
            </section>
          );
        })}
    </TournamentFrame>
  );
}

function Row({
  tournament: x,
  joining,
  onJoin,
}: {
  tournament: TournamentSummary;
  joining: boolean;
  onJoin: () => void;
}) {
  const t = useT(gTournaments);
  const role = viewerRoleOf(x.viewer);
  const hostNames = x.hosts.map((h) => h.name).join(', ');
  return (
    <Card as="li" className={s.row}>
      <div className={s.rowMain}>
        <h3 className="h3">
          <Link to={P.tournament(x.id)} className={s.rowName}>
            {x.name}
          </Link>
        </h3>
        <ScopeLine scope={x.scope} className={x.className} />
        <p className="sm muted">
          {x.roundCount > 0
            ? t('list.meta', {
                players: x.playerCount,
                rounds: x.roundCount,
              })
            : t('list.noRounds', { players: x.playerCount })}
          {hostNames ? `. ${t('list.hosts', { names: hostNames })}` : ''}
        </p>
      </div>
      <div className={s.rowSide}>
        <div className={s.rowBadges}>
          <TournamentStatusBadge status={x.status} />
          {role === 'player' && x.viewer.joined && (
            <Badge tone="success">{t('list.joined')}</Badge>
          )}
        </div>
        <div className={s.rowButtons}>
          {role === 'player' &&
            !x.viewer.joined &&
            x.status === 'REGISTRATION' && (
              <Button
                variant="secondary"
                size="sm"
                disabled={joining}
                onClick={onJoin}
              >
                {t('list.join')}
              </Button>
            )}
          <Button variant="ghost" size="sm" to={P.tournament(x.id)}>
            {role === 'creator' || role === 'host'
              ? t('list.manage')
              : t('list.view')}
          </Button>
        </div>
      </div>
    </Card>
  );
}
