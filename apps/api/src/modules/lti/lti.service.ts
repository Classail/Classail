import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OnEvent } from '@nestjs/event-emitter';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import {
  jwtVerify,
  SignJWT,
  type JWTPayload,
  type JWTVerifyGetKey,
} from 'jose';
import {
  gradeAnswer,
  isGradedType,
  questionTypeOf,
  type AnswerValue,
  type AnyQuestionSnapshot,
  type LtiDeepLinkInfo,
  type LtiDeepLinkResponse,
  type LtiLaunchMode,
  type LtiLaunchOpenRequest,
  type LtiLaunchOpenResult,
  type LtiLaunchPreview,
  type LtiTicketResult,
} from '@classail/contracts';
import type { Env } from '../../config/env.validation';
import {
  orgSuspended,
  requireRegularAccount,
} from '../../common/access/org-access';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import {
  EVENTS,
  type ActivityRegradedEvent,
  type AssignmentClosedEvent,
} from '../../common/events';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { SupabaseAdminService } from '../../infrastructure/supabase/supabase-admin.service';
import { PlansService } from '../platform-system/plans.service';
import { LtiToolKeys, type LtiToolConfig } from './lti-tool';
import {
  LTI_REPOSITORY,
  type LtiAccountRow,
  type LtiAssignmentRow,
  type LtiPlatformRow,
  type LtiRepository,
} from './lti.repository';

export const LTI_CLAIM = 'https://purl.imsglobal.org/spec/lti/claim/';
export const LTI_AGS_CLAIM =
  'https://purl.imsglobal.org/spec/lti-ags/claim/endpoint';
export const LTI_AGS_SCOPE_SCORE =
  'https://purl.imsglobal.org/spec/lti-ags/scope/score';
export const LTI_DL_CLAIM = 'https://purl.imsglobal.org/spec/lti-dl/claim/';
const ROLE_INSTRUCTOR =
  'http://purl.imsglobal.org/vocab/lis/v2/membership#Instructor';

/** Khoá công tắc chung trong feature_flags. */
export const LTI_FEATURE_KEY = 'lti';
/** user_metadata.created_via của tài khoản Supabase do LMS tạo. */
export const LTI_CREATED_VIA = 'lti';

/**
 * Hàm trả khoá công khai của một LMS theo Public keyset URL (JWKS từ xa; test dùng JWKS cục bộ). `publicOnly`: chỉ gọi
 * địa chỉ https công khai (fetchPublicHttps).
 */
export const LTI_PLATFORM_KEYS = Symbol('LTI_PLATFORM_KEYS');
export type PlatformKeysFn = (
  jwksUrl: string,
  publicOnly: boolean,
) => JWTVerifyGetKey;
/** Gọi LMS (token, Score), `publicOnly` như trên; test thay bằng hàm giả. */
export const LTI_FETCH = Symbol('LTI_FETCH');
export type LtiFetchFn = (
  url: string,
  init: RequestInit,
  publicOnly: boolean,
) => Promise<Response>;

/** Hạn state và nonce từ bước login tới launch. */
const STATE_TTL_MS = 10 * 60_000;
/** Hạn vé một lần chuyển phiên sang web. */
const TICKET_TTL_MS = 60_000;
/** id_token của Moodle sống 60 giây (exp = iat + 60); cho lệch đồng hồ 60 giây. */
const CLOCK_TOLERANCE_S = 60;
const MAX_TOKEN_AGE_S = 120;
/** Hạn để giảng viên chọn bài trong hộp chọn nội dung của LMS. */
const DEEP_LINK_TTL_MS = 30 * 60_000;
/** Hạn để người mở từ LMS tự khai báo đăng nhập hoặc đăng ký rồi xác nhận nối tài khoản. */
const LAUNCH_TTL_MS = 30 * 60_000;
/** Hạn của JWT LtiDeepLinkingResponse gửi về LMS. */
const DEEP_LINK_RESPONSE_TTL_S = 300;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Thông tin đã kiểm từ id_token; không giữ id_token gốc. */
export interface LtiLaunch {
  platform: LtiPlatformRow;
  deploymentId: string;
  sub: string;
  email: string | null;
  name: string | null;
  roles: string[];
  isInstructor: boolean;
  messageType: 'LtiResourceLinkRequest' | 'LtiDeepLinkingRequest';
  /** null khi là yêu cầu chọn nội dung (chưa có hoạt động). */
  resourceLinkId: string | null;
  deepLinking: { returnUrl: string; data: string | null } | null;
  contextId: string | null;
  contextTitle: string | null;
  custom: Record<string, string>;
  /** Có khi LMS bật gửi điểm cho công cụ và hoạt động có cột điểm. */
  lineitem: string | null;
}

/** Phần của lần mở cần để vào bài hoặc chọn nội dung; lưu tạm (LAUNCH) khi người mở phải tự đăng nhập và xác nhận. */
type LaunchEntry = Pick<
  LtiLaunch,
  | 'deploymentId'
  | 'sub'
  | 'name'
  | 'isInstructor'
  | 'resourceLinkId'
  | 'deepLinking'
  | 'contextId'
  | 'contextTitle'
  | 'lineitem'
> & {
  assignmentId: string | null;
  /** LMS Đã xác minh: tài khoản trùng email LMS gửi, chỉ tài khoản này được nối. null với LMS Tự khai báo. */
  accountId: string | null;
};

interface StateData {
  nonce: string;
}

interface Destination {
  path: string;
  mode: LtiLaunchMode;
}

interface TicketData extends Destination {
  accountId: string;
  email: string;
}

interface DeepLinkData {
  returnUrl: string;
  data: string | null;
  accountId: string;
  deploymentId: string;
  contextTitle: string | null;
}

