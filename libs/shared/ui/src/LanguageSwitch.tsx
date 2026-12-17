'use client';

import type { MeResponse } from '@classail/contracts';
import { api } from '@classail/web-core/api';
import {
  common,
  toAccountLocale,
  tr,
  useLocale,
  useT,
  type Locale,
} from '@classail/web-core/i18n';
import { preferences } from '@classail/web-core/i18n/messages/preferences';
import { useSession } from '@classail/web-core/session';
import { toast } from './Toast';

export const LANGUAGE_OPTIONS: {
  id: Locale;
  short: string;
  label: 'language.vi' | 'language.en';
}[] = [
  { id: 'vi', short: 'VI', label: 'language.vi' },
  { id: 'en', short: 'EN', label: 'language.en' },
];

/**
 * Ngôn ngữ đang dùng và hàm đổi (RB-96): đổi ngay trên máy này; đã đăng nhập thì lưu lên tài khoản
 * (PATCH /me/preferences). Dùng chung cho LanguageSwitch và menu tài khoản.
 */
export function useLanguageChoice() {
  const locale = useLocale((s) => s.locale);
  const setLocale = useLocale((s) => s.setLocale);
  const signedIn = useSession((s) => s.me !== null);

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

  return { locale, choose };
}

/**
 * Chọn tiếng Việt hoặc tiếng Anh (RB-96). `compact`: chỉ hiện VI, EN, dùng ở đầu trang công khai.
 */
export function LanguageSwitch({ compact = false }: { compact?: boolean }) {
  const { locale, choose } = useLanguageChoice();
  const t = useT(common);
  const tp = useT(preferences);

  return (
    <div className="tabs" role="radiogroup" aria-label={tp('language.label')}>
      {LANGUAGE_OPTIONS.map(({ id, short, label }) => {
        const active = locale === id;
        const name = t(label);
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
