'use client';

import { KeyRound } from 'lucide-react';
import {
  Button,
  EmptyState,
  ErrorState,
  IllNoClasses,
  Notice,
  SkelCards,
} from '@classail/ui';
import { useSearchParams } from '@classail/web-core/router';
import { useApiQuery } from '@classail/web-core/query';
import { useMe } from '@classail/web-core/session';
import { useT } from '@classail/web-core/i18n';
import { PageShell } from '../../shells';
import { GroupFlag } from '../../components/GroupFlag';
import { eGroups } from '../../lib/i18n/messages/e-groups';
import { P } from '../../routes';
import {
  AssignmentCard,
  fetchMyAssignments,
  fetchMyClasses,
  inClass,
} from '../learner/data';

/**
 * Một nhóm mình tham gia (`/learn/classes?id=`): chủ nhóm, số thành viên và bài được giao cho mình. Trang tạm cho tới
 * khi có trang nhóm chung cho mọi vai trò (BRD mục 7.12, đợt 2).
 */
export function JoinedGroup() {
  const me = useMe();
  const [params] = useSearchParams();
  const id = params.get('id') ?? '';
  const t = useT(eGroups);
  const q = useApiQuery(
    ['joined-group', me?.id, id],
    async () => {
      const [groups, rows] = await Promise.all([
        fetchMyClasses(),
        fetchMyAssignments(),
      ]);
      const group = groups.find((g) => g.id === id) ?? null;
      return {
        group,
        rows: group ? rows.filter((r) => inClass(r, group)) : [],
      };
    },
    { enabled: !!me },
  );
  const crumb = { label: t('title'), to: P.groups };
  const group = q.data?.group;

  if (!group)
    return (
      <PageShell title={t('title')}>
        {q.state === 'loading' ? (
          <SkelCards n={3} />
        ) : q.state === 'error' ? (
          <ErrorState title={t('joinedPage.loadFailed')} onRetry={q.retry} />
        ) : (
          <EmptyState
            illustration={<IllNoClasses size={160} />}
            title={t('joinedPage.notFoundTitle')}
            text={t('joinedPage.notFound')}
            action={
              <span style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <Button to={P.joinClass()} icon={KeyRound}>
                  {t('join')}
                </Button>
                <Button to={P.groups} variant="secondary">
                  {t('joinedPage.back')}
                </Button>
              </span>
            }
          />
        )}
      </PageShell>
    );

  return (
    <PageShell
      title={group.name}
      crumb={crumb}
      heading={
        <div className="group-head">
          <GroupFlag id={group.id} size={60} />
          <div className="row-text">
            <h1 className="h1">{group.name}</h1>
            <p className="muted">
              {t('joinedPage.owner', {
                name: group.teacherName,
                count: group.memberCount,
              })}
            </p>
          </div>
        </div>
      }
    >
      {group.archived && (
        <Notice tone="info" title={t('joinedPage.archived')} />
      )}
      <section className="page-section" aria-labelledby="joined-work">
        <h2 id="joined-work" className="h2">
          {t('joinedPage.assignments')}
        </h2>
        {q.data?.rows.length ? (
          <div className="group-grid">
            {q.data.rows.map((r) => (
              <AssignmentCard key={r.id} r={r} showClass={false} />
            ))}
          </div>
        ) : (
          <p className="muted">{t('joinedPage.noAssignments')}</p>
        )}
      </section>
      <p className="sm muted">{t('joinedPage.privacy')}</p>
    </PageShell>
  );
}
