'use client';

import { useEffect } from 'react';
import { tr } from '@classail/web-core/i18n';
import { toast } from '@classail/ui';
import { fPaperScan } from '@/lib/i18n/messages/f-paper-scan';
import { paperScanQueue, usePaperScanQueue } from '@/lib/paperScan/uploads';
import { P } from '@/routes';

/**
 * Chạy hàng đợi ảnh phiếu ở mọi màn đã đăng nhập (RB-73): ảnh còn sót được gửi tiếp, ảnh quá hạn được xoá dù giảng viên
 * không mở lại bài. Ảnh bị bỏ khi không ở màn quét của bài đó thì báo ở đây, vì màn quét mới có danh sách kết quả.
 */
export function PaperScanUploads() {
  usePaperScanQueue('');
  useEffect(() => {
    let lost = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = paperScanQueue().onOutcome((o) => {
      if (o.kind === 'uploaded') return;
      if (window.location.pathname === P.paperScan(o.item.examId)) return;
      lost += 1;
      clearTimeout(timer);
      timer = setTimeout(() => {
        toast(tr(fPaperScan, 'scan.lost', { count: lost }), 'danger');
        lost = 0;
      }, 500);
    });
    return () => {
      off();
      clearTimeout(timer);
    };
  }, []);
  return null;
}
