'use client';

import { CircleAlert, Clock } from 'lucide-react';
import { Ic } from '@classail/ui';
import { useT } from '@classail/web-core/i18n';
import { ePlan } from '../lib/i18n/messages/e-plan';
import { daysLeft, usePlan } from '../lib/plan';
import { useSettingsDialog } from '../lib/settingsDialog';
import { dmy } from '../screens/teacher/format';

/**
 * Dải nhắc gói cá nhân ở đầu trang giảng dạy (RB-126): sắp hết hạn và đang ân hạn hiện ở mọi trang; đã về Miễn phí chỉ
 * hiện ở trang lớp và môn học (`onClasses`), nơi có tính năng bị khoá.
 */
export function PlanBanner({ onClasses }: { onClasses: boolean }) {
  const { plan } = usePlan();
  const openSettings = useSettingsDialog((s) => s.open);
  const t = useT(ePlan);
  if (!plan?.expiresAt || plan.state === 'ACTIVE' || plan.state === 'NONE')
    return null;
  const ended = plan.state === 'READ_ONLY';
  if (ended && !onClasses) return null;
  const name = plan.assignedPlanName ?? plan.name;
  const date = dmy(Date.parse(plan.expiresAt));
  const days = daysLeft(plan.expiresAt);
  const text = ended
    ? t('banner.ended', { plan: name })
    : plan.state === 'GRACE'
      ? t('banner.grace', {
          plan: name,
          date,
          grace: plan.graceEndsAt ? dmy(Date.parse(plan.graceEndsAt)) : date,
        })
      : days <= 1
        ? t('banner.expiringToday', { plan: name })
        : t('banner.expiring', { plan: name, days, date });
  return (
    <div
      role="status"
      className={`plan-banner tone-${ended ? 'danger' : 'warning'}`}
    >
      <Ic i={ended ? CircleAlert : Clock} size={18} />
      <span>
        {text}{' '}
        <button
          type="button"
          className="link-button"
          onClick={() => openSettings('plan')}
        >
          {t('see')}
        </button>
      </span>
    </div>
  );
}
