'use client';

import { ChevronRight } from 'lucide-react';
import { Ic, StatusBadge } from '@classail/ui';
import { Link } from '@classail/web-core/router';
import { useT } from '@classail/web-core/i18n';
import { GroupFlag } from '../../components/GroupFlag';
import { useIsMobile } from '../../lib/useIsMobile';
import { eGroups } from '../../lib/i18n/messages/e-groups';
import type { GroupItem, GroupRole } from './data';

/** Vai trò trong nhóm (RB-149): Chủ nhóm, Admin nền nước nông; Thành viên chỉ có viền. */
export function RoleChip({ role }: { role: GroupRole }) {
  const t = useT(eGroups);
  return (
    <span className={`badge chip-${role === 'member' ? 'member' : 'owner'}`}>
      {t(`role.${role}`)}
    </span>
  );
}

/** Tình trạng nhóm: việc mình phải làm (duyệt người, làm bài) thì nhấn, số bài đang mở chỉ là thông tin. */
export function GroupStatus({ group }: { group: GroupItem }) {
  const t = useT(eGroups);
  if (group.pending > 0)
    return (
      <span className="sm todo-note">
        {t('requests.pending', { count: group.pending })}
      </span>
    );
  if (group.open === 0)
    return <span className="sm muted">{t('nothingNew')}</span>;
  return group.role === 'member' ? (
    <span className="sm todo-note">{t('todo', { count: group.open })}</span>
  ) : (
    <span className="sm muted">{t('open', { count: group.open })}</span>
  );
}

/** Một nhóm dạng dòng: Trang chủ (mọi cỡ màn) và trang Nhóm trên điện thoại. */
export function GroupRow({ group }: { group: GroupItem }) {
  const t = useT(eGroups);
  const phone = useIsMobile(768);
  return (
    <Link to={group.to} className="row">
      <GroupFlag id={group.id} />
      <span className="row-text">
        <span className="row-title">{group.name}</span>
        <span className="sm muted">
          {phone
            ? t(`role.${group.role}`)
            : t('members', { count: group.members })}
          {!group.archived && (
            <>
              {', '}
              <span
                className={
                  group.pending > 0 ||
                  (group.role === 'member' && group.open > 0)
                    ? 'todo-note'
                    : 'row-note'
                }
              >
                {group.pending > 0
                  ? t('requests.pending', { count: group.pending })
                  : group.open === 0
                    ? t('nothingNewInline')
                    : t(group.role === 'member' ? 'todo' : 'open', {
                        count: group.open,
                      })}
              </span>
            </>
          )}
        </span>
      </span>
      {group.archived && <StatusBadge kind="class-archived" />}
      {phone ? (
        <span className="row-end">
          <Ic i={ChevronRight} size={18} />
        </span>
      ) : (
        <RoleChip role={group.role} />
      )}
    </Link>
  );
}
