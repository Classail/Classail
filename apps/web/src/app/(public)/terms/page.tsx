'use client';

import { PublicShell } from '@/shells/PublicShell';
import { LegalDocument } from '@/screens/common/LegalDocument';
import { useT } from '@classail/web-core/i18n';
import { gPrivacy } from '@/lib/i18n/messages/g-privacy';
import {
  LEGAL_TERMS_EFFECTIVE_DATE,
  LEGAL_TERMS_VERSION,
} from '@classail/contracts';

export default function TermsPage() {
  const t = useT(gPrivacy);
  return (
    <PublicShell width={900} top guestNavOnPhone={false}>
      <LegalDocument
        title={t('terms.title')}
        meta={t('terms.version', {
          version: LEGAL_TERMS_VERSION,
          date: LEGAL_TERMS_EFFECTIVE_DATE,
        })}
        intro={t('terms.intro')}
        sections={[
          { title: t('terms.accountTitle'), body: t('terms.accountBody') },
          { title: t('terms.dataTitle'), body: t('terms.dataBody') },
          { title: t('terms.changesTitle'), body: t('terms.changesBody') },
        ]}
      />
    </PublicShell>
  );
}
