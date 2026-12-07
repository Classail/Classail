'use client';

import { useParams } from '@aquora/web-core/router';
import { SystemPending } from './SystemPending';

/** Chi tiết theo `orgId` ở đường dẫn. TODO(SCRUM-315): tải bằng systemApi, hiện số đếm, lịch sử, nút khoá và mở khoá. */
export default function SystemOrg() {
  const { orgId = '' } = useParams<{ orgId: string }>();
  return (
    <SystemPending
      screen="org"
      active="systemOrgs"
      task={`SCRUM-315 (${orgId})`}
    />
  );
}
