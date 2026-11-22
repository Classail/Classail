import { useCallback, useEffect, useState } from 'react';
import { ApiError } from './api';
import { readCache, writeCache } from './local-cache';
import { isOfflineError } from './offline';

export interface ApiState<T> {
  data: T | null;
  error: ApiError | null;
  loading: boolean;
  /** true khi đang tải lại bằng kéo để làm mới (giữ dữ liệu cũ trên màn). */
  refreshing: boolean;
  /** true khi đang hiện dữ liệu đã lưu vì mất mạng (SCRUM-183). */
  stale: boolean;
  reload: () => void;
}

/**
 * Gọi một API khi màn mở và khi reload; lỗi không phải ApiError đổi thành lỗi chung. Có `cacheKey` thì lưu kết quả
 * vào bộ nhớ đệm trên máy và dùng lại khi mất mạng; chỉ dùng cho dữ liệu không có thông tin sinh viên (lớp, bài, đề).
 */
export function useApi<T>(
  load: () => Promise<T>,
  deps: unknown[],
  opts: { cacheKey?: string } = {},
): ApiState<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [stale, setStale] = useState(false);
  const [tick, setTick] = useState(0);
  const { cacheKey } = opts;

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(load, deps);

  useEffect(() => {
    let active = true;
    run()
      .then((result) => {
        if (!active) return;
        setData(result);
        setError(null);
        setStale(false);
        if (cacheKey) void writeCache(cacheKey, result);
      })
      .catch(async (e: unknown) => {
        const cached =
          cacheKey && isOfflineError(e) ? await readCache<T>(cacheKey) : null;
        if (!active) return;
        if (cached !== null) {
          setData(cached);
          setError(null);
          setStale(true);
          return;
        }
        setError(
          e instanceof ApiError
            ? e
            : new ApiError(0, 'INTERNAL_ERROR', 'Có lỗi xảy ra. Thử lại sau.'),
        );
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
        setRefreshing(false);
      });
    return () => {
      active = false;
    };
  }, [run, tick, cacheKey]);

  const reload = useCallback(() => {
    setRefreshing(true);
    setTick((t) => t + 1);
  }, []);

  return { data, error, loading, refreshing, stale, reload };
}
