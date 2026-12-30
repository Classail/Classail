import { useEffect, useState } from 'react';
import {
  ASSIGNMENT_DUE_MIN_LEAD_MINUTES,
  type IsoDate,
} from '@classail/contracts';
import { isApiError } from '@classail/web-core/api';
import { localeTag, tr } from '@classail/web-core/i18n';
import { eDue } from './i18n/messages/e-due';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Chọn ngày mà chưa chọn giờ thì hạn là cuối ngày (RB-153). */
const DEFAULT_TIME = '23:59';

/** Giá trị hai ô Ngày, Giờ theo giờ máy người dùng (yyyy-MM-dd, HH:mm). */
export interface DueDraft {
  date: string;
  time: string;
  /** Ô ngày đang gõ dở ("27/12/" thiếu năm): trình duyệt trả chuỗi rỗng, không được coi là không đặt hạn. */
  incomplete?: boolean;
}
export const NO_DUE: DueDraft = { date: '', time: '' };

export type DueError = 'tooSoon' | 'incomplete';

const pad = (n: number) => String(n).padStart(2, '0');
const clock = (ts: number) => {
  const d = new Date(ts);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
/** "27/12", tiếng Anh "12/27"; cách hôm nay nửa năm trở lên thì thêm năm cho khỏi nhầm. */
const shortDate = (ts: number, now: number) => {
  const d = new Date(ts);
  const [day, month] = [pad(d.getDate()), pad(d.getMonth() + 1)];
  const date = localeTag() === 'en-US' ? `${month}/${day}` : `${day}/${month}`;
  return Math.abs(ts - now) > 180 * DAY ? `${date}/${d.getFullYear()}` : date;
};

export function toDueDraft(dueAt: IsoDate | null | undefined): DueDraft {
  if (!dueAt) return NO_DUE;
  const ts = Date.parse(dueAt);
  const d = new Date(ts);
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: clock(ts),
  };
}

const isEmpty = (d: DueDraft) => !d.date && !d.time && !d.incomplete;

const timestampOf = (d: DueDraft) =>
  new Date(`${d.date}T${d.time || DEFAULT_TIME}`).getTime();

/**
 * `dueAt` gửi lên máy chủ từ hai ô đang nhập, null khi để trống. `current` là hạn đang có của bài: giữ nguyên thì trả
 * lại đúng giá trị cũ và không kiểm khoảng cách tối thiểu (máy chủ cũng vậy).
 */
export function parseDue(
  draft: DueDraft,
  current: IsoDate | null = null,
  now = Date.now(),
): { dueAt: IsoDate | null } | { error: DueError } {
  if (isEmpty(draft)) return { dueAt: null };
  if (draft.incomplete || !draft.date) return { error: 'incomplete' };
  const same = toDueDraft(current);
  if (current && same.date === draft.date && same.time === draft.time)
    return { dueAt: current };
  const ts = timestampOf(draft);
  if (Number.isNaN(ts)) return { error: 'incomplete' };
  if (ts < now + ASSIGNMENT_DUE_MIN_LEAD_MINUTES * MINUTE)
    return { error: 'tooSoon' };
  return { dueAt: new Date(ts).toISOString() };
}

/** Máy chủ chưa nhận hạn nộp: từ chối trường `dueAt` (docs/backend/due-date-and-question-images.md). */
export const isDueUnsupported = (e: unknown) =>
  isApiError(e, 'VALIDATION_FAILED') &&
  e.fieldErrors.some((f) => f.field === 'dueAt');

/** "3 ngày", "5 giờ", "12 phút"; làm tròn xuống để không hứa nhiều hơn thời gian thật còn, ít nhất là 1 phút. */
export function spanText(ms: number) {
  if (ms >= DAY) return tr(eDue, 'span.days', { n: Math.floor(ms / DAY) });
  if (ms >= HOUR) return tr(eDue, 'span.hours', { n: Math.floor(ms / HOUR) });
  return tr(eDue, 'span.minutes', {
    n: Math.max(1, Math.floor(ms / MINUTE)),
  });
}

const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

/** "23:59 hôm nay" hoặc "23:59 Chủ nhật 27/12". */
export function dueWhen(ts: number, now = Date.now()) {
  const time = clock(ts);
  if (new Date(ts).toDateString() === new Date(now).toDateString())
    return tr(eDue, 'today', { time });
  return tr(eDue, 'day', {
    time,
    weekday: tr(eDue, `weekday.${WEEKDAYS[new Date(ts).getDay()]}`),
    date: shortDate(ts, now),
  });
}

/** Giờ của hạn: "23:59". */
export const dueClock = (ts: number) => clock(ts);

/** "23:59 Chủ nhật 27/12, còn 3 ngày". */
export function dueWithLeft(ts: number, now = Date.now()) {
  const when = dueWhen(ts, now);
  return ts <= now
    ? tr(eDue, 'reached', { when })
    : tr(eDue, 'left', { when, span: spanText(ts - now) });
}

/** Còn dưới 24 giờ: đổi màu cảnh báo và hiện thời gian còn lại. */
export const isDueSoon = (ts: number, now = Date.now()) => ts - now < DAY;

/** Hạn của bài đang mở trong danh sách: chỉ thêm "còn 3 giờ" khi dưới 24 giờ. */
export const dueListText = (ts: number, now = Date.now()) =>
  isDueSoon(ts, now) ? dueWithLeft(ts, now) : dueWhen(ts, now);

/** Bài đã đóng: "23:59, 20/12". */
export const duePastText = (ts: number, now = Date.now()) =>
  tr(eDue, 'past', { time: clock(ts), date: shortDate(ts, now) });

export const dueClosedText = (closedAt: IsoDate, now = Date.now()) =>
  tr(eDue, 'closed', { date: shortDate(Date.parse(closedAt), now) });

/** Giờ hiện tại, vẽ lại theo chu kỳ để "còn 12 phút" không đứng yên khi trang mở lâu. */
export function useNow(everyMs = 30_000) {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => tick((n) => n + 1), everyMs);
    return () => window.clearInterval(timer);
  }, [everyMs]);
  return Date.now();
}
