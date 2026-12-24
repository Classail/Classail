'use client';

import { CircleAlert, Clock } from 'lucide-react';
import { PLAN_GRACE_DAYS, type MyPlan } from '@classail/contracts';
import { Notice, ProgressBar } from '@classail/ui';
import { useT } from '@classail/web-core/i18n';
import { ePlan } from '../../lib/i18n/messages/e-plan';
import { daysLeft } from '../../lib/plan';
import {
  PlanCompare,
  PlanContact,
  PlanMailButton,
} from '../../components/PlanParts';
import { dmy } from '../teacher/format';

const day = (iso: string) => dmy(Date.parse(iso));

/** Một mức đã dùng: nhãn, "2/3" và thanh; quá hạn mức (gói cũ hết hạn) thì đổi màu báo và có câu giải thích. */
function Usage({
  label,
  used,
  max,
  over,
}: {
  label: string;
  used: number;
  max: number;
  over?: string;
}) {
  const exceeded = used > max;
  return (
    <div className="plan-usage">
      <div className="plan-usage-head">
        <span>{label}</span>
        <span className={`num md ${exceeded ? 'hint-error' : ''}`}>
          {used}/{max}
        </span>
      </div>
      <div className={exceeded ? 'bar-over' : undefined}>
        <ProgressBar
          value={max > 0 ? (used / max) * 100 : used > 0 ? 100 : 0}
          label={`${label}: ${used}/${max}`}
        />
      </div>
      {exceeded && over && <p className="sm muted">{over}</p>}
    </div>
  );
}

/** Mục Gói trong Cài đặt (C-07, BRD mục 7.9): gói đang dùng, mức đã dùng, cách đăng ký hay gia hạn. */
export function PlanSection({ plan }: { plan: MyPlan }) {
  const t = useT(ePlan);
  const ended = plan.state === 'READ_ONLY';
  const { limits, used, expiresAt, graceEndsAt } = plan;
  const assigned = plan.assignedPlanName ?? plan.name;
  // Đang có tính năng Pro: hiện đủ mức dùng, không cần bảng so gói.
  const paid = plan.features.length > 0;
  const days = expiresAt ? daysLeft(expiresAt) : 0;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {plan.state === 'EXPIRING' && expiresAt && (
        <Notice
          tone="warning"
          icon={Clock}
          title={
            days <= 1
              ? t('section.expiringToday')
              : t('section.expiringTitle', { days })
          }
        >
          {t('section.expiringText', {
            date: day(expiresAt),
            grace: PLAN_GRACE_DAYS,
          })}
        </Notice>
      )}
      {plan.state === 'GRACE' && expiresAt && graceEndsAt && (
        <Notice
          tone="warning"
          icon={Clock}
          title={t('section.graceTitle', { date: day(expiresAt) })}
        >
          {t('section.graceText', { grace: day(graceEndsAt) })}
        </Notice>
      )}
      {ended && expiresAt && (
        <Notice
          tone="danger"
          icon={CircleAlert}
          title={t('section.endedTitle', {
            plan: assigned,
            date: day(expiresAt),
          })}
        >
          {t('section.endedText')}
        </Notice>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span className="sm muted">{t('section.current')}</span>
        <h3 className="h1">{plan.name}</h3>
        <span className="sm muted">
          {ended
            ? graceEndsAt && t('section.since', { date: day(graceEndsAt) })
            : expiresAt
              ? t('section.expiresOn', { date: day(expiresAt) })
              : t('section.forever')}
        </span>
      </div>
      <div className="plan-usages">
        <Usage
          label={t('section.usedClasses')}
          used={used.classes}
          max={limits.maxClasses}
          over={t('section.overClasses', { max: limits.maxClasses })}
        />
        <Usage
          label={t('section.usedLearners')}
          used={used.learners}
          max={limits.maxLearners}
          over={t('section.overLearners')}
        />
        {limits.maxConcurrentLive > 0 && (
          <Usage
            label={t('section.usedLive')}
            used={used.concurrentLive}
            max={limits.maxConcurrentLive}
          />
        )}
        {limits.aiCallsPerMonth > 0 && (
          <Usage
            label={t('section.usedAi')}
            used={used.aiCallsThisMonth}
            max={limits.aiCallsPerMonth}
          />
        )}
      </div>
      {ended && (
        <div>
          <h3 className="h3">{t('section.lockedTitle')}</h3>
          <ul className="plan-locked">
            <li>{t('section.locked.gradebook')}</li>
            <li>{t('section.locked.tools')}</li>
            <li>{t('section.locked.lms')}</li>
          </ul>
        </div>
      )}
      <hr className="plan-rule" />
      {!paid && !ended && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h3 className="h3">{t('section.proAdds')}</h3>
          <PlanCompare />
        </div>
      )}
      <PlanContact kind={ended ? 'again' : paid ? 'renew' : 'use'} />
      <div>
        <PlanMailButton renew={ended || paid} />
      </div>
    </div>
  );
}
