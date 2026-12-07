'use client';

import { SystemPending } from './SystemPending';

/** Tra cứu tài khoản (F70, RB-118). TODO(SCRUM-317). Đổi khung tạm thành màn thật khi làm task này. */
export default function SystemAccounts() {
  return (
    <SystemPending screen="accounts" active="systemAccounts" task="SCRUM-317" />
  );
}