export interface ScorePushResult {
  accountId: string;
  grade10: number;
  status: number | 'ERROR';
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const trimSlash = (s: string) => s.replace(/\/+$/, '');
const sameUrl = (a: string, b: string) => trimSlash(a) === trimSlash(b);
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

/**
 * LMS do người dùng khai báo: chỉ gọi địa chỉ https công khai, kể cả sau khi được xác minh (RB-136). LMS đội vận hành
 * khai báo gọi như cũ (Moodle Docker ở localhost khi phát triển).
 */
const publicOnly = (p: LtiPlatformRow) => p.ownerId !== null;

const adminNotFromLms = () =>
  new AppError(
    'REGULAR_ACCOUNT_ONLY',
    'Tài khoản quản trị không mở được bài từ LMS. Dùng một tài khoản Classail thường.',
  );

const isOn = (p: LtiPlatformRow) => p.enabled && !p.lockedAt;

/** Email thuộc một trong các tên miền (kể cả tên miền con): x@fit.hcmus.edu.vn thuộc hcmus.edu.vn, x@evilhcmus.edu.vn thì không. */
export function emailInDomains(email: string, domains: string[]): boolean {
  const at = email.lastIndexOf('@');
  if (at < 1) return false;
  const host = email.slice(at + 1).toLowerCase();
  return domains.some((d) => host === d || host.endsWith(`.${d}`));
}

/**
 * Danh sách tên miền là giới hạn những tài khoản LMS Đã xác minh được mở, nên kiểm theo email hiện tại của tài khoản
 * Classail ở mỗi lần mở, kể cả tài khoản đã ghép từ trước.
 */
function assertAccountInDomains(platform: LtiPlatformRow, email: string): void {
  if (!emailInDomains(email, platform.emailDomains))
    throw new AppError(
      'NOT_FOUND',
      `Tài khoản Classail của bạn dùng email ngoài các tên miền mở được từ ${platform.name} (${platform.emailDomains.join(', ')}). Đăng nhập Classail trực tiếp, hoặc liên hệ quản trị Classail.`,
    );
}

/**
 * Luồng LTI 1.3 với mọi LMS đã khai báo (F95, ADR-0013; thiết kế: docs/research/lti-moodle.md mục 2 đến 4).
 *
 * Quy tắc:
 * - Công tắc chung `feature_flags.lti` tắt (mặc định) thì login, launch, đổi vé, chọn nội dung trả 503 LTI_DISABLED và
 *   không gửi điểm; nền tảng bị tắt thì chỉ nền tảng đó bị chặn. Đọc database mỗi request nên bật tắt có hiệu lực ngay.
 * - Thiếu khoá của Classail (LTI_PRIVATE_KEY, LTI_KEY_ID, LTI_TOOL_URL) thì 503 AUTH_NOT_CONFIGURED. JWKS luôn trả (rỗng
 *   khi thiếu khoá) để LMS đăng ký trước khi bật.
 * - Nền tảng tra theo `iss` + `client_id`; `deployment_id` phải nằm trong danh sách đã khai báo. id_token kiểm theo
 *   bảng mục 2.4 của báo cáo; state dùng một lần (lưu ở lti_sessions, xoá khi đọc).
 * - LMS Đã xác minh, ghép tài khoản: (nền tảng, sub) đã ghép thì dùng luôn, miễn email hiện tại của tài khoản còn thuộc
 *   tên miền của nền tảng (đội vận hành bỏ tên miền thì từ chối, ghép vẫn giữ); chưa ghép thì theo email, chỉ email
 *   thuộc tên miền đã khai báo của nền tảng (kể cả tên miền con), khớp nguyên văn. Chưa có tài khoản mà có Supabase thì
 *   tạo người dùng đã xác minh email (user_metadata.created_via = lti) và vào thẳng. Không có email: báo LMS chưa chia sẻ email.
 * - LMS Đã xác minh, email trùng tài khoản có sẵn mà chưa ghép: không cấp phiên. Người mở tự đăng nhập đúng tài khoản đó
 *   rồi xác nhận nối một lần (previewLaunch, openLaunch); tài khoản khác thì 409 LTI_ACCOUNT_MISMATCH. Tài khoản quản trị
 *   tổ chức, quản trị nền tảng không nối và không được cấp phiên (RB-19).
 * - LMS Tự khai báo không được tin về danh tính (RB-137): không cấp phiên, không tạo tài khoản, không đọc email. Launch chỉ
 *   lưu tạm lần mở; người mở tự đăng nhập Classail rồi xác nhận nối lần đầu (previewLaunch, openLaunch). `sub` đã nối với
 *   tài khoản khác tài khoản đang đăng nhập, hoặc tài khoản đang đăng nhập đã nối với `sub` khác: 409 LTI_ACCOUNT_MISMATCH.
 * - Bài mở được (RB-138): LMS có người khai báo thì chỉ bài của người đó, tham số classail_assignment trỏ bài khác bị từ
 *   chối như bài không tồn tại. Hoạt động mở lần đầu cần chủ bài có tính năng LMS; hoạt động đã mở trước đó vẫn chạy và gửi
 *   điểm khi chủ bài hết gói.
 * - Người học mở bài theo lớp còn mở: vào lớp và danh sách được giao, tính vào hạn mức người học của chủ lớp (CLASS_FULL,
 *   RB-125); không thêm vào tổ chức nào. Nhớ `sub` để gửi điểm. Chủ bài mở với vai trò nào cũng vào màn theo dõi. Giảng
 *   viên khác không được tự nâng quyền: trang Classail tự kiểm chủ bài.
 * - Chọn nội dung (Deep Linking): chỉ vai trò Instructor có tính năng LMS, với LMS có người khai báo thì chỉ người đó; chọn
 *   bài giao đang mở của chính mình; phản hồi ký bằng khoá của Classail, cột điểm thang 10.
 * - Bài đóng: gửi Score `grade10` (số câu đúng / số câu chấm × 10, làm tròn 2 chữ số) cho người học đã mở hoạt động có
 *   cột điểm; chấm lại sau khi đóng thì gửi lại cho người được tăng điểm. Lỗi chỉ ghi log và lưu mã trả về.
 */
const EXPIRED_LAUNCH =
  'Phiên mở từ LMS đã hết hạn hoặc đã dùng. Quay lại LMS và bấm vào hoạt động lần nữa.';

@Injectable()
export class LtiService {
  private readonly logger = new Logger(LtiService.name);
  /** Token AGS theo nền tảng. */
  private readonly agsTokens = new Map<
    string,
    { value: string; exp: number }
  >();

  constructor(
    @Inject(LTI_REPOSITORY) private readonly repo: LtiRepository,
    private readonly keys: LtiToolKeys,
    private readonly env: ConfigService<Env, true>,
    private readonly clock: ClockService,
    private readonly supabase: SupabaseAdminService,
    @Inject(LTI_PLATFORM_KEYS) private readonly platformKeys: PlatformKeysFn,
    @Inject(LTI_FETCH) private readonly fetchFn: LtiFetchFn,
    private readonly plans: PlansService,
  ) {}

  private nowMs(): number {
    return this.clock.now().getTime();
  }

  /** Công tắc chung bật và máy chủ có khoá; trả cấu hình khoá. */
  private async ready(): Promise<LtiToolConfig> {
    const flag = await this.repo.getFlag(LTI_FEATURE_KEY);
    if (!flag?.enabled)
      throw new AppError(
        'LTI_DISABLED',
        'Tích hợp LMS của Classail đang tắt. Liên hệ quản trị Classail.',
      );
    const cfg = this.keys.config;
    if (!cfg)
      throw new AppError(
        'AUTH_NOT_CONFIGURED',
        'Máy chủ Classail chưa cấu hình khoá LTI.',
      );
    return cfg;
  }

