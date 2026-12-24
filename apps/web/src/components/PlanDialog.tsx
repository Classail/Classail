'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { Button, Dialog } from '@classail/ui';
import { useSession } from '@classail/web-core/session';
import { useT } from '@classail/web-core/i18n';
import { ePlan } from '../lib/i18n/messages/e-plan';
import { usePlan, usePlanDialog } from '../lib/plan';
import { useIsMobile } from '../lib/useIsMobile';
import { PlanCompare, PlanContact, PlanMailButton } from './PlanParts';

/** Hộp giới thiệu Cá nhân Pro theo tính năng vừa bấm; mở bằng `usePlanDialog().open(tính năng)`, gắn ở Providers. */
export function PlanDialog() {
  const feature = usePlanDialog((s) => s.feature);
  const close = usePlanDialog((s) => s.close);
  const signedIn = useSession((s) => s.status) !== 'anonymous';
  const { plan } = usePlan();
  const mobile = useIsMobile(768);
  const pathname = usePathname();
  const t = useT(ePlan);
  // Sang trang khác thì đóng, không để hộp đè lên trang mới.
  useEffect(() => close(), [pathname, close]);
  if (!feature || !signedIn) return null;
  const ended = plan?.state === 'READ_ONLY';
  return (
    <Dialog
      title={t(`intro.${feature}.title`)}
      width={580}
      onClose={close}
      actions={
        <>
          <Button variant="ghost" onClick={close}>
            {t('later')}
          </Button>
          <PlanMailButton renew={ended} />
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <p>{t(`intro.${feature}.text`)}</p>
        <PlanCompare short={mobile} />
        <PlanContact kind={ended ? 'again' : 'use'} />
      </div>
    </Dialog>
  );
}
