// Nhóm tài khoản và thông báo (SCRUM-90). Đăng ký, đăng nhập, xác minh, đặt lại mật khẩu do Supabase Auth xử lý.
import type { Id, IsoDate } from './http';
import type { MyPlan } from './platform-system';
import type {
  MemberStatus,
  Mode,
  OrgRole,
  QuizStatus,
  QuizVisibility,
} from './statuses';

export interface MembershipView {
  orgId: Id;
  orgName: string;
  role: OrgRole;
}

/** GET /me */
export interface MeResponse {
  id: Id;
  email: string;
  name: string;
  /** Lấy từ Supabase Auth (email_confirmed_at). */
  emailVerified: boolean;
  activeOrgId: Id | null;
  /** Chỉ các tổ chức đã tham gia (JOINED). */
  memberships: MembershipView[];
  /** Giao diện được dùng, tính theo RB-43, RB-46. */
  modes: Mode[];
  /** Có vai trò Giảng viên ở một tổ chức: mở Lớp và Giao bài (RB-46). */
  canTeachClasses: boolean;
  /** Phiên bản điều khoản đã đồng ý; null khi chưa đồng ý lần nào (RB-62). */
  termsAcceptedVersion: string | null;
  /** true khi termsAcceptedVersion khác LEGAL_TERMS_VERSION: web chặn trang làm việc và hỏi đồng ý (RB-62). */
  mustAcceptTerms: boolean;
  /** Giao diện đã chọn cho khu làm việc và trang công khai (RB-97); mặc định SYSTEM. */
  theme: ThemePreference;
  /** Ngôn ngữ giao diện web (RB-96); mặc định VI. */
  locale: Locale;
  /** Quản trị nền tảng (RB-98): hiện mục Quản trị nền tảng; đội vận hành đặt trong database. */
  isPlatformAdmin: boolean;
  /** Gói cá nhân (RB-125); null với tài khoản quản trị tổ chức (RB-43). */
  plan: MyPlan | null;
  /** Ảnh đại diện để hiện (RB-150); null thì hiện chữ cái đầu của tên. Vắng khi API còn bản trước SCRUM-442. */
  avatar?: AvatarView | null;
  /** Loại ảnh đang chọn, để hộp đổi ảnh đánh dấu đúng mục. */
  avatarChoice?: AvatarChoice;
  /** Ảnh Google hay Microsoft đã chép về, có cả khi đang dùng ảnh khác; null thì ẩn nút dùng ảnh này. */
  providerAvatar?: AvatarImage | null;
}

// ---------- Ảnh đại diện (BR-50, RB-150, RB-151, DR-41) ----------

/**
 * PROVIDER: ảnh Google hay Microsoft, chưa có thì chữ cái đầu (mặc định của tài khoản mới). PRESET: ảnh có sẵn của
 * Classail. UPLOAD: ảnh tự tải lên. NONE: đã gỡ ảnh, luôn hiện chữ cái đầu.
 */
export const AVATAR_CHOICES = ['PROVIDER', 'PRESET', 'UPLOAD', 'NONE'] as const;
export type AvatarChoice = (typeof AVATAR_CHOICES)[number];

/** Mã ảnh có sẵn. Mã lưu trong database: đổi hình thì giữ mã, không đổi tên hay dùng lại mã đã bỏ. */
export const AVATAR_PRESETS = [
  'avatar-01',
  'avatar-02',
  'avatar-03',
  'avatar-04',
  'avatar-05',
  'avatar-06',
  'avatar-07',
  'avatar-08',
  'avatar-09',
  'avatar-10',
  'avatar-11',
  'avatar-12',
] as const;
export type AvatarPreset = (typeof AVATAR_PRESETS)[number];

/** Ảnh WebP vuông 512 px; `url` là URL ký, hết hạn thì tải lại dữ liệu để có URL mới. */
export interface AvatarImage {
  url: string;
  expiresAt: IsoDate;
}