  private assertPlatformEnabled(platform: LtiPlatformRow): void {
    if (!isOn(platform))
      throw new AppError(
        'LTI_DISABLED',
        `Kết nối giữa ${platform.name} và Classail đang tắt. Liên hệ quản trị Classail.`,
      );
  }

  private async platformFor(
    issuer: string | undefined,
    clientId: string | undefined,
  ): Promise<LtiPlatformRow> {
    const candidates = issuer
      ? await this.repo.findPlatformsByIssuer(trimSlash(issuer))
      : [];
    const found = clientId
      ? candidates.find((p) => p.clientId === clientId)
      : // LMS không gửi client_id: LMS đã xác minh đứng trước, để người khác khai báo cùng Platform ID không chen vào.
        (candidates.find((p) => isOn(p) && p.status === 'VERIFIED') ??
        candidates.find(isOn) ??
        candidates[0]);
    if (!found)
      throw new AppError(
        'UNAUTHENTICATED',
        candidates.length
          ? 'Client ID không khớp đăng ký của Classail.'
          : 'LMS này chưa được đăng ký với Classail.',
      );
    this.assertPlatformEnabled(found);
    return found;
  }

  private async platformById(id: string): Promise<LtiPlatformRow> {
    const platform = await this.repo.findPlatform(id);
    if (!platform)
      throw new AppError(
        'UNAUTHENTICATED',
        'LMS này không còn được đăng ký với Classail.',
      );
    this.assertPlatformEnabled(platform);
    return platform;
  }

  /** GET /lti/jwks — khoá chung, cho LMS đội vận hành khai báo; luôn trả (rỗng khi thiếu khoá). */
  jwks() {
    return this.keys.jwks();
  }

  /** GET /lti/jwks/{keyId} — khoá riêng của một người tự khai báo LMS; không có thì rỗng. */
  async ownerJwks(keyId: string): Promise<{ keys: Record<string, unknown>[] }> {
    const jwk = UUID_RE.test(keyId)
      ? await this.repo.findPublicJwk(keyId)
      : null;
    return { keys: jwk ? [jwk] : [] };
  }

  /**
   * GET|POST /lti/login — OIDC do bên thứ ba khởi tạo (LTI Core 1.3 mục 5.1.1). Kiểm `iss`, `client_id`,
   * `lti_deployment_id`, `target_link_uri`; sinh state và nonce, lưu 10 phút; trả URL tới Authentication request URL.
   */
  async buildAuthRedirect(p: Record<string, unknown>): Promise<string> {
    const cfg = await this.ready();
    const str = (k: string) =>
      typeof p[k] === 'string' ? (p[k] as string) : undefined;
    const platform = await this.platformFor(str('iss'), str('client_id'));
    const deployment = str('lti_deployment_id');
    if (deployment && !platform.deploymentIds.includes(deployment))
      throw new AppError(
        'UNAUTHENTICATED',
        'Deployment ID không khớp đăng ký của Classail.',
      );
    const loginHint = str('login_hint');
    const target = str('target_link_uri');
    if (!loginHint || !target)
      throw new AppError(
        'VALIDATION_FAILED',
        'Yêu cầu đăng nhập từ LMS thiếu login_hint hoặc target_link_uri.',
      );
    if (!sameUrl(target, cfg.launchUrl))
      throw new AppError(
        'UNAUTHENTICATED',
        'target_link_uri không phải địa chỉ của Classail.',
      );

    const now = this.clock.now();
    await this.repo.deleteExpiredSessions(now);
    const state = randomUUID();
    const nonce = randomBytes(16).toString('base64url');
    await this.repo.createSession({
      id: state,
      kind: 'STATE',
      platformId: platform.id,
      data: { nonce } satisfies StateData,
      expiresAt: new Date(now.getTime() + STATE_TTL_MS),
    });
    const messageHint = str('lti_message_hint');
    const q = new URLSearchParams({
      scope: 'openid',
      response_type: 'id_token',
      response_mode: 'form_post',
      prompt: 'none',
      client_id: platform.clientId,
      redirect_uri: cfg.launchUrl,
      login_hint: loginHint,
      state,
      nonce,
      ...(messageHint ? { lti_message_hint: messageHint } : {}),
    });
    const sep = platform.authUrl.includes('?') ? '&' : '?';
    return `${platform.authUrl}${sep}${q}`;
  }

