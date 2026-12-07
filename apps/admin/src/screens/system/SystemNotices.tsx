'use client';

import { SystemPending } from './SystemPending';

/** Thông báo hệ thống (F72, RB-120): tạo, sửa, gỡ, xem trước dải thông báo. TODO(SCRUM-319). Đổi khung tạm thành màn thật khi làm task này. */
export default function SystemNotices() {
  return (
    <SystemPending screen="notices" active="systemNotices" task="SCRUM-319" />
  );
}
