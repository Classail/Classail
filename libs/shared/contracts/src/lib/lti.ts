// Tích hợp LMS qua LTI 1.3 (F95, SCRUM-351, ADR-0013). Mỗi LMS (Moodle, Canvas, Blackboard…) là một nền tảng do quản
// trị Classail khai báo trong apps/admin; công tắc chung bật tắt cả tính năng, không cần sửa code hay deploy lại.
// Route LMS gọi bằng trình duyệt (/lti/login, /lti/launch) trả chuyển hướng hoặc trang HTML, không có kiểu ở đây.
import type { Id, IsoDate } from './http';

/**
 * Loại LMS. Mọi loại đi cùng một luồng LTI 1.3 chuẩn; loại chỉ đổi nhãn, biểu tượng và gợi ý điền form ở trang quản trị.
 * Thêm LMS mới thì thêm vào đây (và enum LtiVendor trong schema), không cần viết code xử lý riêng.
 */
export const LTI_VENDORS = [
  'MOODLE',
  'CANVAS',
  'BLACKBOARD',
  'BRIGHTSPACE',
  'SCHOOLOGY',
  'SAKAI',
  'OTHER',
] as const;
export type LtiVendor = (typeof LTI_VENDORS)[number];

/** Tên hiển thị của từng loại LMS. */
export const LTI_VENDOR_LABELS: Record<LtiVendor, string> = {
  MOODLE: 'Moodle',
  CANVAS: 'Canvas',
  BLACKBOARD: 'Blackboard Learn',
  BRIGHTSPACE: 'D2L Brightspace',
  SCHOOLOGY: 'Schoology',
  SAKAI: 'Sakai',
  OTHER: 'LMS khác (LTI 1.3)',
};

export const LTI_LIMITS = {
  nameMaxLength: 120,
  urlMaxLength: 500,
  /** Platform ID, Client ID, Deployment ID. */
  idMaxLength: 255,
  /** Số Deployment ID của một nền tảng (Canvas, Blackboard tạo một deployment mỗi nơi cài). */
  deploymentsMax: 20,
  emailDomainsMax: 20,
} as const;

/** Địa chỉ của Classail để quản trị LMS dán vào form đăng ký công cụ; null khi máy chủ chưa đặt LTI_TOOL_URL. */
export interface LtiToolInfo {
  /** Initiate login URL (OIDC login). */
  loginUrl: string | null;
  /** Redirection URI, cũng là Tool URL và Deep Linking URL. */
  launchUrl: string | null;
  /** Public keyset URL của Classail. */
  jwksUrl: string | null;
  /** false: máy chủ chưa đặt LTI_PRIVATE_KEY, LTI_KEY_ID, LTI_TOOL_URL; LMS chưa dùng được dù công tắc bật. */
  keyConfigured: boolean;
}

/** Một LMS đã khai báo (các giá trị ở trang cấu hình công cụ của LMS). */
export interface LtiPlatformView {
  id: Id;
  name: string;
  vendor: LtiVendor;
  /** Platform ID (issuer), ví dụ https://moodle.hcmus.edu.vn. */
  issuer: string;
  clientId: string;
  deploymentIds: string[];
  /** Authentication request URL. */
  authUrl: string;
  /** Access token URL (gửi điểm). */
  tokenUrl: string;
  /** Public keyset URL của LMS. */
  jwksUrl: string;
  /** Tên miền email được ghép hoặc tạo tài khoản, gồm cả tên miền con. */
  emailDomains: string[];
  /** Tổ chức nhận người học do LMS tạo tài khoản (vai trò Người học); null: không thêm vào tổ chức nào. */
  orgId: Id | null;
  orgName: string | null;
  enabled: boolean;
  /** Số người dùng LMS đã ghép với tài khoản Classail. */
  linkedUsers: number;
  /** Số hoạt động LMS đã gắn với bài giao Classail. */
  resourceLinks: number;
  lastLaunchAt: IsoDate | null;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

/** GET /platform-admin/lti — công tắc chung, địa chỉ của Classail và các nền tảng. */
export interface LtiAdminState {
  /** Công tắc chung; mặc định tắt. */
  enabled: boolean;
  updatedAt: IsoDate | null;
  tool: LtiToolInfo;
  platforms: LtiPlatformView[];
}

/** PATCH /platform-admin/lti. */
export interface UpdateLtiSettingsRequest {
  enabled: boolean;
}

/** POST /platform-admin/lti/platforms, PATCH /platform-admin/lti/platforms/{platformId}. */
export interface SaveLtiPlatformRequest {
  name: string;
  vendor: LtiVendor;
  issuer: string;
  clientId: string;
  /** Ít nhất một. */
  deploymentIds: string[];
  authUrl: string;
  tokenUrl: string;
  jwksUrl: string;
  /** Ít nhất một, ví dụ hcmus.edu.vn (nhận cả fit.hcmus.edu.vn). */
  emailDomains: string[];
  orgId?: Id | null;
  /** Mặc định true khi tạo. */
  enabled?: boolean;
}

// ---------- Web (trang /lti/launch, /lti/deep-link) ----------

/** POST /lti/tickets/redeem — công khai, vé một lần 60 giây ở phần # của URL. */
export interface LtiTicketRequest {
  ticket: string;
}

/** Giao diện web cần mở: giảng viên vào màn theo dõi bài, người học vào trang làm bài. */
export type LtiLaunchMode = 'teacher' | 'learner';

/**
 * Kết quả đổi vé. Có Supabase: `tokenHash` để web gọi `verifyOtp({ token_hash, type: 'email' })` lấy phiên thật.
 * Không có Supabase mà bật AUTH_DEV_BYPASS (máy dev): `accountId` cho header X-Dev-Account-Id.
 */
export interface LtiTicketResult {
  path: string;
  mode: LtiLaunchMode;
  /** Tên nền tảng để web hiện "Đang mở từ Moodle HCMUS…". */
  platformName: string;
  tokenHash?: string;
  accountId?: Id;
}

/** GET /lti/deep-links/{id} — chỉ giảng viên đã mở hộp chọn nội dung. */
export interface LtiDeepLinkInfo {
  /** Tên khoá học trên LMS. */
  contextTitle: string | null;
  platformName: string;
}

/** POST /lti/deep-links/{id}/response. */
export interface LtiDeepLinkResponseRequest {
  /** Bài giao đang mở của chính giảng viên. */
  assignmentId: Id;
}

/** Trang chọn bài tự gửi form POST trường `JWT` tới `returnUrl` của LMS. */
export interface LtiDeepLinkResponse {
  returnUrl: string;
  jwt: string;
}