  /**
   * Kiểm id_token theo bảng kiểm mục 2.4 của báo cáo (LTI Security Framework 5.1.3, LTI Core 5.3). state dùng một
   * lần: xoá trước khi kiểm chữ ký, nên gửi lại cùng form (phát lại) luôn bị từ chối.
   */
  async verifyLaunch(idToken: string, state: string): Promise<LtiLaunch> {
    // Thiếu state hay id_token thì không phải lần mở từ LMS: từ chối trước khi đọc công tắc và khoá.
    if (!state) throw new AppError('UNAUTHENTICATED', EXPIRED_LAUNCH);
    if (!idToken)
      throw new AppError('UNAUTHENTICATED', 'LMS không gửi id_token.');
    const cfg = await this.ready();
    const session = await this.repo.takeSession('STATE', state);
    if (!session || session.expiresAt.getTime() < this.nowMs())
      throw new AppError('UNAUTHENTICATED', EXPIRED_LAUNCH);

    // Nền tảng của state (ghi lúc login), không lấy theo iss trong token chưa kiểm.
    const platform = await this.platformById(session.platformId);
    const { nonce } = session.data as StateData;
    let t: JWTPayload;
    try {
      ({ payload: t } = await jwtVerify(
        idToken,
        this.platformKeys(platform.jwksUrl, publicOnly(platform)),
        {
          algorithms: ['RS256'],
          issuer: platform.issuer,
          audience: platform.clientId,
          clockTolerance: CLOCK_TOLERANCE_S,
          maxTokenAge: MAX_TOKEN_AGE_S,
          currentDate: this.clock.now(),
          requiredClaims: ['exp', 'iat', 'nonce'],
        },
      ));
    } catch (e) {
      this.logger.warn(`id_token bị từ chối: ${(e as Error).message}`);
      throw new AppError(
        'UNAUTHENTICATED',
        'Thông tin mở từ LMS không hợp lệ hoặc đã hết hạn.',
      );
    }

    const reject = (why: string) => {
      this.logger.warn(`id_token bị từ chối: ${why}`);
      return new AppError(
        'UNAUTHENTICATED',
        'Thông tin mở từ LMS không hợp lệ.',
      );
    };
    const claim = <T>(name: string) => t[`${LTI_CLAIM}${name}`] as T;
    if (Array.isArray(t.aud) && t.aud.length > 1 && !t['azp'])
      throw reject('nhiều aud mà thiếu azp');
    if (t['azp'] !== undefined && t['azp'] !== platform.clientId)
      throw reject('azp khác client_id');
    if (t['nonce'] !== nonce) throw reject('nonce không khớp');
    const deploymentId = claim<string>('deployment_id');
    if (
      typeof deploymentId !== 'string' ||
      !platform.deploymentIds.includes(deploymentId)
    )
      throw reject('deployment_id khác đăng ký');
    if (claim<string>('version') !== '1.3.0')
      throw reject('version khác 1.3.0');
    const messageType = claim<string>('message_type');
    if (
      messageType !== 'LtiResourceLinkRequest' &&
      messageType !== 'LtiDeepLinkingRequest'
    )
      throw reject(`message_type ${String(messageType)}`);
    const target = claim<string>('target_link_uri');
    if (typeof target !== 'string' || !sameUrl(target, cfg.launchUrl))
      throw reject('target_link_uri không phải của Classail');
    const roles = claim<unknown>('roles');
    if (!Array.isArray(roles)) throw reject('thiếu roles');
    // Mở hoạt động: bắt buộc resource_link.id (LTI Core 5.3.5). Chọn nội dung: bắt buộc deep_linking_settings với
    // deep_link_return_url và nhận loại ltiResourceLink (Deep Linking 2.0 mục 4.4.1).
    let resourceLinkId: string | null = null;
    let deepLinking: LtiLaunch['deepLinking'] = null;
    if (messageType === 'LtiResourceLinkRequest') {
      const link = claim<{ id?: string } | undefined>('resource_link');
      if (!link?.id) throw reject('thiếu resource_link.id');
      resourceLinkId = link.id;
    } else {
      const settings = t[`${LTI_DL_CLAIM}deep_linking_settings`] as
        | {
            deep_link_return_url?: unknown;
            accept_types?: unknown;
            data?: unknown;
          }
        | undefined;
      const returnUrl = settings?.deep_link_return_url;
      if (typeof returnUrl !== 'string' || !/^https?:\/\//.test(returnUrl))
        throw reject('thiếu deep_link_return_url');
      const accept = settings?.accept_types;
      if (Array.isArray(accept) && !accept.includes('ltiResourceLink'))
        throw reject('LMS không nhận ltiResourceLink');
      deepLinking = {
        returnUrl,
        data: typeof settings?.data === 'string' ? settings.data : null,
      };
    }
    if (typeof t.sub !== 'string' || !t.sub)
      throw new AppError(
        'UNAUTHENTICATED',
        'LMS mở Classail ở chế độ ẩn danh. Đăng nhập LMS rồi mở lại hoạt động.',
      );

    const context = claim<{ id?: string; title?: string } | undefined>(
      'context',
    );
    const ags = t[LTI_AGS_CLAIM] as { lineitem?: string } | undefined;
    const rawCustom = claim<Record<string, unknown> | undefined>('custom');
    return {
      platform,
      deploymentId,
      sub: t.sub,
      email: typeof t['email'] === 'string' ? t['email'] : null,
      name: typeof t['name'] === 'string' ? t['name'] : null,
      roles: roles as string[],
      isInstructor: (roles as string[]).includes(ROLE_INSTRUCTOR),
      messageType,
      resourceLinkId,
      deepLinking,
      contextId: context?.id ?? null,
      contextTitle: context?.title ?? null,
      custom: Object.fromEntries(
        Object.entries(rawCustom ?? {}).map(([k, v]) => [k, String(v)]),
      ),
      lineitem: typeof ags?.lineitem === 'string' ? ags.lineitem : null,
    };
  }

  /**
   * POST /lti/launch — kiểm id_token rồi trả URL trang /lti/launch của web, mã ở phần # nên không vào log máy chủ.
   * LMS Đã xác minh: ghép hoặc tạo tài khoản, vào bài, tạo vé 60 giây (`#t=`). LMS Tự khai báo: lưu tạm lần mở 30 phút
   * (`#l=`), chưa ghi gì khác.
   */
  async handleLaunch(idToken: string, state: string): Promise<string> {
    const launch = await this.verifyLaunch(idToken, state);
    const { platform } = launch;
    await this.repo.touchPlatform(platform.id, this.clock.now());
    // classail_assignment do Deep Linking gửi. aquora_assignment là tên trước 17/12/2026 (hoạt động Moodle đã thêm
    // trước khi đổi tên vẫn mở được); assignment_id là tên cũ của bản thử.
    const entry: LaunchEntry = {
      deploymentId: launch.deploymentId,
      sub: launch.sub,
      name: launch.name,
      isInstructor: launch.isInstructor,
      resourceLinkId: launch.resourceLinkId,
      deepLinking: launch.deepLinking,
      contextId: launch.contextId,
      contextTitle: launch.contextTitle,
      lineitem: launch.lineitem,
      assignmentId:
        launch.custom['classail_assignment'] ??
        launch.custom['aquora_assignment'] ??
        launch.custom['assignment_id'] ??
        null,
      accountId: null,
    };
    if (platform.status !== 'VERIFIED')
      return this.issueCode(platform, 'LAUNCH', entry, LAUNCH_TTL_MS);

    const { account, trusted } = await this.accountFor(launch);
    if (!trusted)
      return this.issueCode(
        platform,
        'LAUNCH',
        { ...entry, accountId: account.id },
        LAUNCH_TTL_MS,
      );
    if (account.admin) throw adminNotFromLms();
    await this.repo.linkUser(platform.id, launch.sub, account.id);
    const destination = await this.enter(platform, entry, account);
    return this.issueCode(
      platform,
      'TICKET',
      {
        ...destination,
        accountId: account.id,
        email: account.email,
      } satisfies TicketData,
      TICKET_TTL_MS,
    );
  }

  /** Vào bài hoặc hộp chọn nội dung với tài khoản đã xác định; trả trang web cần mở. */
  private async enter(
    platform: LtiPlatformRow,
    entry: LaunchEntry,
    account: Pick<LtiAccountRow, 'id' | 'name'>,
  ): Promise<Destination> {
    if (entry.deepLinking)
      return this.startDeepLink(platform, entry, entry.deepLinking, account);

    const assignment = await this.assignmentFor(platform, entry);
    const link = await this.repo.upsertResourceLink({
      platformId: platform.id,
      resourceLinkId: entry.resourceLinkId as string,
      assignmentId: assignment.id,
      contextId: entry.contextId,
      contextTitle: entry.contextTitle,
      lineitemUrl: entry.lineitem,
    });
    const teacher =
      entry.isInstructor ||
      account.id === assignment.ownerId ||
      !!assignment.classroom?.managerIds.includes(account.id);
    if (!teacher) {
      if (assignment.classId && assignment.status === 'OPEN') {
        await this.joinClass(assignment, account.id);
        await this.repo.addRecipient(assignment.id, account.id, account.name);
      }
      await this.repo.addLinkMember(link.id, account.id, entry.sub);
    }
    this.logger.log(
      `Launch LTI ${platform.name}: ${teacher ? 'giảng viên' : 'người học'} sub=${entry.sub} → bài ${assignment.id}` +
        (entry.lineitem ? ' (có cột điểm)' : ''),
    );
    return teacher
      ? { path: `/teacher/assignments/${assignment.id}`, mode: 'teacher' }
      : { path: `/learn/assignments/${assignment.id}`, mode: 'learner' };
  }

  /** Bài gắn với hoạt động, đã kiểm LMS này được mở bài đó (RB-138). Không ghi gì. */
  private async assignmentFor(
    platform: LtiPlatformRow,
    entry: LaunchEntry,
  ): Promise<LtiAssignmentRow> {
    const id = entry.assignmentId;
    if (!id || !UUID_RE.test(id))
      throw new AppError(
        'VALIDATION_FAILED',
        'Hoạt động trên LMS chưa gắn bài Classail (tham số classail_assignment). Giảng viên chọn lại nội dung cho hoạt động.',
      );
    const assignment = await this.repo.findAssignment(id);
    if (
      !assignment ||
      (platform.ownerId && assignment.ownerId !== platform.ownerId)
    )
      throw new AppError(
        'ASSIGNMENT_NOT_FOUND',
        platform.ownerId
          ? `Bài Classail gắn với hoạt động này không còn tồn tại, hoặc không phải bài của người đã nối ${platform.name}.`
          : 'Bài Classail gắn với hoạt động này không còn tồn tại.',
      );
    const linked = await this.repo.findLinkedAssignmentId(
      platform.id,
      entry.resourceLinkId as string,
    );
    if (linked !== assignment.id)
      await this.assertLmsFeature(
        platform,
        assignment.ownerId,
        'Gói của chủ bài không có tính năng nối LMS nên hoạt động này chưa mở được. Báo giảng viên.',
      );
    return assignment;
  }

  /** LMS tự khai báo là tính năng của gói cá nhân; LMS đội vận hành khai báo thì giảng viên còn dạy ở tổ chức vẫn dùng được (RB-135). */
  private async assertLmsFeature(
    platform: LtiPlatformRow,
    accountId: string,
    message: string,
  ): Promise<void> {
    try {
      await this.plans.requireAccountFeature(
        accountId,
        'LMS',
        platform.ownerId !== null,
      );
    } catch (e) {
      if (e instanceof AppError && e.code === 'PLAN_FEATURE_REQUIRED')
        throw new AppError('PLAN_FEATURE_REQUIRED', message);
      throw e;
    }
  }

  /** Người học vào lớp của bài như vào bằng mã (RB-138): đang học thì bỏ qua, không thì kiểm lớp và hạn mức của chủ lớp. */
  private async joinClass(
    assignment: LtiAssignmentRow,
    accountId: string,
  ): Promise<void> {
    const { classId, classroom } = assignment;
    if (!classId || !classroom) return;
    if (await this.repo.isClassMember(classId, accountId)) return;
    if (classroom.orgSuspended) throw orgSuspended();
    if (classroom.archived)
      throw new AppError(
        'CLASS_ARCHIVED',
        'Lớp của bài này đã được lưu trữ. Báo giảng viên.',
      );
    await this.plans.assertCanAddLearners(
      classroom.orgId,
      { accountIds: [accountId] },
      'learner',
    );
    await this.repo.addClassMember(classId, accountId, this.clock.now());
  }

  /**
   * Tài khoản Classail của người mở: (nền tảng, sub) đã ghép, rồi theo email LMS gửi, rồi tạo mới. Cả ba chỉ nhận email
   * thuộc tên miền của nền tảng; tài khoản đã ghép mà ngoài tên miền thì từ chối, không thử bước sau.
   * `trusted` false: tài khoản có sẵn chỉ trùng email, chủ tài khoản phải tự đăng nhập và xác nhận trước khi ghép.
   */
  private async accountFor(
    launch: LtiLaunch,
  ): Promise<{ account: LtiAccountRow; trusted: boolean }> {
    const { platform } = launch;
    const linked = await this.repo.findLinkedAccount(platform.id, launch.sub);
    if (linked && !linked.deletedAt) {
      assertAccountInDomains(platform, linked.email);
      return { account: linked, trusted: true };
    }

    if (!launch.email)
      throw new AppError(
        'UNAUTHENTICATED',
        `${platform.name} chưa chia sẻ email người dùng với Classail. Liên hệ quản trị ${platform.name} (quyền riêng tư của công cụ: luôn chia sẻ email).`,
      );
    const email = launch.email.trim().toLowerCase();
    if (!emailInDomains(email, platform.emailDomains))
      throw new AppError(
        'NOT_FOUND',
        `Classail chỉ nhận email thuộc ${platform.emailDomains.join(', ')} (kể cả tên miền con) từ ${platform.name}.`,
      );
    let account = await this.repo.findAccountByEmail(email);
    if (account?.deletedAt)
      throw new AppError(
        'NOT_FOUND',
        'Tài khoản Classail trùng email của bạn đã bị xoá.',
      );
    if (account) return { account, trusted: false };
    if (!this.supabase.isConfigured)
      throw new AppError(
        'NOT_FOUND',
        'Chưa có tài khoản Classail trùng email của bạn, và máy chủ chưa nối Supabase để tạo tài khoản.',
      );
    let createdId: string | null = null;
    try {
      createdId = await this.supabase.createUser({
        email,
        name: launch.name?.trim() || email.split('@')[0],
        emailConfirmed: true,
        metadata: { created_via: LTI_CREATED_VIA, lti_platform: platform.id },
      });
      this.logger.log(`Tạo tài khoản từ ${platform.name}: ${createdId}`);
    } catch (e) {
      // Email vừa có người đăng ký, hoặc hai launch cùng lúc: đọc lại và coi như tài khoản có sẵn.
      this.logger.warn(`Không tạo được tài khoản: ${(e as Error).message}`);
    }
    account = await this.repo.findAccountByEmail(email);
    if (!account)
      throw new AppError(
        'NOT_FOUND',
        'Không tạo được tài khoản Classail cho email của bạn. Thử lại sau.',
      );
    return { account, trusted: account.id === createdId };
  }

  /** Giảng viên bấm chọn nội dung khi thêm hoạt động: lưu phiên chọn 30 phút rồi mở trang /lti/deep-link. */
  private async startDeepLink(
    platform: LtiPlatformRow,
    entry: LaunchEntry,
    settings: NonNullable<LtiLaunch['deepLinking']>,
    account: Pick<LtiAccountRow, 'id'>,
  ): Promise<Destination> {
    if (!entry.isInstructor)
      throw new AppError(
        'NOT_OWNER',
        'Chỉ giảng viên của khoá học mới chọn được bài Classail cho hoạt động.',
      );
    await this.assertCanPick(platform, account.id);
    const id = randomUUID();
    await this.repo.createSession({
      id,
      kind: 'DEEP_LINK',
      platformId: platform.id,
      data: {
        returnUrl: settings.returnUrl,
        data: settings.data,
        accountId: account.id,
        deploymentId: entry.deploymentId,
        contextTitle: entry.contextTitle,
      } satisfies DeepLinkData,
      expiresAt: new Date(this.nowMs() + DEEP_LINK_TTL_MS),
    });
    this.logger.log(
      `Chọn nội dung ${platform.name}: giảng viên sub=${entry.sub}, khoá ${entry.contextTitle ?? entry.contextId ?? '?'}`,
    );
    return { path: `/lti/deep-link?c=${id}`, mode: 'teacher' };
  }

  /** Chọn bài cho hoạt động mới: người khai báo LMS (khi có) và gói có tính năng LMS (RB-138). */
  private async assertCanPick(
    platform: LtiPlatformRow,
    accountId: string,
  ): Promise<void> {
    if (platform.ownerId && platform.ownerId !== accountId)
      throw new AppError(
        'NOT_OWNER',
        `Chỉ người đã nối ${platform.name} với Classail mới chọn được bài. Đăng nhập tài khoản đó, hoặc tự nối LMS bằng tài khoản của bạn.`,
      );
    await this.assertLmsFeature(
      platform,
      accountId,
      'Chọn bài cho LMS cần gói Cá nhân Pro. Bài đã gắn từ trước vẫn dùng được.',
    );
  }

  /** Lưu dữ liệu tạm theo một mã ngẫu nhiên (chỉ lưu SHA-256 của mã), trả URL trang /lti/launch mang mã đó. */
  private async issueCode(
    platform: LtiPlatformRow,
    kind: 'TICKET' | 'LAUNCH',
    data: TicketData | LaunchEntry,
    ttlMs: number,
  ): Promise<string> {
    const cfg = await this.ready();
    const code = randomBytes(32).toString('base64url');
    await this.repo.createSession({
      id: sha256(code),
      kind,
      platformId: platform.id,
      data,
      expiresAt: new Date(this.nowMs() + ttlMs),
    });
    return `${cfg.webUrl}/lti/launch#${kind === 'TICKET' ? 't' : 'l'}=${code}`;
  }

  /**
   * Lần mở chờ xác nhận, đã đối chiếu với tài khoản đang đăng nhập (RB-137, AC-71). Mã hết hạn trả NOT_FOUND chứ không
   * phải 401: phiên Classail của người gọi vẫn đúng. LMS Đã xác minh cấp phiên theo ghép, nên chỉ ghép đúng tài khoản
   * trùng email LMS gửi: mã mở của người này đưa cho người khác bấm không nối được.
   */
  private async launchFor(user: AuthUser, code: string) {
    await this.ready();
    requireRegularAccount(user);
    const session = code
      ? await this.repo.peekSession('LAUNCH', sha256(code))
      : null;
    if (!session || session.expiresAt.getTime() < this.nowMs())
      throw new AppError('NOT_FOUND', EXPIRED_LAUNCH);
    const platform = await this.platformById(session.platformId);
    const entry = session.data as LaunchEntry;
    const verified = platform.status === 'VERIFIED';
    if (verified && user.isPlatformAdmin) throw adminNotFromLms();
    if (verified && entry.accountId !== user.id)
      throw new AppError(
        'LTI_ACCOUNT_MISMATCH',
        `Đăng nhập tài khoản Classail có cùng email với tài khoản ${platform.name} của bạn, rồi mở lại hoạt động.`,
      );
    if (verified) assertAccountInDomains(platform, user.email);
    const linked = await this.repo.findLinkedAccount(platform.id, entry.sub);
    if (linked && linked.id !== user.id)
      throw new AppError(
        'LTI_ACCOUNT_MISMATCH',
        `Người dùng này trên ${platform.name} đã nối với một tài khoản Classail khác. Đăng nhập đúng tài khoản đó rồi mở lại.`,
      );
    // LMS Đã xác minh gửi đúng email của tài khoản này: người dùng được tạo lại trên LMS (sub mới) nối thêm được.
    if (!linked && !verified) {
      const sub = await this.repo.findLinkedSub(platform.id, user.id);
      if (sub !== null)
        throw new AppError(
          'LTI_ACCOUNT_MISMATCH',
          `Tài khoản Classail đang đăng nhập đã nối với một người dùng khác trên ${platform.name}. Đăng nhập tài khoản của bạn rồi mở lại.`,
        );
    }
    return { platform, entry, needsConfirm: !linked };
  }

  /** POST /lti/launches/preview — nội dung màn xác nhận nối tài khoản; không ghi gì, gọi lại được. */
  async previewLaunch(user: AuthUser, code: string): Promise<LtiLaunchPreview> {
    const { platform, entry, needsConfirm } = await this.launchFor(user, code);
    return {
      platformName: platform.name,
      vendor: platform.vendor,
      lmsUserName: entry.name,
      contextTitle: entry.contextTitle,
      mode: entry.isInstructor ? 'teacher' : 'learner',
      needsConfirm,
    };
  }

  /**
   * POST /lti/launches/open — nối tài khoản đang đăng nhập (lần đầu cần `confirm`) rồi vào bài. Kiểm được mở bài hay chọn
   * nội dung trước khi nối, để lần mở hỏng không để lại ghép.
   */
  async openLaunch(
    user: AuthUser,
    dto: LtiLaunchOpenRequest,
  ): Promise<LtiLaunchOpenResult> {
    const { platform, entry, needsConfirm } = await this.launchFor(
      user,
      dto.launch,
    );
    if (needsConfirm && dto.confirm !== true)
      throw new AppError(
        'VALIDATION_FAILED',
        `Xác nhận nối tài khoản Classail của bạn với ${platform.name} trước khi mở.`,
        [{ field: 'confirm', message: 'Cần xác nhận nối tài khoản.' }],
      );
    if (entry.deepLinking) await this.assertCanPick(platform, user.id);
    else await this.assignmentFor(platform, entry);
    // Hai tài khoản cùng xác nhận một `sub`: chỉ một bên ghép được.
    if (!(await this.repo.linkUserOnce(platform.id, entry.sub, user.id)))
      throw new AppError(
        'LTI_ACCOUNT_MISMATCH',
        `Người dùng này trên ${platform.name} vừa được nối với một tài khoản Classail khác.`,
      );
    const destination = await this.enter(platform, entry, user);
    await this.repo.takeSession('LAUNCH', sha256(dto.launch));
    return { ...destination, platformName: platform.name };
  }

  /**
   * POST /lti/tickets/redeem — đổi vé một lần (60 giây). Có Supabase: `generateLink` magiclink lúc đổi vé (không lúc
   * launch: hai launch gần nhau làm link trước mất hiệu lực), chỉ cho tài khoản đã ghép nên không tạo người dùng lạ;
   * trả `tokenHash` để web `verifyOtp`. Không gửi email. Máy dev không có Supabase mà bật AUTH_DEV_BYPASS: trả id.
   */
  async redeem(ticket: string): Promise<LtiTicketResult> {
    await this.ready();
    const session = ticket
      ? await this.repo.takeSession('TICKET', sha256(ticket))
      : null;
    if (!session || session.expiresAt.getTime() < this.nowMs())
      throw new AppError(
        'UNAUTHENTICATED',
        'Vé mở bài từ LMS đã hết hạn hoặc đã dùng. Quay lại LMS và mở lại hoạt động.',
      );
    const platform = await this.platformById(session.platformId);
    const entry = session.data as TicketData;
    const result = {
      path: entry.path,
      mode: entry.mode,
      platformName: platform.name,
    };
    if (this.supabase.isConfigured)
      return {
        ...result,
        tokenHash: await this.supabase.magicLinkTokenHash(entry.email),
      };
    if (this.env.get('AUTH_DEV_BYPASS', { infer: true }) === 'true')
      return { ...result, accountId: entry.accountId };
    throw new AppError(
      'AUTH_NOT_CONFIGURED',
      'API chưa cấu hình Supabase (SUPABASE_URL, SUPABASE_SECRET_KEY) để chuyển phiên từ LMS.',
    );
  }

  private async deepLinkFor(
    id: string,
    user: AuthUser,
  ): Promise<{ platform: LtiPlatformRow; data: DeepLinkData }> {
    const session = UUID_RE.test(id)
      ? await this.repo.peekSession('DEEP_LINK', id)
      : null;
    const data = session?.data as DeepLinkData | undefined;
    if (
      !session ||
      !data ||
      session.expiresAt.getTime() < this.nowMs() ||
      data.accountId !== user.id
    )
      throw new AppError(
        'UNAUTHENTICATED',
        'Phiên chọn bài từ LMS đã hết hạn hoặc đã dùng. Đóng hộp này rồi chọn nội dung lần nữa.',
      );
    return { platform: await this.platformById(session.platformId), data };
  }

  /** GET /lti/deep-links/{id} — tên khoá học trên LMS; chỉ đúng giảng viên đã mở. */
  async getDeepLink(id: string, user: AuthUser): Promise<LtiDeepLinkInfo> {
    await this.ready();
    const { platform, data } = await this.deepLinkFor(id, user);
    return { contextTitle: data.contextTitle, platformName: platform.name };
  }

  /**
   * POST /lti/deep-links/{id}/response — giảng viên chọn một bài giao đang mở của mình. Ký LtiDeepLinkingResponse
   * (Deep Linking 2.0 mục 4.5): một ltiResourceLink có custom `classail_assignment` và cột điểm thang 10. Phiên chọn dùng
   * một lần.
   */
  async respondDeepLink(
    id: string,
    user: AuthUser,
    assignmentId: string,
  ): Promise<LtiDeepLinkResponse> {
    const cfg = await this.ready();
    const { platform, data } = await this.deepLinkFor(id, user);
    if (typeof assignmentId !== 'string' || !UUID_RE.test(assignmentId))
      throw new AppError('VALIDATION_FAILED', 'Chọn một bài giao.');
    const assignment = await this.repo.findAssignment(assignmentId);
    if (!assignment)
      throw new AppError('ASSIGNMENT_NOT_FOUND', 'Không tìm thấy bài giao.');
    if (assignment.ownerId !== user.id)
      throw new AppError(
        'NOT_OWNER',
        'Chỉ chọn được bài do chính bạn giao trên Classail.',
      );
    await this.assertCanPick(platform, user.id);
    if (assignment.status !== 'OPEN')
      throw new AppError(
        'ASSIGNMENT_CLOSED',
        'Bài đã đóng. Mở lại bài trên Classail hoặc chọn bài khác.',
      );
    const signer = await this.keys.signerFor(platform, this.repo);
    if (!(await this.repo.takeSession('DEEP_LINK', id)))
      throw new AppError(
        'UNAUTHENTICATED',
        'Phiên chọn bài từ LMS đã dùng. Đóng hộp này rồi chọn nội dung lần nữa.',
      );

    const now = Math.floor(this.nowMs() / 1000);
    const jwt = await new SignJWT({
      nonce: randomBytes(16).toString('base64url'),
      [`${LTI_CLAIM}deployment_id`]: data.deploymentId,
      [`${LTI_CLAIM}message_type`]: 'LtiDeepLinkingResponse',
      [`${LTI_CLAIM}version`]: '1.3.0',
      [`${LTI_DL_CLAIM}content_items`]: [
        {
          type: 'ltiResourceLink',
          title: assignment.title,
          // Moodle chép vào mô tả hoạt động.
          text: 'Làm bài trên Classail. Điểm thang 10 tự về sổ điểm khi giảng viên đóng bài.',
          url: cfg.launchUrl,
          custom: { classail_assignment: assignmentId },
          // LMS lấy scoreMaximum làm điểm tối đa của cột; Classail gửi grade10 nên đặt 10.
          lineItem: {
            scoreMaximum: 10,
            label: assignment.title,
            resourceId: assignmentId,
          },
        },
      ],
      [`${LTI_DL_CLAIM}msg`]: `Đã chọn bài Classail "${assignment.title}".`,
      ...(data.data ? { [`${LTI_DL_CLAIM}data`]: data.data } : {}),
    })
      .setProtectedHeader({ alg: 'RS256', kid: signer.keyId, typ: 'JWT' })
      .setIssuer(platform.clientId)
      .setAudience(platform.issuer)
      .setIssuedAt(now)
      .setExpirationTime(now + DEEP_LINK_RESPONSE_TTL_S)
      .setJti(randomUUID())
      .sign(signer.privateKey);
    this.logger.log(
      `Chọn nội dung ${platform.name}: gửi bài ${assignmentId} (${data.contextTitle ?? '?'})`,
    );
    return { returnUrl: data.returnUrl, jwt };
  }

  /** Bài đóng (RB-16: kết quả công bố từ lúc này) → gửi điểm về cột điểm LMS. Lỗi chỉ ghi log. */
  @OnEvent(EVENTS.assignmentClosed, { async: true, promisify: true })
  async onAssignmentClosed(e: AssignmentClosedEvent): Promise<void> {
    await this.safePush(e.assignmentId);
  }

  /** Chấm lại sau khi đóng (RB-104): gửi lại điểm cho người được tăng điểm. */
  @OnEvent(EVENTS.activityRegraded, { async: true, promisify: true })
  async onActivityRegraded(e: ActivityRegradedEvent): Promise<void> {
    if (e.type === 'ASSIGNMENT' && e.recipientIds.length)
      await this.safePush(e.activityId, e.recipientIds);
  }

  private async safePush(assignmentId: string, onlyAccountIds?: string[]) {
    try {
      await this.pushScores(assignmentId, onlyAccountIds);
    } catch (err) {
      this.logger.error(
        `Gửi điểm về LMS thất bại cho bài ${assignmentId}: ${(err as Error).message}`,
      );
    }
  }

  async pushScores(
    assignmentId: string,
    onlyAccountIds?: string[],
  ): Promise<ScorePushResult[]> {
    const targets = await this.repo.findScoreTargets(assignmentId);
    if (!targets.length) return [];
    const flag = await this.repo.getFlag(LTI_FEATURE_KEY);
    if (!flag?.enabled || !this.keys.config) {
      this.logger.warn(
        `Không gửi điểm bài ${assignmentId}: tích hợp LMS đang tắt hoặc thiếu khoá.`,
      );
      return [];
    }
    const results: ScorePushResult[] = [];
    for (const target of targets) {
      if (!isOn(target.platform)) continue;
      const accountIds = target.members
        .map((m) => m.accountId)
        .filter((id) => !onlyAccountIds || onlyAccountIds.includes(id));
      if (!accountIds.length) continue;
      const graded = await this.repo.findGradedAttempts(
        assignmentId,
        accountIds,
      );
      if (!graded?.attempts.length) continue;
      let token: string;
      try {
        token = await this.getAgsToken(target.platform);
      } catch (err) {
        // Một LMS hỏng không chặn các LMS còn lại của bài.
        this.logger.error(
          `Không xin được token gửi điểm của ${target.platform.name} cho bài ${assignmentId}: ${(err as Error).message}`,
        );
        continue;
      }
      const subs = new Map(target.members.map((m) => [m.accountId, m.sub]));
      const questions = graded.questions as AnyQuestionSnapshot[];
      const gradedCount = questions.filter((q) =>
        isGradedType(questionTypeOf(q)),
      ).length;
      const url = new URL(target.lineitemUrl);
      url.pathname = `${url.pathname.replace(/\/+$/, '')}/scores`;
      for (const attempt of graded.attempts) {
        const answers = new Map(
          attempt.answers.map((v) => [
            v.questionIndex,
            (v.response as AnswerValue | null) ??
              (v.choice === null ? null : { choice: v.choice }),
          ]),
        );
        const correct = questions.filter(
          (q, i) =>
            isGradedType(questionTypeOf(q)) &&
            gradeAnswer(q, answers.get(i)) === 'CORRECT',
        ).length;
        // Như gradebook.mapper.ts: số câu đúng / số câu được chấm × 10, làm tròn 2 chữ số.
        const grade10 = gradedCount ? round2((correct / gradedCount) * 10) : 0;
        const at = this.clock.now();
        let status: number | 'ERROR' = 'ERROR';
        try {
          const res = await this.fetchFn(
            url.toString(),
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/vnd.ims.lis.v1.score+json',
              },
              body: JSON.stringify({
                userId: subs.get(attempt.accountId),
                scoreGiven: grade10,
                scoreMaximum: 10,
                activityProgress: 'Completed',
                gradingProgress: 'FullyGraded',
                timestamp: at.toISOString(),
              }),
            },
            publicOnly(target.platform),
          );
          status = res.status;
          if (!res.ok)
            this.logger.warn(
              `${target.platform.name} trả ${res.status} khi nhận điểm: ${(await res.text()).slice(0, 300)}`,
            );
        } catch (err) {
          this.logger.warn(`Không gửi được điểm: ${(err as Error).message}`);
        }
        await this.repo.recordScore(
          target.linkId,
          attempt.accountId,
          status === 'ERROR' ? null : status,
          at,
        );
        results.push({ accountId: attempt.accountId, grade10, status });
      }
    }
    if (results.length)
      this.logger.log(
        `Đã gửi ${results.length} điểm về LMS cho bài ${assignmentId}: ${results
          .map((r) => `${r.grade10}/10 → ${r.status}`)
          .join(', ')}`,
      );
    return results;
  }

