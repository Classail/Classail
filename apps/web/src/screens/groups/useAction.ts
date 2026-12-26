import { useState } from 'react';
import { toast } from '@classail/ui';
import { errorMessage } from '@classail/web-core/api';

/** Chạy một thao tác ghi: chặn bấm lặp, lỗi hiện toast rồi gọi `onFail` (thường là tải lại để thấy trạng thái thật). */
export function useAction(onFail?: () => void) {
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>, fallback: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast(errorMessage(e, fallback), 'danger');
      onFail?.();
    } finally {
      setBusy(false);
    }
  };
  return { busy, setBusy, run };
}
