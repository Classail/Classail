const DAY = { day: '2-digit', month: '2-digit', year: 'numeric' } as const;

/** Ngày và giờ, không có giây: "08:52 26/12/2026". */
export const shortTime = (iso: string, tag: string) =>
  new Date(iso).toLocaleString(tag, {
    ...DAY,
    hour: '2-digit',
    minute: '2-digit',
  });

export const shortDate = (iso: string, tag: string) =>
  new Date(iso).toLocaleDateString(tag, DAY);
