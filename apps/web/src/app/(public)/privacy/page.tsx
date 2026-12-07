'use client';

import { PublicShell } from '@/shells/PublicShell';
import { useT } from '@aquora/web-core/i18n';
import { gPrivacy } from '@/lib/i18n/messages/g-privacy';
import {
  LEGAL_TERMS_EFFECTIVE_DATE,
  LEGAL_TERMS_VERSION,
} from '@aquora/contracts';

export default function PrivacyPage() {
  const t = useT(gPrivacy);
  return (
    <PublicShell width={900}>
      <article style={{ padding: 24 }}>
        <h1 className="h1">{t('privacy.title')}</h1>
        <p>
          {t('privacy.version', {
            version: LEGAL_TERMS_VERSION,
            date: LEGAL_TERMS_EFFECTIVE_DATE,
          })}
        </p>
        <p>{t('privacy.intro')}</p>
        <h2 className="h3">{t('privacy.dataTitle')}</h2>
        <p>{t('privacy.dataBody')}</p>
        <h2 className="h3">{t('privacy.accessTitle')}</h2>
        <p>{t('privacy.accessBody')}</p>
        <h2 className="h3">{t('privacy.storageTitle')}</h2>
        <p>{t('privacy.storageBody')}</p>
        <h2 className="h3">{t('privacy.retentionTitle')}</h2>
        <p>{t('privacy.retentionBody')}</p>
        <h2 className="h3">{t('privacy.contactTitle')}</h2>
        <p>{t('privacy.contactBody')}</p>
      </article>
    </PublicShell>
  );
}
