'use client';

import type { OrgPlanUsage, PlanState } from '@classail/contracts';
import { Notice } from '@classail/ui';
import { api } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { useT } from '@classail/web-core/i18n';
import { cAdmin } from '@/lib/i18n/messages/c-admin';
import { fmtDate } from './hooks';

type WarnState = Extract<PlanState, 'EXPIRING' | 'GRACE' | 'READ_ONLY'>;

const TONE: Record<WarnState, 'warning' | 'danger'> = {
  EXPIRING: 'warning',
  GRACE: 'warning',
  READ_ONLY: 'danger',
};

const isWarn = (state: PlanState): state is WarnState => state in TONE;

/**
 * Cảnh báo gói dịch vụ cho quản trị tổ chức (F69, RB-117): sắp hết hạn, đang ân hạn 7 ngày, đã chỉ đọc. Gói còn hạn,
 * chưa gán gói hay tải lỗi thì không hiện gì (không chặn trang Thành viên).
 */
export function PlanBanner({ orgId }: { orgId: string | null }) {
  const t = useT(cAdmin);
  const q = useApiQuery(
    ['org-plan', orgId],
    () => api<OrgPlanUsage>(`/organizations/${orgId}/plan`),
    { enabled: !!orgId },
  );
  const usage = q.data;
  if (!usage || !isWarn(usage.state)) return null;
  const vars = {
    plan: usage.planName ?? '',
    expires: usage.expiresAt ? fmtDate(usage.expiresAt) : '',
    graceEnds: usage.graceEndsAt ? fmtDate(usage.graceEndsAt) : '',
  };
  return (
    <Notice
      tone={TONE[usage.state]}
      title={t(`plan.${usage.state}.title`, vars)}
    >
      {t(`plan.${usage.state}.text`, vars)}
    </Notice>
  );
}
