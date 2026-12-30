'use client';

import { useEffect, useState } from 'react';

/** Một media query có đang khớp không. Đọc matchMedia sau khi gắn; máy chủ (SSR) coi là không khớp. */
export function useMediaQuery(q: string) {
  const [m, setM] = useState(() =>
    typeof window === 'undefined' ? false : window.matchMedia(q).matches,
  );
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    on();
    return () => mq.removeEventListener('change', on);
  }, [q]);
  return m;
}

/** Khung mobile (< 1024px) theo DESIGN.md §5; máy chủ (SSR) coi là desktop. */
export function useIsMobile(breakpoint = 1024) {
  return useMediaQuery(`(max-width: ${breakpoint - 1}px)`);
}
