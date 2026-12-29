import { useEffect, useRef, useState } from 'react';
import type { Paginated } from '@classail/contracts';
import { useApiQuery, type QueryState } from './query';
import type { ApiError } from './api';

export interface PagedQuery<T> {
  state: QueryState;
  error: ApiError | null;
  /** Mọi mục đã tải, theo thứ tự máy chủ trả. */
  items: T[];
  total: number;
  retry: () => void;
  /** Bỏ các trang đã tải thêm và tải lại từ trang 1. */
  reload: () => void;
  /** Sửa tại chỗ một mục; trả null thì bỏ mục đó khỏi danh sách. */
  patch: (change: (item: T) => T | null) => void;
  /** Thêm một mục vừa tạo lên đầu danh sách. */
  prepend: (item: T) => void;
  loadingMore: boolean;
  moreFailed: boolean;
  loadMore: () => Promise<void>;
}

/** Danh sách phân trang có nút Tải thêm. Đổi `key` (từ khoá, bộ lọc) thì tải lại từ trang 1. */
export function usePagedQuery<T extends { id: string }>(
  key: unknown,
  fetchPage: (page: number) => Promise<Paginated<T>>,
  opts: { enabled?: boolean } = {},
): PagedQuery<T> {
  const id = JSON.stringify(key);
  const q = useApiQuery(key, () => fetchPage(1), opts);
  // Các trang sau trang 1 của đúng khoá đang hiện.
  const [more, setMore] = useState<{ id: string; items: T[]; page: number }>({
    id,
    items: [],
    page: 1,
  });
  const [busyFor, setBusyFor] = useState<string | null>(null);
  const [failedFor, setFailedFor] = useState<string | null>(null);
  // Đổi khoá hay tải lại từ trang 1 thì lượt tải thêm đang chạy thành cũ, kết quả của nó bị bỏ.
  const turn = useRef(0);
  useEffect(() => {
    turn.current++;
    setBusyFor(null);
  }, [id]);
  const extra = more.id === id ? more : { id, items: [], page: 1 };
  const first = q.data?.data ?? [];
  // Có mục mới chen vào giữa hai lần tải thì trang sau lặp lại mục cuối trang trước.
  const items = [
    ...new Map([...first, ...extra.items].map((x) => [x.id, x])).values(),
  ];

  return {
    state: q.state,
    error: q.error,
    items,
    total: q.data?.meta.total ?? 0,
    retry: q.retry,
    reload() {
      turn.current++;
      setBusyFor(null);
      setMore({ id, items: [], page: 1 });
      q.retry();
    },
    patch(change) {
      const base = q.data;
      if (!base) return;
      const apply = (list: T[]) => list.map(change).filter((x) => x !== null);
      const removed = items.length - apply(items).length;
      q.setData((cur = base) => ({
        data: apply(cur.data),
        meta: { ...cur.meta, total: cur.meta.total - removed },
      }));
      setMore((cur) => ({ ...cur, items: apply(cur.items) }));
    },
    prepend(item) {
      const base = q.data;
      if (!base) return;
      q.setData((cur = base) => ({
        data: [item, ...cur.data],
        meta: { ...cur.meta, total: cur.meta.total + 1 },
      }));
    },
    loadingMore: busyFor === id,
    moreFailed: failedFor === id,
    async loadMore() {
      const mine = ++turn.current;
      const page = extra.page + 1;
      setBusyFor(id);
      setFailedFor(null);
      try {
        const next = await fetchPage(page);
        if (mine !== turn.current) return;
        // Nối vào danh sách lúc này: trong khi chờ, một mục có thể vừa được sửa hay bỏ (`patch`).
        setMore((cur) => ({
          id,
          items: [...(cur.id === id ? cur.items : []), ...next.data],
          page,
        }));
      } catch {
        if (mine === turn.current) setFailedFor(id);
      } finally {
        if (mine === turn.current) setBusyFor(null);
      }
    },
  };
}

/** Giá trị trễ `ms` sau lần đổi cuối (ô tìm kiếm gửi API khi người dùng ngừng gõ). */
export function useDebounced<T>(value: T, ms = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}
