import type {
  AvatarView,
  ClassCodeLookup,
  ClassDetail,
  ClassMemberView,
  ClassRole,
  ClassSummary,
  EnrollResponse,
  MyClassView,
  PlanFeature,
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

/** Tính năng và hạn mức theo gói của Chủ nhóm (PlansService.classPlanOf). */
export interface ClassPlanInfo {
  features: PlanFeature[];
  readOnlyFeatures: PlanFeature[];
  adminLimit: number;
}

/** Phần của bản ghi lớp đủ để dựng ClassSummary; mô-đun subjects không nạp số bài đang mở. */
type ClassSummarySource = Omit<ClassListItem, '_count' | 'members'> & {
  _count: { members: number; assignments?: number };
};

/** Vai trò và gói để trống khi nơi gọi chỉ có lớp của chính Chủ nhóm (subjects). */
export function toClassSummary(
  item: ClassSummarySource,
  myRole: Exclude<ClassRole, 'MEMBER'> = 'OWNER',
  plan?: ClassPlanInfo,
): ClassSummary {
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
    myRole,
    ...(item._count.assignments === undefined
      ? {}
      : { openAssignmentCount: item._count.assignments }),
    ...(plan
      ? { features: plan.features, readOnlyFeatures: plan.readOnlyFeatures }
      : {}),
  };
}

export function toClassDetail(
  classroom: ClassroomWithStats,
  myRole: Exclude<ClassRole, 'MEMBER'>,
  plan: ClassPlanInfo,
  ownerAvatar: AvatarView | null,
): ClassDetail {
  return {
    ...toClassSummary(classroom, myRole, plan),
    orgId: classroom.orgId,
    orgName: orgNameOf(classroom.org),
    liveForm: classroom.liveForm as ClassDetail['liveForm'],
    adminCount: classroom.members.length,
    adminLimit: plan.adminLimit,
    owner: {
      name: classroom.owner.name,
      email: classroom.owner.email,
      avatar: ownerAvatar,
    },
  };
}

/** Chỉ Chủ nhóm và Admin xem được (có email người học). */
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
    role: member.role,
    avatar,
  };
}

/** `avatars`: ảnh của Chủ nhóm rồi tới từng Admin, cùng thứ tự với `classroom.members`. */
export function toMyClassView(
  item: MyClassItem,
  avatars: readonly (AvatarView | null)[],
): MyClassView {
  return {
    id: item.classroom.id,
    name: item.classroom.name,
    teacherName: item.classroom.owner.name,
    kind: item.classroom.kind,
    orgName: orgNameOf(item.classroom.org),
    archived: item.classroom.archivedAt !== null,
    memberCount: item.classroom._count.members,
    joinedAt: item.joinedAt.toISOString(),
    staff: [
      {
        name: item.classroom.owner.name,
        role: 'OWNER',
        avatar: avatars[0] ?? null,
      },
      ...item.classroom.members.map((m, i) => ({
        name: m.account.name,
        role: 'ADMIN' as const,
        avatar: avatars[i + 1] ?? null,
      })),
    ],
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
