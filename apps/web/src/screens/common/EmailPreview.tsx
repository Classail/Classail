'use client';

import { useParams } from '@classail/web-core/router';
import { Button } from '@classail/ui';
import { P } from '../../routes';
import { NotFoundPage } from './StatusPages';
import { useT } from '@classail/web-core/i18n';
import { aAccount } from '../../lib/i18n/messages/a-account';

type MailId = 'invitation' | 'activation' | 'verify' | 'reset';
type Mail = { to: string; href: string };

/** Hạn liên kết: mời 7 ngày, kích hoạt 7 ngày (04/11/2026); mã và liên kết xác minh, đặt lại 1 giờ (Email OTP Expiration của Supabase, 01/12/2026). Chữ ở `aAccount.email`. */
const MAILS: Record<MailId, Mail> = {
  invitation: {
    to: 'minh.tran@hcmus.edu.vn',
    href: P.invitation('mem_sm_minh'),
  },
  activation: {
    to: 'khanh.hg@csc.hcmus.edu.vn',
    href: P.activate('tk_khanh'),
  },
  verify: {
    to: 'ban@hcmus.edu.vn',
    href: P.verifyEmail('ban@hcmus.edu.vn'),
  },
  reset: {
    to: 'ha.nt@hcmus.edu.vn',
    href: P.reset,
  },
};

const isMailId = (id: string): id is MailId => Object.hasOwn(MAILS, id);

/** E-01..E-04 Xem trước email hệ thống (khung 640). Bản demo không gửi email thật. */
export function EmailPreviewPage() {
  const { id = '' } = useParams();
  const t = useT(aAccount);
  if (!isMailId(id)) return <NotFoundPage />;
  const m = MAILS[id];
  const body = [t(`email.${id}.body1`), t(`email.${id}.body2`)].filter(Boolean);
  return (
    <div
      className="aq"
      style={{
        minHeight: '100vh',
        // Nền cát trơn của khung email (theme cát trắng, DESIGN.md §2b; không còn họa tiết chấm).
        background: 'var(--side-bg)',
        padding: '32px 16px',
        display: 'flex',
        justifyContent: 'center',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 640,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
            padding: '0 4px 16px',
          }}
        >
          <span className="cap muted">
            {t('email.kind', { tag: t(`email.${id}.tag`) })}
          </span>
          <span className="sm">
            <span className="muted">{t('email.to')}</span> {m.to}
          </span>
          <span className="sm">
            <span className="muted">{t('email.subject')}</span>{' '}
            <span className="md">{t(`email.${id}.subject`)}</span>
          </span>
        </div>
        <div
          className="card"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            overflow: 'hidden',
            borderRadius: 14,
          }}
        >
          {/* Đầu email 600 × 140 có dải sóng (public/email/header.png), giống mẫu email Supabase Auth. */}
          <img
            src="/email/header.png"
            alt="Classail"
            width={600}
            height={140}
            style={{ display: 'block', width: '100%', height: 'auto' }}
          />
          <div
            style={{
              padding: '0 32px',
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
            }}
          >
            <h1 className="h2">{t(`email.${id}.title`)}</h1>
            {body.map((text) => (
              <p key={text}>{text}</p>
            ))}
            <div style={{ padding: '4px 0' }}>
              <Button to={m.href}>{t(`email.${id}.cta`)}</Button>
            </div>
            <p className="sm muted">{t(`email.${id}.note`)}</p>
          </div>
          {/* Chân email trong thẻ, ngăn bằng nét đứt màu cát */}
          <p
            className="cap muted"
            style={{
              marginTop: 16,
              padding: '14px 32px',
              borderTop: '1px dashed var(--border)',
            }}
          >
            {t('email.footer')}
          </p>
        </div>
        <p
          className="cap muted"
          style={{ padding: '8px 4px 0', textAlign: 'center' }}
        >
          {t('email.demo')}
        </p>
      </div>
    </div>
  );
}
