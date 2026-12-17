'use client';

import { useT } from '@classail/web-core/i18n';
import { aUi } from '@classail/web-core/i18n/messages/a-ui';
import { IllLoadingDrop } from '@classail/ui';

/** Phản hồi ngay khi App Router đang tải màn hình kế tiếp. */
export default function Loading() {
  const t = useT(aUi);
  return (
    <div
      className="aq role-guest"
      role="status"
      aria-live="polite"
      aria-busy="true"
      style={{
        minHeight: '60vh',
        display: 'grid',
        placeItems: 'center',
        padding: 24,
        background: 'var(--bg)',
        color: 'var(--ink)',
      }}
    >
      <div
        style={{
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <IllLoadingDrop size={64} />
        <p className="h3">{t('pageLoading.title')}</p>
        <p>{t('pageLoading.text')}</p>
      </div>
    </div>
  );
}