  /** Access token AGS theo client credentials + client_assertion ký bằng khoá của Classail (Security Framework 4.1). */
  private async getAgsToken(platform: LtiPlatformRow): Promise<string> {
    const cacheKey = `${platform.id} ${platform.clientId} ${platform.tokenUrl}`;
    const nowMs = this.nowMs();
    const cached = this.agsTokens.get(cacheKey);
    if (cached && cached.exp > nowMs + 30_000) return cached.value;
    const now = Math.floor(nowMs / 1000);
    const signer = await this.keys.signerFor(platform, this.repo);
    const assertion = await new SignJWT({})
      .setProtectedHeader({ alg: 'RS256', kid: signer.keyId, typ: 'JWT' })
      .setIssuer(platform.clientId)
      .setSubject(platform.clientId)
      .setAudience(platform.tokenUrl)
      .setIssuedAt(now)
      .setExpirationTime(now + 300)
      .setJti(randomUUID())
      .sign(signer.privateKey);
    const res = await this.fetchFn(
      platform.tokenUrl,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'client_credentials',
          client_assertion_type:
            'urn:ietf:params:oauth:client-assertion-type:jwt-bearer',
          client_assertion: assertion,
          scope: LTI_AGS_SCOPE_SCORE,
        }).toString(),
      },
      publicOnly(platform),
    );
    const text = await res.text();
    if (!res.ok)
      throw new Error(
        `${platform.name} từ chối cấp token gửi điểm (${res.status}): ${text.slice(0, 300)}`,
      );
    const json = JSON.parse(text) as {
      access_token?: string;
      expires_in?: number;
    };
    if (!json.access_token)
      throw new Error(
        `Phản hồi token của ${platform.name} không có access_token.`,
      );
    this.agsTokens.set(cacheKey, {
      value: json.access_token,
      exp: nowMs + (json.expires_in ?? 3600) * 1000,
    });
    return json.access_token;
  }
}
