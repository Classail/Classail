'use client';

import { SystemPending } from './SystemPending';

/** Tổng quan hệ thống (F67, RB-115): số đếm, hàng chờ, trạng thái gói, ngân sách AI, dịch vụ, biểu đồ xu hướng. TODO(SCRUM-314). Đổi khung tạm thành màn thật khi làm task này. */
export default function SystemOverview() {
  return (
    <SystemPending screen="overview" active="systemOverview" task="SCRUM-314" />
  );
}
