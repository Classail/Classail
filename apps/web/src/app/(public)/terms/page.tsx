'use client';

import { PublicShell } from '@/shells/PublicShell';
import { useT } from '@aquora/web-core/i18n';
import { gPrivacy } from '@/lib/i18n/messages/g-privacy';
import {
  LEGAL_TERMS_EFFECTIVE_DATE,
  LEGAL_TERMS_VERSION,
} from '@aquora/contracts';

export default function TermsPage() {
  const t = useT(gPrivacy);
  return (
    <PublicShell width={900}>
      <article style={{ padding: 24 }}>
        <h1 className="h1">{t('terms.title')}</h1>
        <p>
          {t('terms.version', {
            version: LEGAL_TERMS_VERSION,
            date: LEGAL_TERMS_EFFECTIVE_DATE,
          })}
        </p>
        <p>{t('terms.intro')}</p>
        <h2 className="h3">{t('terms.accountTitle')}</h2>
        <p>{t('terms.accountBody')}</p>
        <h2 className="h3">{t('terms.dataTitle')}</h2>
        <p>{t('terms.dataBody')}</p>
        <h2 className="h3">{t('terms.changesTitle')}</h2>
        <p>{t('terms.changesBody')}</p>
      </article>
    </PublicShell>
  );
}
