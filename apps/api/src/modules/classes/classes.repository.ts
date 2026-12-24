import type {
  Account,
  ClassMember,
  Classroom,
  ClassroomKind,
  MemberStatus,
  Organization,
  OrgRole,
  Subject,
} from '../../generated/prisma/client';
import type { LiveForm } from '@classail/contracts';

/** Một dòng ở trang Lớp học (T-11): kèm chỗ chứa và số người học đang trong lớp (removedAt null). */
export type ClassListItem = Classroom & {
  org: Pick<Organization, 'name' | 'kind'>;
  _count: { members: number };
  subject?: Pick<Subject, 'id' | 'code'> | null;
};

/** Lớp kèm tên tổ chức và số người học đang trong lớp (T-12). */
export type ClassroomWithStats = ClassListItem;

/** Lớp tìm theo mã, kèm trạng thái khoá của chỗ chứa: người nhập mã chưa liên quan tới lớp nên guard chưa biết (RB-116). */
export type ClassroomForJoin = Classroom & {
  org: Pick<Organization, 'suspendedAt'>;
};

/** Một người học trong danh sách lớp, kèm tên và email lấy từ tài khoản và thông tin membership trong tổ chức. */
export type ClassMemberWithAccount = ClassMember & {
  account: Pick<Account, 'name' | 'email'> & {
    memberships?: { studentId: string | null; status: MemberStatus }[];
  };
};

/**
 * Tài khoản tìm theo email khi nhập danh sách lớp, kèm dấu hiệu đã kích hoạt: thời điểm đồng ý điều khoản và trạng
 * thái mọi dòng org_members của nó (service quyết định đã kích hoạt hay chưa).
 */
export type ImportAccountInfo = Pick<
  Account,
  'id' | 'kind' | 'name' | 'email' | 'termsAcceptedAt'
> & { memberships: { status: MemberStatus }[] };

export interface OrgMemberStudentInfo {
  id: string;
  orgId: string;
  accountId: string | null;
  studentId: string | null;
  email: string;
  name: string;
  role: OrgRole;
  status: MemberStatus;
  /** Hạn lời mời: dòng PENDING quá hạn thì nhập danh sách mời lại (RB-32). */
  expiresAt: Date;
  activationTokenHash: string | null;
}

/** Một lớp của người học (S-11), kèm tên giáo viên và tên tổ chức. */
export type MyClassItem = ClassMember & {
  classroom: Classroom & {
    owner: Pick<Account, 'name'>;
    org: Pick<Organization, 'name' | 'kind'>;
    /** Số thành viên chưa bị loại (removedAt null). */
    _count: { members: number };
  };
};

export interface ClassListFilter {
  ownerId: string;
  /** Bỏ trống: mọi lớp; true: chỉ lớp lưu trữ; false: chỉ lớp đang dùng. */
  archived?: boolean;
  q?: string;
  subjectId?: string;
  skip: number;
  take: number;
  orderBy: Partial<Record<'createdAt' | 'name', 'asc' | 'desc'>>;
}

export interface NewClassroom {
  orgId: string;
  ownerId: string;
  name: string;
  kind: ClassroomKind;
  code: string;
}

/** Token để Nest tiêm cài đặt (ClassesPrismaRepository) vào service. */
export const CLASSES_REPOSITORY = Symbol('CLASSES_REPOSITORY');

/**
 * Truy cập dữ liệu lớp và thành viên lớp. Service chỉ biết interface này; test thay bằng đối tượng giả.
 * Repository không quyết định nghiệp vụ (quyền, lưu trữ, mã hết hiệu lực) — việc đó ở service và policy.
 */
export interface ClassesRepository {
  /**
   * Id không gian cá nhân của `owner` (RB-122): tổ chức loại PERSONAL, mỗi tài khoản tối đa một, tạo khi chưa có. Hai
   * request cùng lúc vẫn ra một dòng.
   */
  ensurePersonalSpace(owner: { id: string; name: string }): Promise<string>;

  /** Mọi lớp của một chủ lớp, lọc archived theo archivedAt, tìm `q` theo tên lớp. */
  listByOwner(
    filter: ClassListFilter,
  ): Promise<{ items: ClassListItem[]; total: number }>;

  /** Lớp theo id kèm tên tổ chức và số người học đang trong lớp. */
  findById(id: string): Promise<ClassroomWithStats | null>;

  /** Lớp đang dùng mã `code` (đã chuẩn hoá chữ hoa); mã cũ sau khi đổi không còn tìm thấy (RB-21). */
  findByCode(code: string): Promise<ClassroomForJoin | null>;

  /** Mã đã có lớp nào dùng chưa, để sinh mã không trùng. */
  codeExists(code: string): Promise<boolean>;

  /** Tạo lớp với mã đã sinh. */
  create(data: NewClassroom): Promise<ClassroomWithStats>;

