import { useEffect, useSyncExternalStore } from 'react';
import type { PaperSheetView } from '@classail/contracts';
import { api } from '@classail/web-core/api';
import { useSession } from '@classail/web-core/session';
import { PaperScanQueue, browserStore, type PaperScanItem } from './queue';

let queue: PaperScanQueue | null = null;

function uploadSheet(item: PaperScanItem): Promise<PaperSheetView> {
  const form = new FormData();
  form.append('source', item.source);
  form.append('clientUploadId', item.id);
  form.append(
    'image',
    new Blob([item.bytes], { type: item.type }),
    item.type === 'image/png' ? 'phieu.png' : 'phieu.jpg',
  );
  return api<PaperSheetView>(`/paper-exams/${item.examId}/sheets`, {
    method: 'POST',
    body: form,
  });
}

/** Hàng đợi dùng chung cho cả trang web: rời màn quét thì ảnh vẫn tiếp tục gửi. */
export function paperScanQueue(): PaperScanQueue {
  queue ??= new PaperScanQueue(
    browserStore(),
    uploadSheet,
    () => useSession.getState().me?.id ?? null,
  );
  return queue;
}

const NONE: PaperScanItem[] = [];

/**
 * Ảnh đang chờ gửi của một bài, đồng thời chạy hàng đợi khi mở màn, khi có mạng lại và khi quay lại trang. Dùng ở mọi màn
 * của bài kiểm tra giấy để ảnh còn sót từ lần trước được gửi tiếp.
 */
export function usePaperScanQueue(examId: string): PaperScanItem[] {
  const q = paperScanQueue();
  const me = useSession((s) => s.me?.id);
  const items = useSyncExternalStore(q.subscribe, q.snapshot, () => NONE);
  useEffect(() => {
    if (!me) return;
    void q.kick();
    const online = () => void q.kick(true);
    const visible = () => {
      if (document.visibilityState === 'visible') void q.kick();
    };
    window.addEventListener('online', online);
    document.addEventListener('visibilitychange', visible);
    return () => {
      window.removeEventListener('online', online);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [q, me]);
  return items.filter((i) => i.examId === examId && i.accountId === me);
}
