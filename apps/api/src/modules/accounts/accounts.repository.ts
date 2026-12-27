import type {
  AccountDeletionBlocker,
  AvatarChoice,
  OrgRole,
  QuizStatus,
  Locale,
  QuizVisibility,
  ThemePreference,
} from '@classail/contracts';
import type {
  Account,
  OrgMember,
  Organization,
} from '../../generated/prisma/client';

/** Một tổ chức đã tham gia, kèm tên tổ chức để hiện ở C-07. */
export type MembershipWithOrg = OrgMember & {
  org: Pick<Organization, 'name'>;
};

/** Tài khoản kèm các dòng org_members trạng thái JOINED (RB-31). */
export type AccountProfile = Omit<Account, 'kind'> & {
  memberships: MembershipWithOrg[];
};

/** Một lời mời gửi tới tôi: kèm tên tổ chức và tên người mời (null khi người mời đã bị xoá). */
export type InvitationRecord = OrgMember & {
  org: Pick<Organization, 'name'>;
  invitedBy: Pick<Account, 'name'> | null;
};

/** Dữ liệu thô cho GET /me/export (RB-66); mapper toAccountExport đổi sang AccountExport. Chỉ của chính tài khoản. */
export interface AccountExportRecord {
  account: Account;
  memberships: {
    orgName: string;
    role: OrgRole;
    studentId: string | null;
    respondedAt: Date | null;
  }[];
  classes: { className: string; subjectCode: string | null; joinedAt: Date }[];
  attempts: {
    assignmentTitle: string;
    className: string | null;
    submittedAt: Date | null;
    /** null khi bài chưa công bố kết quả (RB-16). */
    score: number | null;
    correct: number | null;
    total: number;
  }[];
  liveParticipations: {
    quizTitle: string;
    displayName: string;
    endedAt: Date | null;
    score: number;
  }[];
  paperExams: {
    title: string;
    className: string;
    score10: number | null;
    publishedAt: Date;
  }[];
  quizzes: {
    id: string;
    title: string;
    status: QuizStatus;
    visibility: QuizVisibility;
    updatedAt: Date;
  }[];
}

/** Trường ảnh đại diện cần ghi (RB-150); trường undefined giữ nguyên. */
export interface AvatarChange {
  avatarChoice?: AvatarChoice;
  avatarPreset?: string | null;
  avatarImagePath?: string | null;
  providerAvatarPath?: string | null;
}

/** Kết quả ẩn danh: còn lý do chặn thì chưa ghi gì; xong thì `avatarPaths` là các ảnh service phải xoá khỏi kho. */
export interface AnonymizeResult {
  blockers: AccountDeletionBlocker[];
  avatarPaths: string[];
}

/** Token để Nest tiêm cài đặt (AccountsPrismaRepository) vào service. */
export const ACCOUNTS_REPOSITORY = Symbol('ACCOUNTS_REPOSITORY');

/**
 * Truy cập dữ liệu tài khoản của người đang đăng nhập. Service chỉ biết interface này; test thay bằng đối tượng giả.
 * Repository không quyết định nghiệp vụ (đã tham gia tổ chức chưa, lời mời hết hạn chưa) — việc đó ở service và policy.
 */
export interface AccountsRepository {
  /** Hồ sơ kèm membership JOINED và tên tổ chức; null khi không có tài khoản. */
  findProfile(accountId: string): Promise<AccountProfile | null>;

  /** Ghi tên hiển thị (đã trim), trả hồ sơ mới như findProfile. */
  updateName(accountId: string, name: string): Promise<AccountProfile>;

  /** Ghi lựa chọn cá nhân (giao diện RB-97, ngôn ngữ RB-96); trường undefined giữ nguyên. Trả hồ sơ mới như findProfile. */
  updatePreferences(
    accountId: string,
    prefs: { theme?: ThemePreference; locale?: Locale },
  ): Promise<AccountProfile>;

  /** Ghi tổ chức đang làm việc (accounts.active_org_id), trả hồ sơ mới như findProfile. */
  setActiveOrg(
    accountId: string,
    orgId: string | null,
  ): Promise<AccountProfile>;

  /** Lời mời PENDING hoặc INACTIVE gửi tới tài khoản (theo accountId hoặc email), mới nhất trước. */
  listInvitations(
    accountId: string,
    email: string,
  ): Promise<InvitationRecord[]>;

  /** Ghi terms_version, terms_accepted_at (RB-62, DR-17), trả hồ sơ mới như findProfile. */
  acceptTerms(
    accountId: string,
    termsVersion: string,
    at: Date,
  ): Promise<AccountProfile>;

  /**
   * Lý do chặn xoá (RB-65), rỗng khi xoá được: ORG_ADMIN_WITH_MEMBERS (là ADMIN JOINED của tổ chức còn dòng
   * org_members khác ở JOINED, INACTIVE hay PENDING; không tính lời mời DECLINED và dòng của tài khoản đã xoá), LIVE_RUNNING (chủ phiên LOBBY hoặc RUNNING), ASSIGNMENT_OPEN (chủ bài giao OPEN),
   * PAPER_EXAM_OPEN (chủ bài kiểm tra giấy chưa PUBLISHED mà đã có phiếu).
   */
  findDeletionBlockers(accountId: string): Promise<AccountDeletionBlocker[]>;

  /**
   * Ẩn danh tài khoản trong một giao dịch (RB-64). Đầu giao dịch kiểm lại lý do chặn như findDeletionBlockers (RB-65):
   * live hay bài giao có thể được mở trong lúc service gọi Supabase xoá Auth (SCRUM-368). Còn lý do thì không ghi gì
   * và trả danh sách đó ở `blockers`; rỗng nghĩa là đã ẩn danh xong, `avatarPaths` là đường dẫn ảnh đại diện vừa gỡ.
   * Ẩn danh: name = DELETED_ACCOUNT_NAME, email = `deleted-<id>@deleted.invalid`
   * (giải phóng email để đăng ký lại), active_org_id = null, deleted_at = at; quiz của tài khoản chuyển PRIVATE;
   * xoá thông báo của tài khoản. Không xoá lượt làm, điểm, phiếu, câu trả lời live hay dòng org_members (giữ MSSV);
   * dòng ADMIN JOINED chuyển DECLINED để tổ chức không còn đếm tài khoản đã xoá là quản trị viên.
   */
  anonymize(accountId: string, at: Date): Promise<AnonymizeResult>;

  /**
   * Ghi ảnh đại diện trong giao dịch khoá dòng tài khoản, trả hồ sơ mới như findProfile và đường dẫn các ảnh vừa bị
   * thay để service xoá khỏi kho. Hai lần đổi ảnh cùng lúc vì vậy không bỏ sót ảnh cũ. Tài khoản không có hay đã xoá
   * thì null, không ghi.
   */
  saveAvatar(
    accountId: string,
    change: AvatarChange,
  ): Promise<{ profile: AccountProfile; replacedPaths: string[] } | null>;

  /**
   * Giành quyền chép ảnh Google cho một request (nhiều tab gọi GET /me cùng lúc chỉ một lần được true): chưa có ảnh nhà
   * cung cấp và lần thử trước (nếu có) trước `retryBefore`. Ghi provider_avatar_checked_at = at.
   */
  claimProviderAvatar(
    accountId: string,
    at: Date,
    retryBefore: Date,
  ): Promise<boolean>;

  /** Dữ liệu của chính tài khoản cho tệp tải về (RB-66). */
  findExportData(accountId: string): Promise<AccountExportRecord>;
}