  /** Đổi tên lớp và tên gọi Lớp học, Nhóm học (bỏ trống thì giữ nguyên, RB-127). */
  rename(
    id: string,
    patch: { name: string; kind?: ClassroomKind },
  ): Promise<ClassroomWithStats>;
  setLiveForm(id: string, form: LiveForm): Promise<ClassroomWithStats>;

  /** Ghi archivedAt; lớp và lịch sử hoạt động giữ nguyên. */
  archive(id: string, at: Date): Promise<ClassroomWithStats>;

  /** Xoá archivedAt; lớp nhận thành viên và hoạt động mới như trước khi lưu trữ (RB-24). */
  unarchive(id: string): Promise<ClassroomWithStats>;

  /** Ghi đè mã; mã cũ hết hiệu lực ngay (RB-21). */
  setCode(id: string, code: string): Promise<void>;

  /** Người học đang trong lớp (removedAt null), sắp theo tên. */
  listMembers(classId: string): Promise<ClassMemberWithAccount[]>;

  /** Dòng thành viên của một tài khoản trong lớp, kể cả đã bị loại (removedAt khác null). */
  findMember(classId: string, accountId: string): Promise<ClassMember | null>;

  /** Thêm người học, hoặc đưa người đã bị loại vào lại (removedAt null, joinedAt = at); không tạo dòng trùng. */
  upsertMember(classId: string, accountId: string, at: Date): Promise<void>;

  /** Ghi removedAt, không xoá dòng, để giữ lịch sử (RB-23). */
  markMemberRemoved(
    classId: string,
    accountId: string,
    at: Date,
  ): Promise<void>;

  /** Lớp tài khoản đang là thành viên (removedAt null), kèm giáo viên và tổ chức, mới vào trước. */
  listByMember(accountId: string): Promise<MyClassItem[]>;

  /** Tìm thành viên tổ chức theo MSSV. */
  findOrgMemberByStudentId(
    orgId: string,
    studentId: string,
  ): Promise<OrgMemberStudentInfo | null>;

  /** Tìm thành viên tổ chức theo email. */
  findOrgMemberByEmail(
    orgId: string,
    email: string,
  ): Promise<OrgMemberStudentInfo | null>;

  /** Tìm tài khoản theo email. */
  findAccountByEmail(
    email: string,
  ): Promise<Pick<Account, 'id' | 'name' | 'email'> | null>;

  /** Batch: tìm tất cả thành viên tổ chức theo danh sách MSSV. */
  findOrgMembersByStudentIds(
    orgId: string,
    studentIds: string[],
  ): Promise<OrgMemberStudentInfo[]>;

  /** Batch: tìm tất cả thành viên tổ chức theo danh sách email. */
  findOrgMembersByEmails(
    orgId: string,
    emails: string[],
  ): Promise<OrgMemberStudentInfo[]>;

  /** Batch: tìm tất cả tài khoản theo danh sách email (không phân biệt hoa thường), kèm dấu hiệu đã kích hoạt. */
  findAccountsByEmails(emails: string[]): Promise<ImportAccountInfo[]>;

  /**
   * Thêm hoặc cập nhật sinh viên vào tổ chức và đưa vào lớp. Trả orgMemberId để phát event đúng. Dòng tổ chức đã có
   * mà còn INACTIVE và params có activationTokenHash thì ghi token, hạn mới (liên kết cũ hết hiệu lực).
   */
  importStudentToClass(params: {
    orgId: string;
    classId: string;
    accountId: string;
    studentId: string;
    name: string;
    email: string;
    status: MemberStatus;
    invitedById: string;
    at: Date;
    expiresAt: Date;
    activationTokenHash: string | null;
  }): Promise<{ isNewMember: boolean; orgMemberId: string }>;

  /** Nhập nhiều sinh viên trong một transaction. */
  importStudentsToClassBatch(
    paramsList: {
      orgId: string;
      classId: string;
      accountId: string;
      studentId: string;
      name: string;
      email: string;
      status: MemberStatus;
      invitedById: string;
      at: Date;
      expiresAt: Date;
      activationTokenHash: string | null;
    }[],
  ): Promise<{ isNewMember: boolean; orgMemberId: string }[]>;

  /** Tìm danh sách sinh viên chưa kích hoạt trong lớp kèm thông tin org_members. */
  findUnactivatedMembers(
    classId: string,
    orgId: string,
    accountId?: string,
  ): Promise<
    {
      accountId: string;
      email: string;
      name: string;
      orgMemberId: string;
      activationSentAt: Date | null;
      activationSendCount: number;
    }[]
  >;

  /** Cập nhật token kích hoạt mới khi gửi lại. */
  updateActivationToken(
    orgMemberId: string,
    tokenHash: string,
    expiresAt: Date,
    sent?: { at: Date; count: number },
  ): Promise<void>;
}
