import type {
  AssignmentSummary,
  ClassPrivacy,
  ClassDetail,
  ClassSummary,
  MyAssignmentView,
  MyClassView,
  Paginated,
} from '@classail/contracts';
import { api, ApiError } from '@classail/web-core/api';
import { P } from '../../routes';
import {
  fetchMyAssignments,
  fetchMyClasses,
  inClass,
  phaseOf,
} from '../learner/data';
import { fetchCommunityGroup } from '../community/data';
import { getClass, isClassForbidden } from '../teacher/classApi';

/**
 * Dữ liệu trang Nhóm và Trang chủ (NH-01, NH-07), ghép từ các API lớp và bài giao đang có. Trong API nhóm vẫn là lớp
 * (`classes`); GET /classes là nhóm mình quản lý (Chủ nhóm hoặc Admin, theo `myRole`), GET /me/classes là nhóm mình là
 * Thành viên.
 */
export type GroupRole = 'owner' | 'admin' | 'member';

/** Vai trò của mình ở một nhóm quản lý được; máy chủ chưa có vai trò Admin thì không trả `myRole`. */
export const managerRole = (
  c: Pick<ClassSummary, 'myRole'>,
): Exclude<GroupRole, 'member'> => (c.myRole === 'ADMIN' ? 'admin' : 'owner');

export type GroupItem = {
  id: string;
  name: string;
  role: GroupRole;
  members: number;
  archived: boolean;
  /** Chủ nhóm, Admin: số bài đang mở của nhóm. Thành viên: số bài mình chưa làm xong. */
  open: number;
  /** Vắng khi máy chủ chưa có nhóm Công khai (RB-144). */
  privacy?: ClassPrivacy;
  /** Chủ nhóm, Admin: số người đang chờ duyệt và lúc người đầu tiên gửi. */
  pending: number;
  pendingSince?: string | null;
  to: string;
};

export type GroupsData = {
  managed: GroupItem[];
  joined: GroupItem[];
  /** Nhóm chưa lưu trữ mình là Chủ nhóm, tính vào gói cá nhân; lớp cũ của tổ chức thì không (RB-125, RB-135). */
  usedByPlan: number;
  /** Bài đang mở của các nhóm mình quản lý, mới nhất trước. */
  openAssignments: AssignmentSummary[];
  /** Bài được giao cho mình, máy chủ đã sắp. */
  myAssignments: MyAssignmentView[];
};

/** Bài mình còn phải làm: chưa bắt đầu hoặc đang làm dở. */
export const isTodo = (r: MyAssignmentView) =>
  ['todo', 'doing'].includes(phaseOf(r));

/** Nhóm tính vào hạn mức gói của mình: mình là Chủ nhóm, chưa lưu trữ, không thuộc tổ chức (RB-125, RB-135). */
export const countsToPlan = (c: ClassSummary) =>
  !c.archived && !c.orgName && managerRole(c) === 'owner';

export function toGroups(
  classes: ClassSummary[],
  openAssignments: AssignmentSummary[],
  myClasses: MyClassView[],
  myAssignments: MyAssignmentView[],
): GroupsData {
  const active = (a: { archived: boolean }, b: { archived: boolean }) =>
    Number(a.archived) - Number(b.archived);
  return {
    managed: [...classes]
      .sort(
        (a, b) =>
          active(a, b) || Date.parse(b.createdAt) - Date.parse(a.createdAt),
      )
      .map((c) => ({
        id: c.id,
        name: c.name,
        role: managerRole(c),
        members: c.memberCount,
        archived: c.archived,
        open:
          c.openAssignmentCount ??
          openAssignments.filter((a) => a.classId === c.id).length,
        privacy: c.privacy,
        pending: c.archived ? 0 : (c.pendingRequestCount ?? 0),
        pendingSince: c.oldestPendingRequestAt,
        to: P.group(c.id),
      })),
    joined: [...myClasses].sort(active).map((c) => ({
      id: c.id,
      name: c.name,
      role: 'member',
      members: c.memberCount,
      archived: c.archived,
      open: myAssignments.filter((r) => inClass(r, c) && isTodo(r)).length,
      privacy: c.privacy,
      pending: 0,
      to: P.group(c.id),
    })),
    usedByPlan: classes.filter(countsToPlan).length,
    openAssignments,
    myAssignments,
  };
}

export async function loadGroups(): Promise<GroupsData> {
  const [classes, open, myClasses, myAssignments] = await Promise.all([
    api<Paginated<ClassSummary>>('/classes', { query: { pageSize: 100 } }),
    api<Paginated<AssignmentSummary>>('/assignments', {
      query: { status: 'OPEN', pageSize: 100 },
    }),
    fetchMyClasses(),
    fetchMyAssignments(),
  ]);
  return toGroups(classes.data, open.data, myClasses, myAssignments);
}

/**
 * Một nhóm theo vai trò của người xem. `outsider`: không ở trong nhóm nhưng nhóm có trang giới thiệu (RB-145); null:
 * không ở trong nhóm hoặc nhóm không tồn tại, báo như nhau (RB-19).
 */
export type GroupData =
  | { role: 'manager'; cls: ClassDetail }
  | { role: 'member'; group: MyClassView }
  | { role: 'outsider' };

export async function loadGroup(id: string): Promise<GroupData | null> {
  try {
    return { role: 'manager', cls: await getClass(id) };
  } catch (e) {
    if (!isClassForbidden(e)) throw e;
  }
  const group = (await fetchMyClasses()).find((c) => c.id === id);
  if (group) return { role: 'member', group };
  try {
    await fetchCommunityGroup(id);
    return { role: 'outsider' };
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}
