import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, networkErrorText } from './api';

/** Trạng thái một truy vấn: đang tải, lỗi, rỗng hoặc có dữ liệu (khớp các artboard DESIGN.md §6). */
export type QueryState = 'loading' | 'error' | 'empty' | 'ready';

export interface ApiQuery<T> {
  state: QueryState;
  /** Có khi state là 'ready' hoặc 'empty'; giữ dữ liệu cũ trong lúc tải lại. */
  data: T | undefined;
  error: ApiError | null;
  /** Tải lại và hiện khung tải (nút Thử lại). */
  retry: () => void;
  /** Tải lại ngầm, giữ dữ liệu đang hiện (sau khi lưu, xoá…). */
  reload: () => Promise<void>;
  /** Sửa dữ liệu đang giữ mà không gọi lại máy chủ (cập nhật lạc quan sau khi ghi). */
  setData: (update: T | ((current: T | undefined) => T)) => void;
}

/** Các truy vấn đang hiện trên màn, để invalidateApiQueries tìm theo khoá. */
const mounted = new Set<{
  key: () => unknown;
  reload: () => Promise<void>;
}>();

/**
 * Tải lại ngầm mọi truy vấn đang hiện có khoá bắt đầu bằng `prefix` (so từng phần tử).
 * Dùng sau một thao tác ghi làm đổi dữ liệu của nhiều khung trên màn, ví dụ khoá `['class', id]`
 * làm mới cả chi tiết lớp lẫn Bảng điểm (`['class', id, 'gradebook']`).
 */
export function invalidateApiQueries(
  prefix: readonly unknown[],
): Promise<void> {
  const want = prefix.map((p) => JSON.stringify(p));
  const hits = [...mounted].filter(({ key }) => {
    const k = key();
    return (
      Array.isArray(k) &&
      k.length >= want.length &&
      want.every((w, i) => JSON.stringify(k[i]) === w)
    );
  });
  return Promise.all(hits.map((h) => h.reload())).then(() => undefined);
}

/**
 * Tải dữ liệu từ API cho một màn. `key` đổi thì tải lại (ví dụ id trên URL, bộ lọc).
 * `enabled: false` thì chưa gọi (chờ tham số).
 */
export function useApiQuery<T>(
  key: unknown,
  fetcher: () => Promise<T>,
  opts: { isEmpty?: (data: T) => boolean; enabled?: boolean } = {},
): ApiQuery<T> {
  const enabled = opts.enabled ?? true;
  const keyStr = JSON.stringify(key);
  const [data, setDataState] = useState<T | undefined>(undefined);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [tries, setTries] = useState(0);
  const fetcherRef = useRef(fetcher);
  const keyRef = useRef(key);
  useEffect(() => {
    fetcherRef.current = fetcher;
    keyRef.current = key;
  });
  const seq = useRef(0);

  const run = useCallback(async (showLoading: boolean) => {
    const id = ++seq.current;
    if (showLoading) setLoading(true);
    try {
      const next = await fetcherRef.current();
      if (id !== seq.current) return;
      setDataState(next);
      setError(null);
    } catch (e) {
      if (id !== seq.current) return;
      setError(
        e instanceof ApiError
          ? e
          : new ApiError(0, 'NETWORK', networkErrorText()),
      );
    } finally {
      if (id === seq.current) setLoading(false);
    }
  }, []);

  /** Bỏ kết quả của lần tải đang chạy (đổi key hoặc rời màn). */
  const cancel = useCallback(() => {
    seq.current++;
  }, []);

  useEffect(() => {
    if (!enabled) return;
    setDataState(undefined);
    void run(true);
    return cancel;
  }, [keyStr, enabled, tries, run, cancel]);

  useEffect(() => {
    if (!enabled) return;
    const entry = { key: () => keyRef.current, reload: () => run(false) };
    mounted.add(entry);
    return () => {
      mounted.delete(entry);
    };
  }, [enabled, run]);

  const setData = useCallback(
    (update: T | ((current: T | undefined) => T)) =>
      setDataState((current) =>
        typeof update === 'function'
          ? (update as (c: T | undefined) => T)(current)
          : update,
      ),
    [],
  );

  let state: QueryState = 'ready';
  if ((loading && data === undefined) || !enabled) state = 'loading';
  else if (error && data === undefined) state = 'error';
  else if (data !== undefined && opts.isEmpty?.(data)) state = 'empty';

  return {
    state,
    data,
    error,
    retry: () => setTries((n) => n + 1),
    reload: () => run(false),
    setData,
  };
}
