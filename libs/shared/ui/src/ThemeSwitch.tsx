'use client';

import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';
import type { MeResponse, ThemePreference } from '@classail/contracts';
import { api } from '@classail/web-core/api';
import { useSession } from '@classail/web-core/session';
import { useTheme } from '@classail/web-core/theme';
import { toast } from './Toast';
import { tr, useT } from '@classail/web-core/i18n';
import { preferences } from '@classail/web-core/i18n/messages/preferences';

export const THEME_OPTIONS: {
  id: ThemePreference;
  label: 'theme.light' | 'theme.dark' | 'theme.system';
  icon: LucideIcon;
}[] = [
  { id: 'LIGHT', label: 'theme.light', icon: Sun },
  { id: 'DARK', label: 'theme.dark', icon: Moon },
  { id: 'SYSTEM', label: 'theme.system', icon: Monitor },
];

/**
 * Giao diện đang chọn và hàm đổi (RB-97): đổi ngay trên máy này; đã đăng nhập thì lưu lên tài khoản
 * (PATCH /me/preferences) để máy khác cũng giữ. Dùng chung cho ThemeSwitch và menu tài khoản.
 */
export function useThemeChoice() {
  const preference = useTheme((s) => s.preference);
  const setPreference = useTheme((s) => s.setPreference);
  const signedIn = useSession((s) => s.me !== null);

  async function choose(next: ThemePreference) {
    if (next === preference) return;
    setPreference(next);
    if (!signedIn) return;
    try {
      const me = await api<MeResponse>('/me/preferences', {
        method: 'PATCH',
        body: { theme: next },
      });
      useSession.setState({ me });
    } catch {
      toast(tr(preferences, 'theme.notSaved'), 'warning');
    }
  }

  return { preference, choose };
}

/**
 * Chọn giao diện Sáng, Tối, Theo máy (RB-97). `compact`: chỉ icon, dùng ở đầu trang công khai.
 */
export function ThemeSwitch({ compact = false }: { compact?: boolean }) {
  const { preference, choose } = useThemeChoice();
  const t = useT(preferences);

  return (
    <div className="tabs" role="radiogroup" aria-label={t('theme.label')}>
      {THEME_OPTIONS.map(({ id, label: key, icon: Icon }) => {
        const active = preference === id;
        const label = t(key);
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={compact ? label : undefined}
            title={compact ? label : undefined}
            className={`tab ${active ? 'tab-active' : ''}`}
            style={compact ? { padding: '0 10px' } : { gap: 6 }}
            onClick={() => void choose(id)}
          >
            <Icon size={16} aria-hidden />
            {!compact && label}
          </button>
        );
      })}
    </div>
  );
}
