import { localeTag, tr } from '@classail/web-core/i18n';
import { dTeacherShared } from '../../lib/i18n/messages/d-teacher-shared';

const pad = (n: number) => String(n).padStart(2, '0');

export const hhmm = (ts: number) => {
  const d = new Date(ts);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
/** Tiếng Anh viết tháng trước ngày (10/28/2026); tiếng Việt ngày trước tháng (28/10/2026). */
const monthFirst = () => localeTag() === 'en-US';
export const dmy = (ts: number) => {
  const d = new Date(ts);
  const day = pad(d.getDate());
  const month = pad(d.getMonth() + 1);
  return monthFirst()
    ? `${month}/${day}/${d.getFullYear()}`
    : `${day}/${month}/${d.getFullYear()}`;
};
const dm = (ts: number) => {
  const d = new Date(ts);
  const day = pad(d.getDate());
  const month = pad(d.getMonth() + 1);
  return monthFirst() ? `${month}/${day}` : `${day}/${month}`;
};
const sameDay = (a: number, b: number) =>
  new Date(a).toDateString() === new Date(b).toDateString();

/** "Hôm nay 10:12" hoặc "28/10/2026". */
export function dayTime(ts: number, now = Date.now()) {
  return sameDay(ts, now)
    ? tr(dTeacherShared, 'time.todayAt', { time: hhmm(ts) })
    : dmy(ts);
}

/** "Hôm nay 09:30", "Hôm qua 20:41", "20/12 08:00"; năm khác thì chỉ ngày đầy đủ (bảng Hoạt động). */
export function dayClock(ts: number, now = Date.now()) {
  if (sameDay(ts, now)) return dayTime(ts, now);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (sameDay(ts, yesterday.getTime()))
    return tr(dTeacherShared, 'time.yesterdayAt', { time: hhmm(ts) });
  return new Date(ts).getFullYear() === new Date(now).getFullYear()
    ? `${dm(ts)} ${hhmm(ts)}`
    : dmy(ts);
}

/** "hôm nay" / "28/10" cho danh sách hoạt động của lớp. */
export function dayShort(ts: number, now = Date.now()) {
  return sameDay(ts, now) ? tr(dTeacherShared, 'time.today') : dm(ts);
}

/** "2 giờ trước", "hôm qua", hoặc ngày đầy đủ. */
export function ago(ts: number, now = Date.now()) {
  const diff = now - ts;
  const min = Math.floor(diff / 60_000);
  if (min < 1) return tr(dTeacherShared, 'time.justNow');
  if (min < 60)
    return tr(
      dTeacherShared,
      min === 1 ? 'time.minuteAgo' : 'time.minutesAgo',
      {
        n: min,
      },
    );
  const h = Math.floor(min / 60);
  if (h < 24)
    return tr(dTeacherShared, h === 1 ? 'time.hourAgo' : 'time.hoursAgo', {
      n: h,
    });
  const d = Math.floor(h / 24);
  if (d === 1) return tr(dTeacherShared, 'time.yesterday');
  if (d < 7) return tr(dTeacherShared, 'time.daysAgo', { n: d });
  return dmy(ts);
}

export const liveModeLabel = (mode: 'teacher' | 'auto') =>
  tr(dTeacherShared, mode === 'auto' ? 'liveMode.auto' : 'liveMode.teacher');

export function downloadCsv(name: string, rows: (string | number)[][]) {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const blob = new Blob(
    ['﻿' + rows.map((r) => r.map(esc).join(',')).join('\n')],
    {
      type: 'text/csv;charset=utf-8',
    },
  );
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}