/** Ảnh đại diện của một người ở mọi danh sách. Không có ảnh thì trường chứa nó là null. */
export type AvatarView =
  ({ kind: 'IMAGE' } & AvatarImage) | { kind: 'PRESET'; preset: AvatarPreset };

/** Dung lượng tối đa của tệp gửi lên `PUT /me/avatar/image`. */
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

/** Loại tệp nhận cho ảnh đại diện; máy chủ đọc lại nội dung nên đổi đuôi tệp không qua được. */
export const AVATAR_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;
export type AvatarMimeType = (typeof AVATAR_MIME_TYPES)[number];

/**
 * `PUT /me/avatar/image?source=`: UPLOAD (mặc định) là ảnh người dùng chọn, dùng ngay. MICROSOFT là ảnh web lấy từ
 * Microsoft Graph sau khi đăng nhập: chỉ cập nhật ảnh nhà cung cấp, không đổi ảnh người dùng đã chọn. API không nhận
 * token của Microsoft.
 */
export const AVATAR_IMAGE_SOURCES = ['UPLOAD', 'MICROSOFT'] as const;
export type AvatarImageSource = (typeof AVATAR_IMAGE_SOURCES)[number];

/** PUT /me/avatar: chọn ảnh có sẵn, hoặc về ảnh Google/Microsoft. Gỡ ảnh dùng DELETE /me/avatar. */
export interface UpdateAvatarRequest {
  choice: 'PRESET' | 'PROVIDER';
  /** Bắt buộc khi choice = PRESET; mã ngoài AVATAR_PRESETS thì 400 VALIDATION_FAILED. */
  preset?: AvatarPreset;
}

/** Ngôn ngữ giao diện web (RB-96, DR-27). Nội dung người dùng nhập và email của Supabase không dịch. */
export const LOCALES = ['VI', 'EN'] as const;
export type Locale = (typeof LOCALES)[number];

/** Giao diện Sáng, Tối, Theo máy (RB-97, DR-27). Màn live và màn chiếu luôn là Sân khấu, không theo lựa chọn này. */
export const THEME_PREFERENCES = ['LIGHT', 'DARK', 'SYSTEM'] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];

/** PATCH /me/preferences — chỉ gửi trường cần đổi; trả MeResponse mới. */
export interface UpdatePreferencesRequest {
  theme?: ThemePreference;
  locale?: Locale;
}

/** Giới hạn của tài khoản; dùng chung cho đổi tên (C-07) và kích hoạt (I-02). */
export const ACCOUNT_LIMITS = {
  /** Tên hiển thị 1 đến 60 ký tự, đủ cho họ tên đầy đủ tiếng Việt. */
  nameMaxLength: 60,
} as const;

/** PATCH /me */
export interface UpdateMeRequest {
  /** 1 đến ACCOUNT_LIMITS.nameMaxLength ký tự. */
  name: string;
}

/** PUT /me/active-organization — null: về tài khoản cá nhân, không làm việc trong tổ chức nào. */
export interface SetActiveOrganizationRequest {
  organizationId: Id | null;
}

/** GET /me/invitations, GET /invitations/{memberId} */
export interface InvitationView {
  memberId: Id;
  orgId: Id;
  orgName: string;
  role: OrgRole;
  status: MemberStatus;
  invitedBy: string;
  invitedAt: IsoDate;
  expiresAt: IsoDate;
  expired: boolean;
}

export type NotificationKind = 'INVITE' | 'SYSTEM';

/** GET /me/notifications */
export interface NotificationView {
  id: Id;
  kind: NotificationKind;
  title: string;
  text: string;
  /** Có ở thông báo lời mời; mở I-01. */
  memberId: Id | null;
  read: boolean;
  createdAt: IsoDate;
}

export interface NotificationQuery {
  unread?: boolean;
  page?: number;
  pageSize?: number;
}

