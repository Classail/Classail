import { create } from 'zustand';
import type { Locale as AccountLocale } from '@aquora/contracts';

/**
 * Ngôn ngữ giao diện web: tiếng Việt (mặc định) và tiếng Anh (RB-96). Người đã đăng nhập lưu theo tài khoản
 * (PATCH /me/preferences, lib/session.ts gọi applyAccountLocale khi tải /me); khách nhớ ở trình duyệt.
 * Nội dung người dùng nhập (quiz, tên, câu trả lời) và email của Supabase không dịch.
 *
 * Mỗi nhóm màn hình có một tệp chữ ở `lib/i18n/messages/<nhóm>.ts` khai báo bằng defineMessages(vi, en):
 * TypeScript bắt bản tiếng Anh phải đủ và đúng khoá của bản tiếng Việt. Màn hình dùng `useT(nhóm)`;
 * code ngoài component (toast trong hàm async, hằng số) dùng `tr(nhóm, khoá)`.
 */
export type Locale = 'vi' | 'en';

export const LOCALE_STORAGE_KEY = 'aq-locale';

type Tree = { [key: string]: string | Tree };

/** Cùng cây khoá, mọi lá là string: bản tiếng Anh phải khớp đúng khoá của bản tiếng Việt. */
export type Widen<T> = {
  [K in keyof T]: T[K] extends string ? string : Widen<T[K]>;
};

/** Mọi đường dẫn tới lá, ví dụ 'login.title'. */
export type MessageKey<T> = {
  [K in keyof T & string]: T[K] extends string ? K : `${K}.${MessageKey<T[K]>}`;
}[keyof T & string];

export interface Messages<T extends Tree> {
  vi: T;
  en: Widen<T>;
}

export function defineMessages<T extends Tree>(
  vi: T,
  en: Widen<T>,
): Messages<T> {
  return { vi, en };
}

/** Giá trị chèn vào chỗ `{tên}` trong câu. */
export type Vars = Record<string, string | number>;

function lookup(tree: Tree, key: string): string | undefined {
  let node: string | Tree | undefined = tree;
  for (const part of key.split('.')) {
    if (node === undefined || typeof node === 'string') return undefined;
    node = node[part];
  }
  return typeof node === 'string' ? node : undefined;
}

function format(text: string, vars?: Vars): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in vars ? String(vars[name]) : whole,
  );
}

function isLocale(v: unknown): v is Locale {
  return v === 'vi' || v === 'en';
}

function readStored(): Locale {
  try {
    const v = localStorage.getItem(LOCALE_STORAGE_KEY);
    return isLocale(v) ? v : 'vi';
  } catch {
    return 'vi';
  }
}

function store(locale: Locale) {
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Trình duyệt chặn lưu: chỉ giữ trong phiên.
  }
}

function paint(locale: Locale) {
  if (typeof document !== 'undefined') document.documentElement.lang = locale;
}

type LocaleState = {
  locale: Locale;
  /** Đổi ngôn ngữ ngay trên máy này; nơi gọi tự lưu lên tài khoản nếu đã đăng nhập. */
  setLocale: (locale: Locale) => void;
};

export const useLocale = create<LocaleState>()((set) => ({
  locale: 'vi',
  setLocale: (locale) => {
    store(locale);
    paint(locale);
    set({ locale });
  },
}));

export const toAccountLocale = (l: Locale): AccountLocale =>
  l === 'en' ? 'EN' : 'VI';

/** Ngôn ngữ lưu trên tài khoản thắng lựa chọn của trình duyệt (đăng nhập máy khác vẫn giữ, AC-37). */
export function applyAccountLocale(value: AccountLocale | undefined) {
  if (value !== 'VI' && value !== 'EN') return;
  const locale: Locale = value === 'EN' ? 'en' : 'vi';
  if (locale !== useLocale.getState().locale) {
    useLocale.getState().setLocale(locale);
  } else {
    store(locale);
  }
}

let started = false;
/** Gọi một lần khi app gắn, trước lần vẽ đầu (Providers chỉ vẽ sau khi gắn nên không nháy chữ Việt). */
export function startLocale() {
  if (started) return;
  started = true;
  const locale = readStored();
  useLocale.setState({ locale });
  paint(locale);
}

/** Dịch ngoài component (toast trong hàm async, hằng số tính lúc gọi). Trong component dùng useT. */
export function tr<T extends Tree>(
  messages: Messages<T>,
  key: MessageKey<T>,
  vars?: Vars,
): string {
  const locale = useLocale.getState().locale;
  const text =
    lookup(messages[locale] as Tree, key) ?? lookup(messages.vi, key) ?? key;
  return format(text, vars);
}

/** Hàm dịch cho một nhóm chữ; component vẽ lại khi đổi ngôn ngữ. */
export function useT<T extends Tree>(messages: Messages<T>) {
  const locale = useLocale((s) => s.locale);
  return (key: MessageKey<T>, vars?: Vars): string => {
    const text =
      lookup(messages[locale] as Tree, key) ?? lookup(messages.vi, key) ?? key;
    return format(text, vars);
  };
}

/** Thẻ ngôn ngữ cho toLocaleString, Intl (ngày giờ, số). */
export const localeTag = (locale: Locale = useLocale.getState().locale) =>
  locale === 'en' ? 'en-US' : 'vi-VN';

export function useLocaleTag() {
  return localeTag(useLocale((s) => s.locale));
}
