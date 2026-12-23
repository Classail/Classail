import type { LtiVendor } from '@classail/contracts';

/** Một LMS đã khai báo, như dòng lti_platforms. */
export interface LtiPlatformRow {
  id: string;
  name: string;
  vendor: LtiVendor;
  issuer: string;
  clientId: string;
  deploymentIds: string[];
  authUrl: string;
  tokenUrl: string;
  jwksUrl: string;
  emailDomains: string[];
  orgId: string | null;
  enabled: boolean;
  lastLaunchAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Dòng cho trang quản trị: kèm tên tổ chức và số đếm. */
export interface LtiPlatformAdminRow extends LtiPlatformRow {
  orgName: string | null;
  linkedUsers: number;
  resourceLinks: number;
}

export type LtiPlatformData = Pick<
  LtiPlatformRow,
  | 'name'
  | 'vendor'
  | 'issuer'
  | 'clientId'
  | 'deploymentIds'
  | 'authUrl'
  | 'tokenUrl'
  | 'jwksUrl'
  | 'emailDomains'
  | 'orgId'
  | 'enabled'
>;

export interface FeatureFlagRow {
  enabled: boolean;
  updatedAt: Date;
}

export type LtiSessionKind = 'STATE' | 'TICKET' | 'DEEP_LINK';

export interface LtiSessionRow {
  platformId: string;
  data: unknown;
  expiresAt: Date;
}

export interface LtiAccountRow {
  id: string;
  email: string;
  name: string;
  deletedAt: Date | null;
}

export interface LtiAssignmentRow {
  id: string;
  ownerId: string;
  title: string;
  status: 'OPEN' | 'CLOSED';
  classId: string | null;
  /** Tổ chức của lớp; null khi bài giao bằng link hoặc lớp nằm trong không gian cá nhân (RB-122). */
  classOrgId: string | null;
}

/** Một hoạt động LMS có cột điểm của bài, cùng người học đã mở hoạt động đó. */
export interface LtiScoreTarget {
  linkId: string;
  lineitemUrl: string;
  platform: LtiPlatformRow;
  members: { accountId: string; sub: string }[];
}

export interface LtiGradedAttempts {
  questions: unknown;
  attempts: {
    accountId: string;
    answers: {
      questionIndex: number;
      response: unknown;
      choice: number | null;
    }[];
  }[];
}

export const LTI_REPOSITORY = Symbol('LTI_REPOSITORY');

/** Đọc ghi dữ liệu của tích hợp LTI (F95). Mô-đun lti không gọi service của mô-đun khác (ADR-0002). */
export interface LtiRepository {
  // ---------- Công tắc ----------
  /** null: chưa có dòng (tắt). */
  getFlag(key: string): Promise<FeatureFlagRow | null>;
  setFlag(
    key: string,
    enabled: boolean,
    updatedById: string,
  ): Promise<FeatureFlagRow>;

  // ---------- Nền tảng ----------
  /** Mới tạo trước. */
  listPlatforms(): Promise<LtiPlatformAdminRow[]>;
  findPlatform(id: string): Promise<LtiPlatformAdminRow | null>;
  /** Mọi nền tảng (kể cả đang tắt) có issuer này. */
  findPlatformsByIssuer(issuer: string): Promise<LtiPlatformRow[]>;
  findPlatformByIssuerClient(
    issuer: string,
    clientId: string,
  ): Promise<LtiPlatformRow | null>;
  createPlatform(
    data: LtiPlatformData & { createdById: string },
  ): Promise<LtiPlatformAdminRow>;
  updatePlatform(
    id: string,
    data: LtiPlatformData,
  ): Promise<LtiPlatformAdminRow>;
  /** Xoá kèm ghép người dùng, liên kết hoạt động (CASCADE). */
  deletePlatform(id: string): Promise<void>;
  touchPlatform(id: string, at: Date): Promise<void>;
  orgExists(orgId: string): Promise<boolean>;

  // ---------- Dữ liệu tạm (state, vé, phiên chọn nội dung) ----------
  createSession(input: {
    id: string;
    kind: LtiSessionKind;
    platformId: string;
    data: unknown;
    expiresAt: Date;
  }): Promise<void>;
  /** Đọc rồi xoá (dùng một lần); không có hoặc khác loại thì null. Hạn do service kiểm. */
  takeSession(kind: LtiSessionKind, id: string): Promise<LtiSessionRow | null>;
  /** Đọc không xoá. */
  peekSession(kind: LtiSessionKind, id: string): Promise<LtiSessionRow | null>;
  deleteExpiredSessions(now: Date): Promise<void>;

  // ---------- Tài khoản ----------
  findLinkedAccount(
    platformId: string,
    sub: string,
  ): Promise<LtiAccountRow | null>;
  findAccountByEmail(email: string): Promise<LtiAccountRow | null>;
  /** Ghi (nền tảng, sub) → tài khoản; đã có thì trỏ sang tài khoản mới. */
  linkUser(platformId: string, sub: string, accountId: string): Promise<void>;
  /** Đã có dòng thành viên (mọi trạng thái, kể cả bị loại) với email này trong tổ chức. */
  isOrgMember(orgId: string, email: string): Promise<boolean>;

  /**
   * Thêm tài khoản vào tổ chức với vai trò Người học, trạng thái JOINED, chọn làm tổ chức đang dùng nếu chưa có. Đã có
   * dòng thành viên (mọi trạng thái, kể cả bị loại) thì không đổi gì, kể cả khi hai launch cùng lúc. Trả true khi vừa
   * thêm.
   */
  admitLearnerToOrg(input: {
    orgId: string;
    accountId: string;
    email: string;
    name: string;
    now: Date;
  }): Promise<boolean>;

  // ---------- Bài giao, cột điểm ----------
  findAssignment(id: string): Promise<LtiAssignmentRow | null>;
  /** Thêm vào danh sách được giao (bỏ qua nếu đã có). */
  addRecipient(
    assignmentId: string,
    accountId: string,
    name: string,
  ): Promise<void>;
  /** Ghi hoạt động LMS ↔ bài giao; lineitem mới nhất ghi đè (LMS có thể đổi URL cột điểm). */
  upsertResourceLink(input: {
    platformId: string;
    resourceLinkId: string;
    assignmentId: string;
    contextId: string | null;
    contextTitle: string | null;
    lineitemUrl: string | null;
  }): Promise<{ id: string }>;
  addLinkMember(linkId: string, accountId: string, sub: string): Promise<void>;
  /** Các hoạt động có cột điểm của bài, kèm nền tảng và người học. */
  findScoreTargets(assignmentId: string): Promise<LtiScoreTarget[]>;
  /** Câu hỏi đã chụp và lượt đã chốt (SUBMITTED, AUTO_CLOSED) của các tài khoản. */
  findGradedAttempts(
    assignmentId: string,
    accountIds: string[],
  ): Promise<LtiGradedAttempts | null>;
  recordScore(
    linkId: string,
    accountId: string,
    status: number | null,
    at: Date,
  ): Promise<void>;
}
