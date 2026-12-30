'use client';

import { KeyRound, Plus } from 'lucide-react';
import {
  Button,
  Card,
  EmptyState,
  IllNoClasses,
  SkelCards,
  StatusBadge,
} from '@classail/ui';
import { Link } from '@classail/web-core/router';
import { useApiQuery } from '@classail/web-core/query';
import { useMe } from '@classail/web-core/session';
import { useT } from '@classail/web-core/i18n';
import { aShell } from '@classail/web-core/i18n/messages/a-shell';
import { PageShell } from '../../shells';
import { GroupFlag } from '../../components/GroupFlag';
import { ProChip } from '../../components/ProChip';
import { useIsMobile } from '../../lib/useIsMobile';
import { FEATURES } from '../../lib/features';
import { usePlan } from '../../lib/plan';
import { useSettingsDialog } from '../../lib/settingsDialog';
import { eGroups } from '../../lib/i18n/messages/e-groups';
import { ePlan } from '../../lib/i18n/messages/e-plan';
import { P } from '../../routes';
import { Gate } from '../teacher/Gate';
import { GroupRow, GroupStatus, RoleChip } from './GroupRow';
import { PrivacyLabel } from './PrivacyLabel';
import { loadGroups, type GroupItem } from './data';

/** NH-07 Nhóm: nhóm mình quản lý (kèm hạn mức gói, RB-125) và nhóm mình tham gia, trong một trang (RB-149). */
export default function Groups() {
  const me = useMe();
  const t = useT(eGroups);
  const ts = useT(aShell);
  const { allows } = usePlan();
  const q = useApiQuery(['groups', me?.id], loadGroups, { enabled: !!me });
  const managed = q.data?.managed ?? [];
  const joined = q.data?.joined ?? [];

  return (
    <PageShell
      title={t('title')}
      sub={t('lead')}
      onClasses
      actions={
        <>
          {FEATURES.tournaments && (
            <Button to={P.tournaments()} variant="ghost">
              {ts('pageParent.tournaments')}
            </Button>
          )}
          {FEATURES.examRooms && (
            <Button to={P.examRooms} variant="ghost">
              {ts('pageParent.examRooms')}
            </Button>
          )}
          <Button to={P.subjects} variant="ghost">
            {t('subjects')}
            {!allows('SUBJECTS') && <ProChip />}
          </Button>
          <Button to={P.joinClass()} variant="secondary" icon={KeyRound}>
            {t('join')}
          </Button>
          <Button to={P.groupNew} icon={Plus}>
            {t('create')}
          </Button>
        </>
      }
    >
      <Gate
        state={q.state}
        retry={q.retry}
        apiError={q.error}
        error={{ title: t('loadFailed') }}
        loading={<SkelCards n={3} />}
      >
        <section className="page-section" aria-labelledby="groups-managed">
          <div className="page-section-head">
            <h2 id="groups-managed" className="h2">
              {t('managed')}
            </h2>
            <Quota used={q.data?.usedByPlan ?? 0} />
          </div>
          {managed.length === 0 ? (
            <Card>
              <EmptyState
                illustration={<IllNoClasses />}
                title={t('managedEmptyTitle')}
                text={t('managedEmpty')}
              />
            </Card>
          ) : (
            <GroupList items={managed} />
          )}
        </section>
        <section className="page-section" aria-labelledby="groups-joined">
          <h2 id="groups-joined" className="h2">
            {t('joined')}
          </h2>
          {joined.length === 0 ? (
            <Card>
              <EmptyState
                illustration={<IllNoClasses />}
                title={t('joinedEmptyTitle')}
                text={t('joinedEmpty')}
              />
            </Card>
          ) : (
            <GroupList items={joined} />
          )}
        </section>
      </Gate>
    </PageShell>
  );
}

function Quota({ used }: { used: number }) {
  const t = useT(eGroups);
  const tp = useT(ePlan);
  const { plan } = usePlan();
  const openSettings = useSettingsDialog((s) => s.open);
  if (!plan) return null;
  return (
    <p className="quota">
      <span>{t('quota.plan', { plan: plan.name })}</span>
      <span>
        <strong className="num">
          {used}/{plan.limits.maxClasses}
        </strong>{' '}
        {t('quota.groups')}
      </span>
      <span>
        <strong className="num">
          {plan.used.learners}/{plan.limits.maxLearners}
        </strong>{' '}
        {t('quota.members')}
      </span>
      <button
        type="button"
        className="link-button tap-link"
        onClick={() => openSettings('plan')}
      >
        {tp('see')}
      </button>
    </p>
  );
}

/** Máy tính: lưới thẻ; điện thoại: danh sách dòng, cả dòng là liên kết. */
function GroupList({ items }: { items: GroupItem[] }) {
  const t = useT(eGroups);
  const phone = useIsMobile(768);
  if (phone)
    return (
      <ul className="rows">
        {items.map((g) => (
          <li key={g.id}>
            <GroupRow group={g} />
          </li>
        ))}
      </ul>
    );
  return (
    <div className="group-grid">
      {items.map((g) => (
        <Link key={g.id} to={g.to} className="card group-card">
          <span className="group-card-top">
            <GroupFlag id={g.id} size={52} />
            <span className="row-text">
              <span className="h3">{g.name}</span>
              <span className="gmeta">
                {g.privacy && <PrivacyLabel privacy={g.privacy} />}
                <span>{t('members', { count: g.members })}</span>
              </span>
            </span>
          </span>
          <span className="group-card-end">
            {g.archived ? (
              <StatusBadge kind="class-archived" />
            ) : (
              <GroupStatus group={g} />
            )}
            <RoleChip role={g.role} />
          </span>
        </Link>
      ))}
    </div>
  );
}
