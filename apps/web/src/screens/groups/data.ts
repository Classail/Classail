import type {
  AssignmentSummary,
  ClassDetail,
  ClassSummary,
  MyAssignmentView,
  MyClassView,
  Paginated,
} from '@classail/contracts';
import { api } from '@classail/web-core/api';
import { P } from '../../routes';
import {
  fetchMyAssignments,
  fetchMyClasses,
  inClass,
  phaseOf,
} from '../learner/data';
import { getClass, isClassForbidden } from '../teacher/classApi';

/**
 * Dữ liệu trang Nhóm và Trang chủ (NH-01, NH-07), ghép từ các API lớp và bài giao đang có. Trong API nhóm vẫn là lớp
 * (`classes`); vai trò suy từ danh sách: có ở GET /classes là chủ nhóm, có ở GET /me/classes là thành viên.
 */
export type GroupItem = {
  id: string;
  name: string;
  role: 'owner' | 'member';
  members: number;
  archived: boolean;
  /** Chủ nhóm: số bài đang mở. Thành viên: số bài mình chưa làm xong. */
  open: number;
  to: string;
};

export type GroupsData = {
  managed: GroupItem[];
  joined: GroupItem[];
  /** Nhóm chưa lưu trữ tính vào gói cá nhân; lớp cũ của tổ chức thì không (RB-135). */
  usedByPlan: number;
  /** Bài đang mở của các nhóm mình quản lý, mới nhất trước. */
  openAssignments: AssignmentSummary[];
  /** Bài được giao cho mình, máy chủ đã sắp. */
  myAssignments: MyAssignmentView[];
};

/** Bài mình còn phải làm: chưa bắt đầu hoặc đang làm dở. */
export const isTodo = (r: MyAssignmentView) =>
  ['todo', 'doing'].includes(phaseOf(r));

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
        role: 'owner',
        members: c.memberCount,
        archived: c.archived,
        open: openAssignments.filter((a) => a.classId === c.id).length,
        to: P.group(c.id),
      })),
    joined: [...myClasses].sort(active).map((c) => ({
      id: c.id,
      name: c.name,
      role: 'member',
      members: c.memberCount,
      archived: c.archived,
      open: myAssignments.filter((r) => inClass(r, c) && isTodo(r)).length,
      to: P.group(c.id),
    })),
    usedByPlan: classes.filter((c) => !c.archived && !c.orgName).length,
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

/** Một nhóm theo vai trò của người xem; null là không ở trong nhóm hoặc nhóm không tồn tại (RB-19: báo như nhau). */
export type GroupData =
  { role: 'owner'; cls: ClassDetail } | { role: 'member'; group: MyClassView };

export async function loadGroup(id: string): Promise<GroupData | null> {
  try {
    return { role: 'owner', cls: await getClass(id) };
  } catch (e) {
    if (!isClassForbidden(e)) throw e;
  }
  const group = (await fetchMyClasses()).find((c) => c.id === id);
  return group ? { role: 'member', group } : null;
}
