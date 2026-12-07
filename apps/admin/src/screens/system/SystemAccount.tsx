'use client';

import { useParams } from '@aquora/web-core/router';
import { SystemPending } from './SystemPending';

/** Chi tiết theo `accountId` ở đường dẫn. TODO(SCRUM-317): tải bằng systemApi, hiện số đếm, lịch sử, nút khoá và mở khoá. */
export default function SystemAccount() {
  const { accountId = '' } = useParams<{ accountId: string }>();
  return (
    <SystemPending
      screen="account"
      active="systemAccounts"
      task={`SCRUM-317 (${accountId})`}
    />
  );
}
