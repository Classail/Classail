import { create } from 'zustand';
import type { Locale as AccountLocale } from '@classail/contracts';

/**
 * Ngôn ngữ giao diện web: tiếng Việt và tiếng Anh (RB-96). Chưa chọn thì theo trình duyệt (browserLocale). Người đã
 * đăng nhập lưu theo tài khoản (PATCH /me/preferences, lib/session.ts gọi applyAccountLocale khi tải /me; tự đăng ký
 * thì tài khoản nhận ngôn ngữ đang hiển thị); khách nhớ lựa chọn của tài khoản lần trước ở trình duyệt.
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

const pluralRules = new Map<Locale, Intl.PluralRules>();

/**
 * Dạng số của `n` theo quy tắc ngôn ngữ (Intl.PluralRules): tiếng Anh 'one' khi n = 1, còn lại 'other';
 * tiếng Việt luôn 'other'.
 */
export function pluralCategory(locale: Locale, n: number): Intl.LDMLPluralRule {
  let rules = pluralRules.get(locale);
  if (!rules) {
    rules = new Intl.PluralRules(localeTag(locale));
    pluralRules.set(locale, rules);
  }
  return rules.select(n);
}

const PLURAL_HEAD = /\{(\w+),\s*plural,/g;

/**
 * Đọc các nhánh `one {…} other {…}` bắt đầu từ `from` (ngay sau `{tên, plural,`), tới dấu `}` đóng.
 * Trả null nếu câu viết sai cú pháp (khi đó giữ nguyên câu).
 */
function readBranches(
  text: string,
  from: number,
): { branches: Record<string, string>; end: number } | null {
  const branches: Record<string, string> = {};
  let i = from;
  for (;;) {
    while (/\s/.test(text[i] ?? '')) i++;
    if (text[i] === '}') return { branches, end: i + 1 };
    const selector = /^(=\d+|\w+)\s*\{/.exec(text.slice(i));
    if (!selector) return null;
    i += selector[0].length;
    const start = i;
    let depth = 1;
    while (i < text.length && depth > 0) {
      if (text[i] === '{') depth++;
      else if (text[i] === '}') depth--;
      i++;
    }
    if (depth > 0) return null;
    branches[selector[1]] = text.slice(start, i - 1);
  }
}

/**
 * Chọn dạng số ít/số nhiều theo cú pháp ICU rút gọn: `{count, plural, one {# learner} other {# learners}}`.
 * `=0`, `=1`… khớp đúng số và thắng dạng theo quy tắc ngôn ngữ; thiếu nhánh thì dùng `other`; `#` là giá trị.
 */
function applyPlurals(text: string, vars: Vars, locale: Locale): string {
  let out = '';
  let last = 0;
  PLURAL_HEAD.lastIndex = 0;
  for (let m = PLURAL_HEAD.exec(text); m; m = PLURAL_HEAD.exec(text)) {
    const name = m[1];
    const parsed = readBranches(text, m.index + m[0].length);
    if (!parsed || !(name in vars)) continue;
    const raw = vars[name];
    const n = typeof raw === 'number' ? raw : Number(raw);
    const branch =
      parsed.branches[`=${n}`] ??
      (Number.isFinite(n)
        ? parsed.branches[pluralCategory(locale, n)]
        : undefined) ??
      parsed.branches.other ??
      '';
    out += text.slice(last, m.index) + branch.replace(/#/g, String(raw));
    last = parsed.end;
    PLURAL_HEAD.lastIndex = parsed.end;
  }
  return out + text.slice(last);
}

/** Điền giá trị vào câu: dạng số nhiều trước, rồi các chỗ `{tên}` (kể cả chỗ nằm trong nhánh vừa chọn). */
export function formatMessage(
  text: string,
  vars: Vars | undefined,
  locale: Locale,
): string {
  if (!vars) return text;
  return applyPlurals(text, vars, locale).replace(
    /\{(\w+)\}/g,
    (whole, name: string) => (name in vars ? String(vars[name]) : whole),
  );
}

function isLocale(v: unknown): v is Locale {
  return v === 'vi' || v === 'en';
}

/**
 * Ngôn ngữ theo trình duyệt (RB-96): xét lần lượt `navigator.languages`, gặp `vi…` thì tiếng Việt, `en…` thì tiếng
 * Anh; không có cả hai thì tiếng Anh (người không đọc tiếng Việt dễ hiểu tiếng Anh hơn). Không đọc được trình duyệt
 * (chạy trên máy chủ, test) thì tiếng Việt.
 */
export function browserLocale(
  languages: readonly string[] | undefined = typeof navigator === 'undefined'
    ? undefined
    : navigator.languages?.length
      ? navigator.languages
      : [navigator.language],
): Locale {
  const tags = (languages ?? []).filter(Boolean);
  if (tags.length === 0) return 'vi';
  for (const tag of tags) {
    const primary = tag.toLowerCase().split(/[-_]/)[0];
    if (primary === 'vi') return 'vi';
    if (primary === 'en') return 'en';
  }
  return 'en';
}

/** Lựa chọn đã nhớ trên máy (của khách hay của tài khoản lần trước); chưa có thì theo trình duyệt. */
function readStored(): Locale {
  try {
    const v = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (isLocale(v)) return v;
  } catch {
    // Trình duyệt chặn đọc: theo trình duyệt.
  }
  return browserLocale();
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
  return formatMessage(text, vars, locale);
}

/** Hàm dịch cho một nhóm chữ; component vẽ lại khi đổi ngôn ngữ. */
export function useT<T extends Tree>(messages: Messages<T>) {
  const locale = useLocale((s) => s.locale);
  return (key: MessageKey<T>, vars?: Vars): string => {
    const text =
      lookup(messages[locale] as Tree, key) ?? lookup(messages.vi, key) ?? key;
    return formatMessage(text, vars, locale);
  };
}

/** Thẻ ngôn ngữ cho toLocaleString, Intl (ngày giờ, số). */
export const localeTag = (locale: Locale = useLocale.getState().locale) =>
  locale === 'en' ? 'en-US' : 'vi-VN';

export function useLocaleTag() {
  return localeTag(useLocale((s) => s.locale));
}
