import type {
  AvatarView,
  ClassCodeLookup,
  ClassDetail,
  ClassMemberView,
  ClassSummary,
  EnrollResponse,
  MyClassView,
} from '@classail/contracts';
import type { Classroom, Organization } from '../../generated/prisma/client';
import type {
  ClassListItem,
  ClassMemberWithAccount,
  ClassroomWithStats,
  MyClassItem,
} from './classes.repository';

export function toClassCodeLookup(
  classroom: Pick<Classroom, 'id' | 'name'>,
): ClassCodeLookup {
  return { id: classroom.id, name: classroom.name };
}

// Đổi bản ghi database sang response ở @classail/contracts. Không trả thẳng bản ghi Prisma ra ngoài.
// Làm sẵn vì chỉ chép trường. memberCount lấy từ _count đã lọc removedAt null ở repository.

/** Tên tổ chức để hiện ra; không gian cá nhân không phải tổ chức nên là null (RB-122). */
export function orgNameOf(
  org: Pick<Organization, 'name' | 'kind'>,
): string | null {
  return org.kind === 'PERSONAL' ? null : org.name;
}

export function toClassSummary(item: ClassListItem): ClassSummary {
  return {
    id: item.id,
    name: item.name,
    kind: item.kind,
    subjectId: item.subjectId,
    subjectCode: item.subject?.code ?? null,
    semester: item.semester,
    academicYear: item.academicYear,
    code: item.code,
    archived: item.archivedAt !== null,
    memberCount: item._count.members,
    createdAt: item.createdAt.toISOString(),
    orgName: orgNameOf(item.org),
  };
}

export function toClassDetail(classroom: ClassroomWithStats): ClassDetail {
  return {
    ...toClassSummary(classroom),
    orgId: classroom.orgId,
    orgName: orgNameOf(classroom.org),
    liveForm: classroom.liveForm as ClassDetail['liveForm'],
  };
}

/** Chỉ chủ lớp xem được (có email người học). */
export function toClassMemberView(
  member: ClassMemberWithAccount,
  avatar: AvatarView | null,
): ClassMemberView {
  const orgMember = member.account.memberships?.[0];
  return {
    accountId: member.accountId,
    name: member.account.name,
    email: member.account.email,
    studentId: orgMember?.studentId ?? null,
    // Dòng danh bạ của chỗ chứa; người vào lớp bằng mã có thể không có dòng nào, là đang dùng (RB-46). Trạng thái thật:
    // PENDING, DECLINED không hiện là "đã kích hoạt" (chỉ INACTIVE mới gửi lại được).
    status: orgMember?.status ?? 'JOINED',
    joinedAt: member.joinedAt.toISOString(),
    avatar,
  };
}

export function toMyClassView(item: MyClassItem): MyClassView {
  return {
    id: item.classroom.id,
    name: item.classroom.name,
    teacherName: item.classroom.owner.name,
    kind: item.classroom.kind,
    orgName: orgNameOf(item.classroom.org),
    archived: item.classroom.archivedAt !== null,
    memberCount: item.classroom._count.members,
    joinedAt: item.joinedAt.toISOString(),
  };
}

export function toEnrollResponse(
  classroom: Pick<Classroom, 'id' | 'name'>,
  alreadyMember: boolean,
): EnrollResponse {
  return {
    classId: classroom.id,
    className: classroom.name,
    alreadyMember,
  };
}
