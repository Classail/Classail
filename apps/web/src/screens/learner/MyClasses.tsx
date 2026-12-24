'use client';

import type { MyClassView } from '@classail/contracts';
import { LogIn, School } from 'lucide-react';
import {
  Button,
  EmptyState,
  ErrorState,
  IllNoClasses,
  SkelCards,
  StatusBadge,
} from '@classail/ui';
import { LearnerShell } from '../../shells';
import { useApiQuery } from '@classail/web-core/query';
import { useMe } from '@classail/web-core/session';
import { P } from '../../routes';
import { useT } from '@classail/web-core/i18n';
import { cLearner } from '../../lib/i18n/messages/c-learner';
import {
  AssignmentCard,
  fetchMyAssignments,
  fetchMyClasses,
  inClass,
} from './data';

/** S-11 Lớp của tôi: lớp đang học và đã lưu trữ; chỉ thấy bài của mình và số người học. */
export function MyClasses() {
  const me = useMe();
  const t = useT(cLearner);
  const q = useApiQuery(
    ['my-classes', me?.id],
    async () => {
      const [myClasses, rows] = await Promise.all([
        fetchMyClasses(),
        fetchMyAssignments(),
      ]);
      return { myClasses, rows };
    },
    { enabled: !!me, isEmpty: (x) => x.myClasses.length === 0 },
  );
  const back = (
    <Button to={P.learnerHome} variant="secondary" full>
      {t('common.backHome')}
    </Button>
  );
  const shell = (children: React.ReactNode, footer?: React.ReactNode) => (
    <LearnerShell title={t('classes.title')} active="classes" footer={footer}>
      {children}
    </LearnerShell>
  );

  if (q.state === 'loading') return shell(<SkelCards n={3} />);
  if (q.state === 'error')
    return shell(
      <ErrorState
        title={t('classes.errorTitle')}
        text={t('classes.errorText')}
        onRetry={q.retry}
      />,
    );
  if (q.state === 'empty')
    return shell(
      <EmptyState
        illustration={<IllNoClasses size={160} />}
        icon={School}
        title={t('classes.emptyTitle')}
        text={t('classes.emptyText')}
        action={
          <Button to={P.joinClass()} icon={LogIn}>
            {t('common.joinByCode')}
          </Button>
        }
      />,
    );

  const d = q.data ?? { myClasses: [], rows: [] };
  const active = d.myClasses.filter((c) => !c.archived);
  const archived = d.myClasses.filter((c) => c.archived);
  const block = (c: MyClassView) => {
    const rows = d.rows.filter((r) => inClass(r, c));
    return (
      <section
        key={c.id}
        style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
      >
        <div
          className="card"
          style={{
            padding: '14px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: 8,
              alignItems: 'flex-start',
            }}
          >
            <h2 className="h3">{c.name}</h2>
            <StatusBadge
              kind={c.archived ? 'class-archived' : 'class-active'}
            />
          </div>
          <p className="sm muted">
            {t(`classes.ownerLine.${c.kind ?? 'CLASS'}`, {
              teacher: c.teacherName,
              count: c.memberCount,
            })}
          </p>
          {c.archived && <p className="sm">{t('classes.archivedNote')}</p>}
        </div>
        <span className="label">{t('classes.classAssignments')}</span>
        {rows.length === 0 ? (
          <p className="sm muted">{t('classes.noAssignments')}</p>
        ) : (
          rows.map((r) => <AssignmentCard key={r.id} r={r} showClass={false} />)
        )}
      </section>
    );
  };

  return shell(
    <>
      {active.map(block)}
      {archived.length > 0 && (
        <>
          <span className="label">{t('classes.archived')}</span>
          {archived.map(block)}
        </>
      )}
      <p className="cap muted">{t('classes.privacy')}</p>
      <Button to={P.joinClass()} variant="secondary" icon={LogIn}>
        {t('common.joinByCode')}
      </Button>
    </>,
    back,
  );
}
