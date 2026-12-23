'use client';

import { useT } from '@classail/web-core/i18n';
import { gHelp } from '../lib/i18n/messages/g-help';
import { APP_VERSION_LABEL } from '../lib/version';

/** Dòng "Phiên bản 0.0.1" ở chân trang và cuối hộp Cài đặt (lib/version.ts). */
export function AppVersion({ style }: { style?: React.CSSProperties }) {
  const t = useT(gHelp);
  if (!APP_VERSION_LABEL) return null;
  return (
    <span className="app-version" style={style}>
      {t('version', { version: APP_VERSION_LABEL })}
    </span>
  );
}
