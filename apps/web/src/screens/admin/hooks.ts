import { useMe, useStore } from '../../mock/store';
import type { OrgMember } from '../../mock/types';

/** Tổ chức đang làm việc của tài khoản và quyền Quản trị trong tổ chức đó (RB-31). */
export function useAdminOrg() {
  const me = useMe();
  const org = useStore(
    (s) => s.orgs.find((o) => o.id === me?.activeOrgId) ?? null,
  );
  const members = useStore((s) => s.members);
  const orgMembers: OrgMember[] = org
    ? members.filter((m) => m.orgId === org.id)
    : [];
  const isAdmin =
    !!me &&
    !!org &&
    me.memberships.some((m) => m.orgId === org.id && m.role === 'admin');
  const noOrg = !!me && me.memberships.length === 0;
  const joinedAdmins = orgMembers.filter(
    (m) => m.role === 'admin' && m.status === 'joined',
  );
  return { me, org, orgMembers, isAdmin, noOrg, joinedAdmins };
}

export const fmtDate = (ts: number) => new Date(ts).toLocaleDateString('vi-VN');
