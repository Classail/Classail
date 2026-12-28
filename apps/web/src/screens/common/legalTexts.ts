'use client';

import { useT } from '@classail/web-core/i18n';
import { gPrivacy } from '@/lib/i18n/messages/g-privacy';

/** Toàn văn một văn bản pháp lý, dùng chung cho trang riêng (/terms, /privacy) và màn đồng ý điều khoản. */
export type LegalText = {
  title: string;
  intro: string;
  sections: { title: string; body: string }[];
};

export function useTermsText(): LegalText {
  const t = useT(gPrivacy);
  return {
    title: t('terms.title'),
    intro: t('terms.intro'),
    sections: [
      { title: t('terms.accountTitle'), body: t('terms.accountBody') },
      { title: t('terms.dataTitle'), body: t('terms.dataBody') },
      { title: t('terms.changesTitle'), body: t('terms.changesBody') },
    ],
  };
}

export function usePrivacyText(): LegalText {
  const t = useT(gPrivacy);
  return {
    title: t('privacy.title'),
    intro: t('privacy.intro'),
    sections: [
      { title: t('privacy.dataTitle'), body: t('privacy.dataBody') },
      { title: t('privacy.accessTitle'), body: t('privacy.accessBody') },
      { title: t('privacy.storageTitle'), body: t('privacy.storageBody') },
      { title: t('privacy.retentionTitle'), body: t('privacy.retentionBody') },
      { title: t('privacy.contactTitle'), body: t('privacy.contactBody') },
    ],
  };
}
