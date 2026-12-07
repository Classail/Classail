'use client';

import { SystemPending } from './SystemPending';

/** Danh sách tổ chức (F68, RB-116): tìm, lọc theo gói, trạng thái khoá, trạng thái gói. TODO(SCRUM-315). Đổi khung tạm thành màn thật khi làm task này. */
export default function SystemOrgs() {
  return <SystemPending screen="orgs" active="systemOrgs" task="SCRUM-315" />;
}
