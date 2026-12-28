'use client';

import { PublicShell } from '@/shells/PublicShell';
import { LegalDocument } from '@/screens/common/LegalDocument';
import { usePrivacyText } from '@/screens/common/legalTexts';
import { useT } from '@classail/web-core/i18n';
import { gPrivacy } from '@/lib/i18n/messages/g-privacy';
import {
  LEGAL_TERMS_EFFECTIVE_DATE,
  LEGAL_TERMS_VERSION,
} from '@classail/contracts';

export default function PrivacyPage() {
  const t = useT(gPrivacy);
  const text = usePrivacyText();
  return (
    <PublicShell width={900} top>
      <LegalDocument
        meta={t('privacy.version', {
          version: LEGAL_TERMS_VERSION,
          date: LEGAL_TERMS_EFFECTIVE_DATE,
        })}
        {...text}
      />
    </PublicShell>
  );
}
