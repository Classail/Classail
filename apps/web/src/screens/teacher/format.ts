const pad = (n: number) => String(n).padStart(2, '0');

export const hhmm = (ts: number) => {
  const d = new Date(ts);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const dmy = (ts: number) => {
  const d = new Date(ts);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};
const dm = (ts: number) => {
  const d = new Date(ts);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
};
const sameDay = (a: number, b: number) =>
  new Date(a).toDateString() === new Date(b).toDateString();

/** "Hôm nay 10:12" hoặc "28/10/2026". */
export function dayTime(ts: number, now = Date.now()) {
  return sameDay(ts, now) ? `Hôm nay ${hhmm(ts)}` : dmy(ts);
}

/** "hôm nay" / "28/10" cho danh sách hoạt động của lớp. */
export function dayShort(ts: number, now = Date.now()) {
  return sameDay(ts, now) ? 'hôm nay' : dm(ts);
}

/** "2 giờ trước", "hôm qua", hoặc ngày đầy đủ. */
export function ago(ts: number, now = Date.now()) {
  const diff = now - ts;
  const min = Math.floor(diff / 60_000);
  if (min < 1) return 'vừa xong';
  if (min < 60) return `${min} phút trước`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} giờ trước`;
  const d = Math.floor(h / 24);
  if (d === 1) return 'hôm qua';
  if (d < 7) return `${d} ngày trước`;
  return dmy(ts);
}

export const liveModeLabel = (mode: 'teacher' | 'auto') =>
  mode === 'auto' ? 'tự động chuyển câu' : 'giáo viên chuyển câu';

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
