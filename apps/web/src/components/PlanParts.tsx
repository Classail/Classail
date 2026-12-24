'use client';

import { Check, Mail } from 'lucide-react';
import { Ic, btnClass } from '@classail/ui';
import { useMe } from '@classail/web-core/session';
import { useT } from '@classail/web-core/i18n';
import { ePlan } from '../lib/i18n/messages/e-plan';
import { PLAN_OFFER } from '../lib/plan';
import { SUPPORT_EMAIL, supportMailto } from '../lib/support';

/** Bảng so gói Miễn phí và Cá nhân Pro; `short` chỉ giữ năm dòng đầu (hộp giới thiệu trên điện thoại). */
export function PlanCompare({ short = false }: { short?: boolean }) {
  const t = useT(ePlan);
  const yes = (
    <span style={{ color: 'var(--success)', display: 'inline-flex' }}>
      <Ic i={Check} size={18} />
      <span className="sr-only">{t('compare.yes')}</span>
    </span>
  );
  const no = t('compare.no');
  const rows: [string, React.ReactNode, React.ReactNode][] = [
    [t('compare.classes'), PLAN_OFFER.free.classes, PLAN_OFFER.pro.classes],
    [t('compare.learners'), PLAN_OFFER.free.learners, PLAN_OFFER.pro.learners],
    [t('compare.gradebook'), no, yes],
    [t('compare.roster'), no, yes],
    [t('compare.live'), no, yes],
    [t('compare.antiCheat'), no, yes],
    [
      t('compare.lms'),
      no,
      t('compare.lmsCount', { count: PLAN_OFFER.pro.lms }),
    ],
  ];
  return (
    <table className="table plan-compare">
      <thead>
        <tr>
          <th scope="col">
            <span className="sr-only">{t('compare.feature')}</span>
          </th>
          <th scope="col">{t('freeName')}</th>
          <th scope="col">{t('proName')}</th>
        </tr>
      </thead>
      <tbody>
        {(short ? rows.slice(0, 5) : rows).map(([name, free, pro]) => (
          <tr key={name}>
            <th scope="row">{name}</th>
            <td className="muted">{free}</td>
            <td className="md">{pro}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Cách đăng ký hay gia hạn: chưa thu tiền trong hệ thống, viết thư cho đội vận hành (BRD mục 7.9). */
export function PlanContact({ kind }: { kind: 'use' | 'renew' | 'again' }) {
  const t = useT(ePlan);
  const email = useMe()?.email ?? '';
  return (
    <p>
      {t(`contact.${kind}`)}{' '}
      {SUPPORT_EMAIL ? (
        <>
          {t('contact.mailBefore')}{' '}
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>,{' '}
          {t('contact.mailAfter')}{' '}
        </>
      ) : (
        <>{t('contact.noMail')} </>
      )}
      <strong>{email}</strong>. {t('contact.free')}
    </p>
  );
}

/** Nút mở thư soạn sẵn; môi trường chưa đặt email hỗ trợ thì không có nút (câu ở PlanContact đã nói liên hệ ai). */
export function PlanMailButton({ renew = false }: { renew?: boolean }) {
  const t = useT(ePlan);
  const email = useMe()?.email ?? '';
  if (!SUPPORT_EMAIL) return null;
  return (
    <a
      className={btnClass({ variant: 'primary' })}
      href={supportMailto(
        t(renew ? 'contact.subjectRenew' : 'contact.subject'),
        t('contact.body', { email }),
      )}
    >
      <Ic i={Mail} size={18} />
      {t(renew ? 'writeRenew' : 'write')}
    </a>
  );
}
