'use client';

import type { ClassStaffView } from '@classail/contracts';
import { useT } from '@classail/web-core/i18n';
import { AccountAvatar } from '../../components/AccountAvatar';
import { eGroups } from '../../lib/i18n/messages/e-groups';

/** Chủ nhóm và các Admin: ảnh, tên, vai trò. */
export function StaffList({
  staff,
  roles = true,
}: {
  staff: ClassStaffView[];
  /** false khi tiêu đề đã nói rõ đó là Chủ nhóm. */
  roles?: boolean;
}) {
  const t = useT(eGroups);
  return (
    <ul className="staff-list">
      {staff.map((person, i) => (
        <li key={i}>
          <AccountAvatar avatar={person.avatar} name={person.name} />
          <span className="md">{person.name}</span>
          {roles && (
            <span className="sm muted">
              {t(person.role === 'OWNER' ? 'role.owner' : 'role.admin')}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
