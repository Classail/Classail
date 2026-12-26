'use client';

import { useState } from 'react';
import { ChartColumn, History, KeyRound } from 'lucide-react';
import {
  Button,
  EmptyState,
  IllNoAssignments,
  SelectField,
  SkelCards,
} from '@classail/ui';
import { useApiQuery } from '@classail/web-core/query';
import { useMe } from '@classail/web-core/session';
import { useT } from '@classail/web-core/i18n';
import { PageShell } from '../../shells';
import { P } from '../../routes';
import { cLearner } from '../../lib/i18n/messages/c-learner';
import { Gate } from '../teacher/Gate';
import {
  AssignmentCard,
  fetchMyAssignments,
  fetchMyClasses,
  phaseOf,
} from './data';

/**
 * Bài được giao cho mình ở mọi nhóm (`/learn`, S-01 cũ), mở từ "Mọi bài" ở Trang chủ: lọc theo nhóm và trạng thái;
 * điểm và lịch sử của mình là hai nút ở đầu trang.
 */
export function MyAssignments() {
  const [group, setGroup] = useState('all');
  const [status, setStatus] = useState('all');
  const me = useMe();
  const t = useT(cLearner);
  const q = useApiQuery(
    ['my-assignments', me?.id],
    async () => {
      const [rows, groups] = await Promise.all([
        fetchMyAssignments(),
        fetchMyClasses(),
      ]);
      return { rows, groups };
    },
    { enabled: !!me, isEmpty: (d) => d.rows.length === 0 },
  );
  const rows = (q.data?.rows ?? []).filter(
    (r) =>
      (group === 'all' || r.classId === group) &&
      (status === 'all' || phaseOf(r) === status),
  );
  return (
    <PageShell
      title={t('home.assigned')}
      actions={
        <>
          <Button to={P.history} variant="secondary" icon={History}>
            {t('history.title')}
          </Button>
          <Button to={P.myGrades} variant="secondary" icon={ChartColumn}>
            {t('grades.title')}
          </Button>
        </>
      }
    >
      <Gate
        state={q.state}
        retry={q.retry}
        apiError={q.error}
        error={{ title: t('home.errorTitle'), text: t('home.errorText') }}
        loading={<SkelCards n={3} />}
        empty={
          <EmptyState
            illustration={<IllNoAssignments />}
            title={t('home.emptyTitle')}
            text={t('home.emptyText')}
            action={
              <Button to={P.joinClass()} icon={KeyRound}>
                {t('common.joinByCode')}
              </Button>
            }
          />
        }
      >
        <div className="filter-row">
          <SelectField
            label={t('home.classLabel')}
            value={group}
            onChange={(e) => setGroup(e.target.value)}
            options={[
              { value: 'all', label: t('home.allClasses') },
              ...(q.data?.groups ?? []).map((c) => ({
                value: c.id,
                label: c.name,
              })),
            ]}
          />
          <SelectField
            label={t('home.statusLabel')}
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            options={[
              { value: 'all', label: t('home.allStatuses') },
              { value: 'todo', label: t('home.statusTodo') },
              { value: 'doing', label: t('home.statusDoing') },
              { value: 'waiting', label: t('home.statusWaiting') },
              { value: 'closed', label: t('home.statusClosed') },
            ]}
          />
        </div>
        {rows.length === 0 ? (
          <p className="muted">{t('home.noMatch')}</p>
        ) : (
          <div className="group-grid">
            {rows.map((r) => (
              <AssignmentCard key={r.id} r={r} />
            ))}
          </div>
        )}
      </Gate>
    </PageShell>
  );
}
