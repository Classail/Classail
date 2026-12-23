'use client';

import { PublicShell } from '@/shells/PublicShell';
import { LegalDocument } from '@/screens/common/LegalDocument';
import { useT } from '@classail/web-core/i18n';
import { gPrivacy } from '@/lib/i18n/messages/g-privacy';
import {
  LEGAL_TERMS_EFFECTIVE_DATE,
  LEGAL_TERMS_VERSION,
} from '@classail/contracts';

export default function PrivacyPage() {
  const t = useT(gPrivacy);
  return (
    <PublicShell width={900} top guestNavOnPhone={false}>
      <LegalDocument
        title={t('privacy.title')}
        meta={t('privacy.version', {
          version: LEGAL_TERMS_VERSION,
          date: LEGAL_TERMS_EFFECTIVE_DATE,
        })}
        intro={t('privacy.intro')}
        sections={[
          { title: t('privacy.dataTitle'), body: t('privacy.dataBody') },
          { title: t('privacy.accessTitle'), body: t('privacy.accessBody') },
          { title: t('privacy.storageTitle'), body: t('privacy.storageBody') },
          {
            title: t('privacy.retentionTitle'),
            body: t('privacy.retentionBody'),
          },
          { title: t('privacy.contactTitle'), body: t('privacy.contactBody') },
        ]}
      />
    </PublicShell>
  );
}
