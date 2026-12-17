'use client';

import { Button, IllNotFound } from '@classail/ui';
import { useT } from '@classail/web-core/i18n';
import { aShell } from '@classail/web-core/i18n/messages/a-shell';
import { CenterFrame } from '@/components/CenterFrame';
import { admin } from '@/messages/admin';
import { P } from '@/routes';

export default function NotFound() {
  const t = useT(aShell);
  const ta = useT(admin);
  return (
    <CenterFrame
      footer={
        <Button to={P.home} full>
          {ta('noAccess.home')}
        </Button>
      }
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 12,
          textAlign: 'center',
        }}
      >
        <IllNotFound size={140} />
        <span className="cap muted num">404</span>
        <h1 className="h3">{t('notFound.title')}</h1>
      </div>
    </CenterFrame>
  );
}
