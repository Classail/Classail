import type {
  ClassCodeLookup,
  ClassDetail,
  ClassMemberView,
  ClassSummary,
  EnrollResponse,
  MyClassView,
} from '@classail/contracts';
import type { Classroom } from '../../generated/prisma/client';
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

export function toClassSummary(item: ClassListItem): ClassSummary {
  return {
    id: item.id,
    name: item.name,
    subjectId: item.subjectId,
    subjectCode: item.subject?.code ?? null,
    semester: item.semester,
    academicYear: item.academicYear,
    code: item.code,
    archived: item.archivedAt !== null,
    memberCount: item._count.members,
    createdAt: item.createdAt.toISOString(),
  };
}

export function toClassDetail(classroom: ClassroomWithStats): ClassDetail {
  return {
    ...toClassSummary(classroom),
    orgId: classroom.orgId,
    orgName: classroom.org.name,
    liveForm: classroom.liveForm as ClassDetail['liveForm'],
  };
}

/** Chỉ chủ lớp xem được (có email người học). */
export function toClassMemberView(
  member: ClassMemberWithAccount,
): ClassMemberView {
  const orgMember = member.account.memberships?.[0];
  return {
    accountId: member.accountId,
    name: member.account.name,
    email: member.account.email,
    studentId: orgMember?.studentId ?? null,
    // Trạng thái thật trong tổ chức: PENDING, DECLINED không hiện là "đã kích hoạt" (chỉ INACTIVE mới gửi lại được).
    status: orgMember?.status ?? 'JOINED',
    joinedAt: member.joinedAt.toISOString(),
  };
}

export function toMyClassView(item: MyClassItem): MyClassView {
  return {
    id: item.classroom.id,
    name: item.classroom.name,
    teacherName: item.classroom.owner.name,
    orgName: item.classroom.org.name,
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
