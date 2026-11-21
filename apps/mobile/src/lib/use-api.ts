import { useCallback, useEffect, useState } from 'react';
import { ApiError } from './api';

export interface ApiState<T> {
  data: T | null;
  error: ApiError | null;
  loading: boolean;
  /** true khi đang tải lại bằng kéo để làm mới (giữ dữ liệu cũ trên màn). */
  refreshing: boolean;
  reload: () => void;
}

/** Gọi một API khi màn mở và khi reload; lỗi không phải ApiError đổi thành lỗi chung. */
export function useApi<T>(
  load: () => Promise<T>,
  deps: unknown[],
): ApiState<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tick, setTick] = useState(0);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(load, deps);

  useEffect(() => {
    let active = true;
    run()
      .then((result) => {
        if (!active) return;
        setData(result);
        setError(null);
      })
      .catch((e: unknown) => {
        if (!active) return;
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
  }, [run, tick]);

  const reload = useCallback(() => {
    setRefreshing(true);
    setTick((t) => t + 1);
  }, []);

  return { data, error, loading, refreshing, reload };
}