/** PATCH /me/notifications/{id} */
export interface UpdateNotificationRequest {
  read: boolean;
}

// ---------- Quyền dữ liệu cá nhân (BR-14, RB-62 đến RB-66, F36) ----------

/** Phiên bản điều khoản sử dụng và chính sách quyền riêng tư hiện hành. Đổi nội dung trang pháp lý thì tăng số này. */
export const LEGAL_TERMS_VERSION = '1.2';
/** Ngày hiệu lực hiện trên trang pháp lý (YYYY-MM-DD). */
export const LEGAL_TERMS_EFFECTIVE_DATE = '2026-12-28';

/** Tên hiện thay cho tài khoản đã xoá ở báo cáo, bảng điểm, danh sách lớp (RB-64). */
export const DELETED_ACCOUNT_NAME = 'Tài khoản đã xoá';

/** POST /me/terms-acceptance */
export interface AcceptTermsRequest {
  /** Phải bằng LEGAL_TERMS_VERSION; khác thì 409 TERMS_VERSION_OUTDATED (web tải lại trang pháp lý). */
  termsVersion: string;
}

/** Lý do chặn xoá tài khoản (RB-65). */
export type AccountDeletionBlocker =
  | 'ORG_ADMIN_WITH_MEMBERS'
  | 'LIVE_RUNNING'
  | 'ASSIGNMENT_OPEN'
  | 'PAPER_EXAM_OPEN';

/** GET /me/deletion-check — web hiện lý do trước khi cho nhập email xác nhận. */
export interface AccountDeletionCheck {
  canDelete: boolean;
  blockers: AccountDeletionBlocker[];
}

/** DELETE /me */
export interface DeleteAccountRequest {
  /** Nhập lại đúng email của tài khoản, so không phân biệt chữ hoa (RB-63). */
  confirmEmail: string;
}

/** GET /me/export — tệp "Dữ liệu của tôi" (RB-66). Chỉ dữ liệu của chính người tải. */
export interface AccountExport {
  exportedAt: IsoDate;
  termsAcceptedVersion: string | null;
  termsAcceptedAt: IsoDate | null;
  profile: {
    id: Id;
    email: string;
    name: string;
    createdAt: IsoDate;
    avatar: {
      choice: AvatarChoice;
      preset: string | null;
      /** Ảnh tự tải lên, dạng `data:image/webp;base64,…`; null khi không có hoặc kho ảnh không đọc được. */
      image: string | null;
      /** Bản chép ảnh Google hay Microsoft, cùng dạng. */
      providerImage: string | null;
    };
  };
  /** Tổ chức đã tham gia, kèm MSSV nếu giảng viên đã nhập vào danh sách lớp. */
  memberships: {
    orgName: string;
    role: OrgRole;
    studentId: string | null;
    joinedAt: IsoDate | null;
  }[];
  classes: {
    className: string;
    subjectCode: string | null;
    joinedAt: IsoDate;
  }[];
  /** Lượt làm bài về nhà; điểm chỉ có khi đã công bố. */
  attempts: {
    assignmentTitle: string;
    className: string | null;
    submittedAt: IsoDate | null;
    score: number | null;
    correct: number | null;
    total: number;
  }[];
  /** Lượt chơi live bằng tài khoản hoặc đã được gắn theo MSSV (RB-58). */
  liveParticipations: {
    quizTitle: string;
    displayName: string;
    endedAt: IsoDate | null;
    score: number;
  }[];
  /** Kiểm tra giấy đã công bố. */
  paperExams: {
    title: string;
    className: string;
    score10: number | null;
    publishedAt: IsoDate;
  }[];
  /** Quiz mình sở hữu, không kèm nội dung câu. */
  quizzes: {
    id: Id;
    title: string;
    status: QuizStatus;
    visibility: QuizVisibility;
    updatedAt: IsoDate;
  }[];
}
