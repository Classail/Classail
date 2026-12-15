import type {
  Account,
  MemberStatus,
  OrgMember,
  OrgRole,
  Organization,
} from '../../generated/prisma/client';

/** Tổ chức kèm số thành viên đã tham gia (JOINED), dùng cho OrganizationView.memberCount. */
export type OrganizationWithCount = Organization & {
  _count: { members: number };
};

/**
 * Một dòng org_members (thành viên hoặc lời mời) kèm tên tổ chức và tên người mời: đủ dựng MemberView,
 * InvitationView, ActivationView và InvitationCreatedEvent mà không truy vấn thêm.
 */
export type MemberRecord = OrgMember & {
  org: Pick<Organization, 'id' | 'name'>;
  invitedBy: Pick<Account, 'name'> | null;
};

/**
 * Tài khoản kèm mọi dòng org_members của nó (mọi trạng thái) và số hoạt động đã có. Đủ để policy tính
 * isAdminAccount, usedAsRegular, inviteConflict (RB-43, RB-44) mà không truy vấn thêm.
 */
export type AccountWithUsage = Account & {
  memberships: Pick<OrgMember, 'orgId' | 'role' | 'status'>[];
  _count: {
    quizzes: number;
    classesOwned: number;
    classMemberships: number;
    assignmentsOwned: number;
    assignmentsGiven: number;
    attempts: number;
    liveSessions: number;
  };
};

export interface MemberListFilter {
  orgId: string;
  role?: OrgRole;
  status?: MemberStatus;
  /** Tìm trong tên hoặc email, không phân biệt hoa thường. */
  q?: string;
  skip: number;
  take: number;
  orderBy: Partial<Record<'invitedAt' | 'name' | 'email', 'asc' | 'desc'>>;
}

export interface CreateOrganizationData {
  name: string;
  domain: string | null;
  /** Người đăng ký, thành quản trị viên đầu tiên (ADMIN, JOINED). */
  admin: Pick<Account, 'id' | 'email' | 'name'>;
  at: Date;
}

export interface UpdateOrganizationData {
  name?: string;
  /** null: xoá tên miền. */
  domain?: string | null;
}

/** Một lời mời mới, hoặc ghi đè dòng cũ cùng (orgId, email) khi mời lại (DR-12). */
export interface InvitationData {
  orgId: string;
  email: string;
  name: string;
  role: OrgRole;
  /** PENDING cho TH1, INACTIVE cho TH2. */
  status: Extract<MemberStatus, 'PENDING' | 'INACTIVE'>;
  /** TH1: tài khoản sẵn có. TH2: id người dùng Auth vừa tạo (hoặc tài khoản TH2 chưa kích hoạt dùng lại). */
  accountId: string;
  invitedById: string;
  invitedAt: Date;
  expiresAt: Date;
  /** Chỉ TH2: hashToken(token). TH1 là null. */
  activationTokenHash: string | null;
}

/** Gửi lại hoặc mời lại một dòng có sẵn (RB-32). */
export interface RenewInvitationData {
  status: Extract<MemberStatus, 'PENDING' | 'INACTIVE'>;
  invitedById: string;
  invitedAt: Date;
  expiresAt: Date;
  /** Token mới khi dòng còn INACTIVE; null với tài khoản đã kích hoạt. */
  activationTokenHash: string | null;
  /** Khi gửi lại liên kết kích hoạt: ghi mốc và số lần gửi trong cửa sổ RB-57. */
  sent?: { at: Date; count: number };
}

/** Token để Nest tiêm cài đặt (OrganizationsPrismaRepository) vào service. */
export const ORGANIZATIONS_REPOSITORY = Symbol('ORGANIZATIONS_REPOSITORY');

/**
 * Truy cập dữ liệu tổ chức, thành viên, lời mời. Service chỉ biết interface này; test thay bằng đối tượng giả.
 * Repository không quyết định nghiệp vụ (quyền, trạng thái, hạn) — việc đó ở service và policy.
 */
export interface OrganizationsRepository {
  /** Trong một giao dịch: tạo tổ chức, dòng ADMIN JOINED cho người đăng ký, đặt activeOrgId của họ. */
  createWithAdmin(data: CreateOrganizationData): Promise<OrganizationWithCount>;

  /**
   * Id và tên mọi tổ chức, để service so tên đã chuẩn hoá khi tạo hay đổi tên (chặn trùng tên). So trong service
   * thay vì SQL để cách chuẩn hoá (NFC, gộp khoảng trắng, chữ thường) không phụ thuộc collation của database.
   */
  listOrganizationNames(): Promise<Array<{ id: string; name: string }>>;

  /** Tổ chức kèm số thành viên JOINED. */
  findById(orgId: string): Promise<OrganizationWithCount | null>;

  /** Sửa tên, tên miền; trả bản mới kèm số thành viên. */
  update(
    orgId: string,
    data: UpdateOrganizationData,
  ): Promise<OrganizationWithCount>;

  /** Thành viên và lời mời của một tổ chức (mọi trạng thái), có lọc và phân trang. */
  listMembers(
    filter: MemberListFilter,
  ): Promise<{ items: MemberRecord[]; total: number }>;

