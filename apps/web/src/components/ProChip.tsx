'use client';

import { useT } from '@classail/web-core/i18n';
import { ePlan } from '../lib/i18n/messages/e-plan';

/** Nhãn "Pro" cạnh tính năng gói đang dùng chưa có; bấm vào tính năng thì mở hộp giới thiệu gói (PlanDialog). */
export function ProChip() {
  const t = useT(ePlan);
  return <span className="badge pro-chip">{t('pro')}</span>;
}
