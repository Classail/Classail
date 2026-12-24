// Tích hợp LMS qua LTI 1.3 (F95, SCRUM-351, ADR-0013; F96, SCRUM-392, ADR-0015). Mỗi LMS (Moodle, Canvas, Blackboard…)
// là một nền tảng do tài khoản Cá nhân Pro tự khai báo, hoặc do quản trị Classail khai báo trong apps/admin; công tắc
// chung bật tắt cả tính năng, không cần sửa code hay deploy lại.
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

/**
 * Mức tin của một LMS (RB-137, DR-37). SELF_DECLARED: tài khoản Pro tự khai báo, dùng được ngay nhưng không được tin về
 * danh tính (người mở phải tự đăng nhập Classail). VERIFIED: đội vận hành xác nhận LMS là của trường, kèm tên miền
 * email; người mở được tự đăng nhập, tạo tài khoản theo email trong các tên miền đó.
 */
export const LTI_PLATFORM_STATUSES = ['SELF_DECLARED', 'VERIFIED'] as const;
export type LtiPlatformStatus = (typeof LTI_PLATFORM_STATUSES)[number];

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
  /** Public keyset URL của Classail. LMS tự khai báo dùng địa chỉ riêng của người khai báo (`…/lti/jwks/{id}`). */
  jwksUrl: string | null;
  /** false: máy chủ chưa đặt LTI_PRIVATE_KEY, LTI_KEY_ID, LTI_TOOL_URL; LMS chưa dùng được dù công tắc bật. */
  keyConfigured: boolean;
}

/** Một LMS đã khai báo (các giá trị ở trang cấu hình công cụ của LMS), như đội vận hành thấy. */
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
  /** Tên miền email được ghép hoặc tạo tài khoản, gồm cả tên miền con; rỗng với LMS tự khai báo. */
  emailDomains: string[];
  status: LtiPlatformStatus;
  verifiedAt: IsoDate | null;
  /** Tài khoản tự khai báo LMS; null: đội vận hành khai báo. */
  ownerId: Id | null;
  ownerName: string | null;
  /** false: người khai báo tắt, hoặc đội vận hành tắt (khi đó người khai báo không tự bật lại được). */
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

/** Các giá trị kết nối, chép từ trang cấu hình công cụ của LMS. */
export interface LtiConnectionInput {
  name: string;
  vendor: LtiVendor;
  issuer: string;
  clientId: string;
  /** Ít nhất một. */
  deploymentIds: string[];
  authUrl: string;
  tokenUrl: string;
  jwksUrl: string;
  /** Mặc định true khi tạo; bỏ trống khi sửa thì giữ nguyên. */
  enabled?: boolean;
}

/** POST /platform-admin/lti/platforms, PATCH /platform-admin/lti/platforms/{platformId}. */
export interface SaveLtiPlatformRequest extends LtiConnectionInput {
  /** Ít nhất một khi Đã xác minh, ví dụ hcmus.edu.vn (nhận cả fit.hcmus.edu.vn); để rỗng khi Tự khai báo. */
  emailDomains: string[];
  /**
   * LMS do đội vận hành khai báo luôn là VERIFIED. LMS tự khai báo: gửi VERIFIED để xác minh, SELF_DECLARED để bỏ xác
   * minh; bỏ trống thì giữ nguyên.
   */
  status?: LtiPlatformStatus;
  /** @deprecated Từ F96 người học không được thêm vào tổ chức; vẫn nhận để công cụ cũ không lỗi, giá trị bị bỏ qua. */
  orgId?: Id | null;
}

// ---------- LMS của tôi (F96, RB-136) ----------

/** Một LMS do chính người gọi khai báo. */
export interface MyLtiPlatformView {
  id: Id;
  name: string;
  vendor: LtiVendor;
  issuer: string;
  clientId: string;
  deploymentIds: string[];
  authUrl: string;
  tokenUrl: string;
  jwksUrl: string;
  status: LtiPlatformStatus;
  verifiedAt: IsoDate | null;
  /** Công tắc của người khai báo. */
  enabled: boolean;
  /** true: đội vận hành đã tắt LMS này; người khai báo chỉ xem được. */
  locked: boolean;
  linkedUsers: number;
  resourceLinks: number;
  lastLaunchAt: IsoDate | null;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

/** GET /lti/platforms — mọi tài khoản thường xem được; khai báo cần gói Cá nhân Pro. */
export interface MyLtiState {
  /** Công tắc chung của Classail; false thì chưa LMS nào mở được. */
  enabled: boolean;
  /**
   * Địa chỉ của Classail để dán vào LMS. `jwksUrl` là của riêng tài khoản này, null khi gói không có tính năng và chưa có LMS
   * nào; không dùng chung với LMS người khác khai báo.
   */
  tool: LtiToolInfo;
  /** Số LMS gói đang dùng cho khai báo; 0 khi gói không có tính năng này. */
  maxLms: number;
  platforms: MyLtiPlatformView[];
}

/** POST /lti/platforms, PATCH /lti/platforms/{platformId}. Mọi địa chỉ phải là https và công khai. */
export type SaveMyLtiPlatformRequest = LtiConnectionInput;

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

/**
 * POST /lti/launches/preview, POST /lti/launches/open — lần mở từ LMS tự khai báo. LMS đó không được tin về danh tính nên
 * không có vé: web nhận mã ở `#l=…` (30 phút), yêu cầu người dùng đăng nhập Classail rồi gọi hai route này.
 */
export interface LtiLaunchPreviewRequest {
  launch: string;
}

/** Nội dung màn xác nhận nối tài khoản. */
export interface LtiLaunchPreview {
  platformName: string;
  vendor: LtiVendor;
  /** Tên người dùng LMS gửi, chỉ để người mở đối chiếu; null khi LMS không gửi. */
  lmsUserName: string | null;
  contextTitle: string | null;
  mode: LtiLaunchMode;
  /** true: lần đầu, phải hỏi trước khi nối tài khoản đang đăng nhập với người dùng LMS này (RB-137). */
  needsConfirm: boolean;
}

export interface LtiLaunchOpenRequest {
  launch: string;
  /** Người dùng đã đồng ý nối tài khoản; bắt buộc true khi `needsConfirm`. */
  confirm?: boolean;
}

export interface LtiLaunchOpenResult {
  path: string;
  mode: LtiLaunchMode;
  platformName: string;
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
