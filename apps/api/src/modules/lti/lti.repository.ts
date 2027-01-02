import type { LtiPlatformStatus, LtiVendor } from '@classail/contracts';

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
  /** Rỗng khi SELF_DECLARED. */
  emailDomains: string[];
  /** Tài khoản tự khai báo; null: đội vận hành khai báo. LMS SELF_DECLARED luôn có. */
  ownerId: string | null;
  status: LtiPlatformStatus;
  verifiedAt: Date | null;
  enabled: boolean;
  /** Đội vận hành tắt LMS tự khai báo; người khai báo không tự bật lại được. */
  lockedAt: Date | null;
  lastLaunchAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Dòng cho trang quản trị và "LMS của tôi": kèm tên người khai báo và số đếm. */
export interface LtiPlatformAdminRow extends LtiPlatformRow {
  ownerName: string | null;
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
  | 'status'
  | 'verifiedAt'
  | 'enabled'
  | 'lockedAt'
> & { verifiedById: string | null };

/** Khoá ký riêng cho các LMS của một người khai báo (DR-37). */
export interface LtiToolKeyRow {
  /** Nằm trong địa chỉ JWKS công khai. */
  id: string;
  kid: string;
  publicJwk: Record<string, unknown>;
  /** Đã mã hoá (LtiToolKeys). */
  sealedPrivateKey: string;
}

export interface FeatureFlagRow {
  enabled: boolean;
  updatedAt: Date;
}

export type LtiSessionKind = 'STATE' | 'TICKET' | 'DEEP_LINK' | 'LAUNCH';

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
  /** Quản trị tổ chức hoặc quản trị nền tảng: LMS không được đăng nhập thay (RB-19). */
  admin: boolean;
}

export interface LtiAssignmentRow {
  id: string;
  ownerId: string;
  title: string;
  status: 'OPEN' | 'CLOSED';
  classId: string | null;
  /** null: bài giao bằng link. */
  classroom: {
    /** Chỗ chứa của lớp: tổ chức hoặc không gian cá nhân (RB-122). */
    orgId: string;
    orgSuspended: boolean;
    archived: boolean;
    /** Chủ nhóm và các Admin: mở bài từ LMS như giảng viên, không thành người học (RB-142). */
    managerIds: string[];
  } | null;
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
  /** LMS của một người khai báo, mới tạo trước. */
  listOwnedPlatforms(ownerId: string): Promise<LtiPlatformAdminRow[]>;
  createPlatform(
    data: LtiPlatformData & { createdById: string },
  ): Promise<LtiPlatformAdminRow>;
  /** Như createPlatform cho LMS tự khai báo; null khi người này đã có đủ `max` LMS (hai lần thêm cùng lúc vẫn đúng). */
  createOwnedPlatform(
    data: LtiPlatformData & { ownerId: string; createdById: string },
    max: number,
  ): Promise<LtiPlatformAdminRow | null>;
  /**
   * Chỉ sửa các trường có trong `data`. `forget` xoá trong cùng giao dịch: 'users' là các ghép người dùng và phiên tạm; 'all' thêm cả
   * liên kết hoạt động (LMS đổi thành LMS khác nên `sub`, `resource_link.id` cũ không còn nghĩa).
   */
  updatePlatform(
    id: string,
    data: Partial<LtiPlatformData>,
    forget?: 'users' | 'all',
  ): Promise<LtiPlatformAdminRow>;
  /** Xoá kèm ghép người dùng, liên kết hoạt động (CASCADE). */
  deletePlatform(id: string): Promise<void>;
  touchPlatform(id: string, at: Date): Promise<void>;

  // ---------- Khoá ký của người khai báo ----------
  findToolKey(ownerId: string): Promise<LtiToolKeyRow | null>;
  /** Khoá công khai theo id trong địa chỉ JWKS. */
  findPublicJwk(id: string): Promise<Record<string, unknown> | null>;
  /** Bỏ qua nếu tài khoản đã có khoá. */
  createToolKey(ownerId: string, key: LtiToolKeyRow): Promise<void>;
  /** Thay khoá khi khoá đang lưu vẫn là `oldKid`. */
  replaceToolKey(
    ownerId: string,
    oldKid: string,
    key: LtiToolKeyRow,
  ): Promise<void>;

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
  /** `sub` đã ghép với tài khoản này trên nền tảng; null khi chưa ghép. */
  findLinkedSub(platformId: string, accountId: string): Promise<string | null>;
  /** Ghép lần đầu, không đổi ghép đang có; false khi `sub` đã ghép với tài khoản khác. */
  linkUserOnce(
    platformId: string,
    sub: string,
    accountId: string,
  ): Promise<boolean>;

  // ---------- Bài giao, cột điểm ----------
  findAssignment(id: string): Promise<LtiAssignmentRow | null>;
  /** Đang là người học của lớp (chưa bị loại). */
  isClassMember(classId: string, accountId: string): Promise<boolean>;
  /** Vào lớp, kể cả người từng bị loại (như vào bằng mã). */
  addClassMember(classId: string, accountId: string, at: Date): Promise<void>;
  /** Bài đang gắn với hoạt động LMS này; null khi hoạt động chưa từng được mở. */
  findLinkedAssignmentId(
    platformId: string,
    resourceLinkId: string,
  ): Promise<string | null>;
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
