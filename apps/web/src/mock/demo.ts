import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useEffect, useState } from 'react';

/**
 * Bảng điều khiển demo: ép trạng thái để xem mọi artboard "đang tải / lỗi / rỗng / mất kết nối"
 * (DESIGN.md §6) mà không cần backend.
 */
export type ForceState = null | 'loading' | 'error' | 'empty';
type DemoState = {
  latency: number;
  force: ForceState;
  offline: boolean;
  setLatency: (n: number) => void;
  setForce: (f: ForceState) => void;
  setOffline: (v: boolean) => void;
};
export const useDemo = create<DemoState>()(
  persist(
    (set) => ({
      latency: 450,
      force: null,
      offline: false,
      setLatency: (latency) => set({ latency }),
      setForce: (force) => set({ force }),
      setOffline: (offline) => set({ offline }),
    }),
    { name: 'classail-demo-ui', partialize: (s) => ({ latency: s.latency }) },
  ),
);

export type QueryState = 'loading' | 'error' | 'empty' | 'ready';

/**
 * Mô phỏng một truy vấn máy chủ quanh dữ liệu đã chọn từ store.
 * - Hiện khung tải trong `latency` ms mỗi lần vào trang hoặc bấm Thử lại.
 * - Bảng demo có thể ép: loading (giữ mãi), error (lỗi tới khi tắt), empty.
 */
export function useMockQuery<T>(
  data: T,
  opts: { isEmpty?: (d: T) => boolean } = {},
): { state: QueryState; data: T; retry: () => void } {
  const force = useDemo((s) => s.force);
  const latency = useDemo((s) => s.latency);
  const [tries, setTries] = useState(0);
  const [loading, setLoading] = useState(latency > 0);
  useEffect(() => {
    setLoading(true);
    const t = setTimeout(() => setLoading(false), latency);
    return () => clearTimeout(t);
  }, [tries, latency]);
  let state: QueryState = 'ready';
  if (force === 'loading' || loading) state = 'loading';
  else if (force === 'error') state = 'error';
  else if (force === 'empty' || (opts.isEmpty ? opts.isEmpty(data) : false))
    state = 'empty';
  return { state, data, retry: () => setTries((n) => n + 1) };
}

/** Đồng hồ đếm: render lại mỗi `ms` để hiển thị timer dựa trên mốc thời gian. */
export function useNow(ms = 250) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** Khung mobile: đã chuyển sang lib/useIsMobile.ts; giữ re-export cho các màn mẫu cũ. */
export { useIsMobile } from '../lib/useIsMobile';
