'use client';

import { SystemPending } from './SystemPending';

/** Gói dịch vụ (F69, RB-117): danh mục gói, tạo, sửa, ngừng bán. TODO(SCRUM-316). Đổi khung tạm thành màn thật khi làm task này. */
export default function SystemPlans() {
  return <SystemPending screen="plans" active="systemPlans" task="SCRUM-316" />;
}
