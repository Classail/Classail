'use client';

import type { ClassPrivacy, MyClassView } from '@classail/contracts';
import { StatusBadge } from '@classail/ui';
import { useT } from '@classail/web-core/i18n';
import { GroupFlag } from '../../components/GroupFlag';
import { useIsMobile } from '../../lib/useIsMobile';
import { eClass } from '../../lib/i18n/messages/e-class';
import { eGroups } from '../../lib/i18n/messages/e-groups';
import type { GroupRole } from './data';
import { PrivacyLabel } from './PrivacyLabel';
import { RoleChip } from './GroupRow';

/** Đầu trang nhóm (`ghead`): cờ, tên, Công khai hay Riêng tư, loại, số thành viên, vai trò của người xem. */
export function GroupHeading({
  group,
  role,
  description,
}: {
  group: Pick<MyClassView, 'id' | 'name' | 'kind' | 'memberCount'> & {
    privacy?: ClassPrivacy;
    archived?: boolean;
    teacherName?: string;
  };
  /** Vắng ở trang giới thiệu cho người ngoài. */
  role?: GroupRole;
  /** Mô tả nhóm, chỉ hiện ở trang giới thiệu. */
  description?: string;
}) {
  const t = useT(eGroups);
  const tk = useT(eClass);
  const phone = useIsMobile(768);
  const about = description && <p className="gdesc">{description}</p>;
  return (
    <>
      <div className="ghead">
        <GroupFlag id={group.id} size={phone ? 60 : 72} />
        <div className="ghead-main">
          <h1 className="h1">{group.name}</h1>
          <div className="gmeta">
            <PrivacyLabel privacy={group.privacy} />
            <span>{tk(`kind.${group.kind ?? 'CLASS'}`)}</span>
            <span>{t('members', { count: group.memberCount })}</span>
            {group.teacherName && (
              <span>{t('page.owner', { name: group.teacherName })}</span>
            )}
            {role && <RoleChip role={role} />}
            {group.archived && <StatusBadge kind="class-archived" />}
          </div>
          {!phone && about}
        </div>
      </div>
      {phone && about}
    </>
  );
}
