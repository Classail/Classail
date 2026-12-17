import { create } from 'zustand';
import { THEME_PREFERENCES, type ThemePreference } from '@classail/contracts';

/**
 * Giao diện Sáng, Tối, Theo máy cho khu làm việc và trang công khai (RB-97). Lựa chọn lưu theo tài khoản (PATCH
 * /me/preferences, lib/session.ts gọi applyAccountTheme khi tải /me) và nhớ ở trình duyệt để lần tải sau không
 * nháy sáng: script đầu trang ở app/layout.tsx đọc cùng khoá này trước khi vẽ. Màn live và màn chiếu tự đặt
 * `theme-stage` nên không đổi theo lựa chọn này.
 */
export const THEME_STORAGE_KEY = 'aq-theme';

const META_COLOR = { light: '#FFFCF5', dark: '#061822' } as const;

function isPreference(v: unknown): v is ThemePreference {
  return (
    typeof v === 'string' &&
    (THEME_PREFERENCES as readonly string[]).includes(v)
  );
}

export function readStoredTheme(): ThemePreference {
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY);
    return isPreference(v) ? v : 'SYSTEM';
  } catch {
    return 'SYSTEM';
  }
}

function storeTheme(pref: ThemePreference) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, pref);
  } catch {
    // Trình duyệt chặn lưu (chế độ riêng tư): chỉ giữ trong phiên.
  }
}

const darkQuery = () =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null;

export function resolveTheme(pref: ThemePreference): 'light' | 'dark' {
  if (pref === 'SYSTEM') return darkQuery()?.matches ? 'dark' : 'light';
  return pref === 'DARK' ? 'dark' : 'light';
}

function paint(pref: ThemePreference) {
  if (typeof document === 'undefined') return;
  const mode = resolveTheme(pref);
  const root = document.documentElement;
  root.dataset.theme = mode;
  root.style.colorScheme = mode;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', META_COLOR[mode]);
}

type ThemeState = {
  preference: ThemePreference;
  /** Đổi giao diện ngay trên máy này; nơi gọi tự lưu lên tài khoản nếu đã đăng nhập. */
  setPreference: (pref: ThemePreference) => void;
};

export const useTheme = create<ThemeState>()((set) => ({
  preference: 'SYSTEM',
  setPreference: (preference) => {
    storeTheme(preference);
    paint(preference);
    set({ preference });
  },
}));

/** Lựa chọn lưu trên tài khoản thắng lựa chọn của trình duyệt (đăng nhập máy khác vẫn giữ, AC-37). */
export function applyAccountTheme(pref: ThemePreference | undefined) {
  if (!isPreference(pref)) return;
  if (pref !== useTheme.getState().preference) {
    useTheme.getState().setPreference(pref);
  } else {
    storeTheme(pref);
  }
}

let started = false;
/** Gọi một lần khi app gắn: đọc lựa chọn đã nhớ và theo dõi hệ điều hành khi đang ở Theo máy. */
export function startTheme() {
  if (started) return;
  started = true;
  const pref = readStoredTheme();
  useTheme.setState({ preference: pref });
  paint(pref);
  darkQuery()?.addEventListener('change', () => {
    if (useTheme.getState().preference === 'SYSTEM') paint('SYSTEM');
  });
}

/**
 * Script chạy trong <head> trước khi vẽ (không chờ React), tránh nháy nền sáng khi đang chọn Tối. Giữ cùng khoá
 * và cách tính với resolveTheme ở trên.
 */
export const THEME_BOOT_SCRIPT = `(function(){try{var p=localStorage.getItem('${THEME_STORAGE_KEY}');var d=p==='DARK'||((p===null||p==='SYSTEM')&&window.matchMedia('(prefers-color-scheme: dark)').matches);var r=document.documentElement;r.dataset.theme=d?'dark':'light';r.style.colorScheme=d?'dark':'light';}catch(e){}})();`;
