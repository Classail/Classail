'use client';

import { SystemPending } from './SystemPending';

/** Chi phí AI (F71, RB-119): theo ngày, mô hình, tính năng, ngân sách. TODO(SCRUM-318). Đổi khung tạm thành màn thật khi làm task này. */
export default function SystemAi() {
  return <SystemPending screen="ai" active="systemAi" task="SCRUM-318" />;
}