  /** Một dòng org_members theo id. */
  findMember(memberId: string): Promise<MemberRecord | null>;

  /** Dòng org_members có activationTokenHash bằng `tokenHash` (TH2). */
  findMemberByActivationTokenHash(
    tokenHash: string,
  ): Promise<MemberRecord | null>;

  /** Các dòng sẵn có trong tổ chức của những email này (so không phân biệt hoa thường), để phân loại SKIP hay mời lại. */
  findMembersByEmails(orgId: string, emails: string[]): Promise<OrgMember[]>;

  /** Số quản trị viên đã tham gia (ADMIN, JOINED, tài khoản chưa xoá) của tổ chức (RB-44). */
  countJoinedAdmins(orgId: string): Promise<number>;

  /** Tài khoản có email nằm trong danh sách (so không phân biệt hoa thường), kèm dòng org_members và số hoạt động. */
  findAccountsByEmails(emails: string[]): Promise<AccountWithUsage[]>;

  /** Một tài khoản kèm dòng org_members và số hoạt động (đăng ký tổ chức, chấp nhận lời mời). */
  findAccountWithUsage(accountId: string): Promise<AccountWithUsage | null>;

  /**
   * Tạo hoặc ghi đè dòng (orgId, email) thành lời mời mới, respondedAt về null. Dòng cũ tìm theo email không phân
   * biệt hoa thường và được ghi lại email đã chuẩn hoá.
   */
  upsertInvitation(data: InvitationData): Promise<MemberRecord>;

  /** Gia hạn một lời mời có sẵn; `sent` cập nhật bộ đếm riêng cho người nhận INACTIVE (RB-57). */
  renewInvitation(
    memberId: string,
    data: RenewInvitationData,
  ): Promise<MemberRecord>;

  /** Đổi vai trò của một dòng. */
  updateRole(memberId: string, role: OrgRole): Promise<MemberRecord>;

  /**
   * Trong một giao dịch: ghi removedAt, bỏ activeOrgId của tài khoản nếu đang trỏ tới tổ chức này (RB-34). Có
   * `assertCanRemove` thì trước khi xoá khoá dòng tổ chức (SELECT … FOR UPDATE), đọc lại dòng và đếm quản trị viên
   * như countJoinedAdmins rồi gọi hàm này (service ném LAST_ADMIN thì huỷ giao dịch), để hai quản trị viên loại nhau
   * cùng lúc không làm tổ chức mất quản trị viên (RB-44). Dòng đã bị loại trước đó thì không làm gì.
   */
  removeMember(
    member: Pick<OrgMember, 'id' | 'orgId' | 'accountId'>,
    at: Date,
    assertCanRemove?: (
      current: Pick<OrgMember, 'role' | 'status'>,
      joinedAdminCount: number,
    ) => void,
  ): Promise<void>;

  /** Trong một giao dịch: JOINED, respondedAt, activeOrgId nếu còn trống, đánh dấu đã đọc thông báo lời mời. */
  accept(
    member: Pick<OrgMember, 'id' | 'orgId'>,
    accountId: string,
    at: Date,
  ): Promise<MemberRecord>;

  /** DECLINED, respondedAt, đánh dấu đã đọc thông báo lời mời. */
  decline(memberId: string, at: Date): Promise<MemberRecord>;

  /**
   * Trong một giao dịch: chỉ cập nhật dòng được kích hoạt sang PENDING hoặc JOINED, đặt tên và xoá activationTokenHash.
   * `at` là clock.now() của service, ghi vào respondedAt khi JOINED.
   */
  activate(
    memberId: string,
    accountId: string,
    name: string,
    targetStatus: MemberStatus,
    at: Date,
  ): Promise<MemberRecord>;

  /**
   * Kích hoạt bằng phiên đăng nhập đã xác minh email (F65, RB-57, RB-133). Trong một giao dịch, với mọi dòng INACTIVE
   * còn hạn (expiresAt > at), chưa gỡ, vai trò Giảng viên/Người học của tài khoản: dòng có MSSV (giảng viên nhập vào
   * lớp) → JOINED và respondedAt; lời mời tổ chức → PENDING; xoá activationTokenHash; activeOrgId lấy tổ chức JOINED
   * đầu tiên nếu còn trống. Chỉ trả các dòng thật sự đổi, nên hai request song song của cùng phiên không kích hoạt
   * hai lần.
   */
  activateByVerifiedSession(
    accountId: string,
    at: Date,
  ): Promise<Array<Pick<OrgMember, 'id' | 'orgId' | 'status'>>>;

  /** Tìm các dòng org_members theo email (mọi tổ chức, không phân biệt hoa thường). */
  findMembersByEmailAcrossOrgs(email: string): Promise<MemberRecord[]>;

  /**
   * Cập nhật token kích hoạt cho dòng org_members. `sent`: ghi activation_sent_at, activation_send_count (đếm lần gửi
   * lại trong giờ, RB-57).
   */
  updateActivationToken(
    memberId: string,
    tokenHash: string,
    expiresAt: Date,
    sent?: { at: Date; count: number },
  ): Promise<MemberRecord>;
}
