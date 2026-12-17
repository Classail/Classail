'use client';

import { I18nProvider } from 'react-aria-components/I18nProvider';
import {
  formatMessage,
  localeTag,
  useLocale,
  type Locale,
  type Vars,
} from '@classail/web-core/i18n';
import { aAria } from '@classail/web-core/i18n/messages/a-aria';

/** Nhóm trong `aAria` ứng với gói React Aria có chuỗi dựng sẵn. */
const ARIA_PACKAGES = {
  overlays: '@react-aria/overlays',
  menu: '@react-aria/menu',
} as const satisfies Record<keyof typeof aAria.vi, string>;

type AriaString = string | ((vars: Vars) => string);
type PackageStrings = Record<string, Record<string, AriaString>>;

const LOCALE_KEY = Symbol.for('react-aria.i18n.locale');
const STRINGS_KEY = Symbol.for('react-aria.i18n.strings');

/**
 * Bảng chuỗi giao cho React Aria. React Aria đọc `window[Symbol.for('react-aria.i18n.strings')]` một lần (cơ chế của
 * `LocalizedStringProvider`) rồi giữ tham chiếu tới bảng của từng gói, nên khi đổi ngôn ngữ ta sửa giá trị tại chỗ,
 * không thay bảng mới.
 */
const live: PackageStrings = {};

function stringsFor(locale: Locale): PackageStrings {
  const tree = aAria[locale];
  const out: PackageStrings = {};
  for (const [group, pkg] of Object.entries(ARIA_PACKAGES)) {
    const strings: Record<string, AriaString> = {};
    for (const [key, text] of Object.entries(
      tree[group as keyof typeof tree],
    )) {
      // Câu có chỗ chèn: React Aria gọi hàm với biến của nó (ví dụ `{count}`).
      strings[key] = text.includes('{')
        ? (vars: Vars) => formatMessage(text, vars, locale)
        : text;
    }
    out[pkg] = strings;
  }
  return out;
}

/** Đưa chuỗi của ngôn ngữ đang chọn cho React Aria; gọi lại khi đổi ngôn ngữ (idempotent). */
export function provideAriaStrings(locale: Locale) {
  if (typeof window === 'undefined') return;
  for (const [pkg, strings] of Object.entries(stringsFor(locale))) {
    Object.assign((live[pkg] ??= {}), strings);
  }
  const w = window as unknown as Record<symbol, unknown>;
  w[LOCALE_KEY] ??= localeTag(locale);
  w[STRINGS_KEY] ??= live;
}

/**
 * Gốc của lớp hành vi React Aria (ADR-0011): định dạng ngày, số và hướng chữ theo ngôn ngữ đang chọn (`vi-VN` hay
 * `en-US`), chuỗi dựng sẵn của thư viện lấy từ i18n (`aAria`) để không lọt chữ tiếng Anh khi chọn tiếng Việt.
 * Web và trang quản trị gắn một lần trong `Providers`.
 */
export function AriaProvider({ children }: { children: React.ReactNode }) {
  const locale = useLocale((s) => s.locale);
  // Gán trước khi component con vẽ lại theo ngôn ngữ mới.
  provideAriaStrings(locale);
  return <I18nProvider locale={localeTag(locale)}>{children}</I18nProvider>;
}
