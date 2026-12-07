'use client';

import type { MeResponse } from '@aquora/contracts';
import { api } from '@aquora/web-core/api';
import {
  common,
  toAccountLocale,
  tr,
  useLocale,
  useT,
  type Locale,
} from '@aquora/web-core/i18n';
import { preferences } from '@aquora/web-core/i18n/messages/preferences';
import { useSession } from '@aquora/web-core/session';
import { toast } from './Toast';

const OPTIONS: { id: Locale; short: string }[] = [
  { id: 'vi', short: 'VI' },
  { id: 'en', short: 'EN' },
];

/**
 * Chọn tiếng Việt hoặc tiếng Anh (RB-96). Đổi ngay trên máy này; đã đăng nhập thì lưu lên tài khoản
 * (PATCH /me/preferences). `compact`: chỉ hiện VI, EN, dùng ở đầu trang công khai.
 */
export function LanguageSwitch({ compact = false }: { compact?: boolean }) {
  const locale = useLocale((s) => s.locale);
  const setLocale = useLocale((s) => s.setLocale);
  const signedIn = useSession((s) => s.me !== null);
  const t = useT(common);
  const tp = useT(preferences);

  async function choose(next: Locale) {
    if (next === locale) return;
    setLocale(next);
    if (!signedIn) return;
    try {
      const me = await api<MeResponse>('/me/preferences', {
        method: 'PATCH',
        body: { locale: toAccountLocale(next) },
      });
      useSession.setState({ me });
    } catch {
      toast(tr(preferences, 'language.notSaved'), 'warning');
    }
  }

  return (
    <div className="tabs" role="radiogroup" aria-label={tp('language.label')}>
      {OPTIONS.map(({ id, short }) => {
        const active = locale === id;
        const name = t(id === 'vi' ? 'language.vi' : 'language.en');
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={compact ? name : undefined}
            title={compact ? name : undefined}
            lang={id}
            className={`tab ${active ? 'tab-active' : ''}`}
            style={compact ? { padding: '0 10px' } : undefined}
            onClick={() => void choose(id)}
          >
            {compact ? short : name}
          </button>
        );
      })}
    </div>
  );
}
