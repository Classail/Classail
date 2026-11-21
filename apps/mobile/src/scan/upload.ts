import type { PaperSheetView, UploadPaperSheetFields } from '@aquora/contracts';
import { api } from '../lib/api';
import type { QueueItem } from './queue';

/** Gửi một ảnh trong hàng đợi lên API nhận dạng (F22). Máy chủ nhận dạng, chấm và trả phiếu (RB-72). */
export async function uploadQueuedSheet(
  item: QueueItem,
): Promise<PaperSheetView> {
  const fields: UploadPaperSheetFields = {
    source: 'CAMERA',
    clientUploadId: item.id,
  };
  const form = new FormData();
  // React Native gửi tệp trong FormData bằng đối tượng { uri, name, type }.
  form.append('image', {
    uri: item.fileUri,
    name: `${item.id}.jpg`,
    type: 'image/jpeg',
  } as unknown as Blob);
  form.append('source', fields.source);
  form.append('clientUploadId', item.id);
  return api<PaperSheetView>(
    `/paper-exams/${encodeURIComponent(item.examId)}/sheets`,
    {
      method: 'POST',
      form,
    },
  );
}
