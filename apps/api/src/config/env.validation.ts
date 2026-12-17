import { plainToInstance, Type } from 'class-transformer';
import {
  IsBooleanString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';

export enum NodeEnv {
  Development = 'development',
  Test = 'test',
  Production = 'production',
}

/**
 * Biến môi trường của API (mẫu ở apps/api/.env.example, giải thích ở docs/backend/supabase.md mục 4).
 * Khi chưa nối Supabase, các biến Supabase bỏ trống được: API vẫn chạy, /health báo database chưa cấu hình,
 * route cần database hay đăng nhập trả 503. Ở production thì bắt buộc đủ.
 */
export class Env {
  @IsEnum(NodeEnv)
  NODE_ENV: NodeEnv = NodeEnv.Development;

  // Biến môi trường luôn là chuỗi; @Type đổi sang số trước khi kiểm tra.
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT = 3333;

  /** Origin của frontend được gọi API, nhiều giá trị cách nhau bằng dấu phẩy. */
  @IsString()
  WEB_ORIGIN = 'http://localhost:3000';

  /** Transaction pooler (cổng 6543) cho lúc chạy. */
  @IsOptional()
  @IsString()
  DATABASE_URL?: string;

  /** Session pooler (cổng 5432) cho migration; API không dùng lúc chạy. */
  @IsOptional()
  @IsString()
  DIRECT_URL?: string;

  @IsOptional()
  @IsUrl({ require_tld: false })
  SUPABASE_URL?: string;

  /** Secret key (sb_secret_…), chỉ dùng cho Admin API. Không bao giờ đưa ra frontend. */
  @IsOptional()
  @IsString()
  SUPABASE_SECRET_KEY?: string;

  @IsOptional()
  @IsUrl({ require_tld: false })
  SUPABASE_JWKS_URL?: string;

  /** Chỉ khi dự án Supabase còn ký token bằng legacy JWT secret. */
  @IsOptional()
  @IsString()
  SUPABASE_JWT_SECRET?: string;

  /**
   * Chỉ khi phát triển: cho phép header X-Dev-Account-Id thay token (SCRUM-21, thử API trên Swagger
   * trước khi frontend đăng nhập được). Luôn tắt ở production.
   */
  @IsOptional()
  @IsBooleanString()
  AUTH_DEV_BYPASS?: string;

  /**
   * Số proxy đứng trước API (Render: 1) để lấy IP thật từ X-Forwarded-For khi giới hạn tần suất theo IP (F37).
   * Bỏ trống hay 0 khi chạy trên máy: không tin header này. Bắt buộc từ 1 trở lên ở production: thiếu thì mọi người
   * gọi bị coi là một IP (IP của proxy) và dùng chung một bộ đếm giới hạn tần suất (SCRUM-286).
   */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(5)
  TRUST_PROXY?: number;

  /**
   * Lớp biên đứng trước API (F82, docs/production.md mục 1.2b). `cloudflare`: IP người gọi lấy từ header
   * CF-Connecting-IP (Cloudflare ghi, người gọi không tự đặt được khi đi qua Cloudflare) thay cho X-Forwarded-For,
   * để mỗi người dùng có bộ đếm giới hạn tần suất riêng thay vì dùng chung IP máy chủ Cloudflare. Bỏ trống: không có
   * lớp biên (máy dev, e2e). Đặt mà không có EDGE_SECRET thì ai gọi thẳng vào Render cũng tự đặt được header này.
   */
  @IsOptional()
  @IsIn(['cloudflare'], {
    message: 'chỉ nhận giá trị cloudflare hoặc để trống',
  })
  TRUSTED_EDGE?: 'cloudflare';

  /**
   * Giá trị bí mật Cloudflare gắn vào mọi request (Transform Rule, header X-Classail-Edge-Secret). Có giá trị thì API
   * từ chối request thiếu hoặc sai header bằng 403 EDGE_REQUIRED, trừ GET /api/v1/health (Render kiểm tra sống gọi
   * thẳng). Bắt buộc ở production khi đặt TRUSTED_EDGE. Chỉ ở máy chủ và trên Cloudflare, không commit.
   */
  @IsOptional()
  @IsString()
  @MinLength(32, {
    message: 'dài ít nhất 32 ký tự (sinh bằng openssl rand -hex 32)',
  })
  EDGE_SECRET?: string;

  /**
   * Redis (Render Key Value, ADR-0008): Socket.IO adapter cho nhiều instance, bộ đếm giới hạn tần suất dùng chung,
   * cache phiên live (F56). Dạng redis://… hoặc rediss://…; bỏ trống thì chạy bằng bộ nhớ trong như một instance.
   */
  @IsOptional()
  @IsString()
  REDIS_URL?: string;

  /** DSN của Sentry (F37, NFR-11). Bỏ trống thì không gửi lỗi đi đâu. */
  @IsOptional()
  @IsString()
  SENTRY_DSN?: string;

  /**
   * Cloudflare R2 cho ảnh bìa quiz (F88): mã tài khoản Cloudflare, khoá API của R2 (quyền Object Read & Write trên
   * đúng bucket của môi trường) và tên bucket. Đặt đủ cả bốn thì ảnh bìa lưu ở R2; bỏ trống cả bốn thì dùng bucket
   * `quiz-covers` của Supabase Storage. Chỉ ở máy chủ, không commit.
   */
  @IsOptional()
  @IsString()
  @Matches(/^[0-9a-f]{32}$/, {
    message:
      'mã tài khoản Cloudflare gồm 32 ký tự hex thường (trang tổng quan R2 → Account ID)',
  })
  R2_ACCOUNT_ID?: string;

  @IsOptional()
  @IsString()
  R2_ACCESS_KEY_ID?: string;

  @IsOptional()
  @IsString()
  R2_SECRET_ACCESS_KEY?: string;

  @IsOptional()
  @IsString()
  R2_BUCKET?: string;

  /**
   * Commit đang chạy, Render tự đặt khi build từ git; dịch vụ chạy image (staging, production) không có biến này mà
   * dùng GIT_COMMIT bên dưới. Trang tổng quan hệ thống hiện 7 ký tự đầu làm phiên bản API (F67).
   */
  @IsOptional()
  @IsString()
  RENDER_GIT_COMMIT?: string;

  /**
   * Commit của image, ghi lúc build (docker/api.Dockerfile, build-arg GIT_COMMIT do workflow deploy-staging truyền).
   * GET /health trả giá trị này để workflow deploy so đúng bản vừa deploy (F82); ưu tiên hơn RENDER_GIT_COMMIT.
   */
  @IsOptional()
  @IsString()
  GIT_COMMIT?: string;

  /** Tên môi trường trên Sentry (staging, release); mặc định theo NODE_ENV. */
  @IsOptional()
  @IsString()
  SENTRY_ENVIRONMENT?: string;

  /**
   * Khoá Gemini API cho gợi ý điểm tự luận (F29, RB-80). Chỉ ở máy chủ, không commit. Bỏ trống thì không gọi AI: mọi
   * câu chuyển "Cần chấm tay" (RB-79).
   */
  @IsOptional()
  @IsString()
  GEMINI_API_KEY?: string;

  /** Mô hình Gemini chấm tự luận; mặc định gemini-4-hydrogen (ADR-0007). */
  @IsOptional()
  @IsString()
  ESSAY_AI_MODEL?: string;

  /** Thời gian chờ tối đa một lần gọi Gemini chấm tự luận (ms); bỏ trống hay 0 thì 60000. Quá hạn thì huỷ và thử lại. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  ESSAY_AI_TIMEOUT_MS?: number;

  /** Mức suy nghĩ của mô hình: minimal, low, medium, high, xhigh; bỏ trống thì theo mặc định của mô hình. */
  @IsOptional()
  @IsString()
  ESSAY_AI_THINKING?: string;

  /**
   * Nhà cung cấp AI kiểm duyệt quiz trước khi công khai (RB-99, ADR-0010): gemini (dùng GEMINI_API_KEY) hoặc
   * openai-compatible (API kiểu OpenAI: Ollama tự chạy, Cloudflare Workers AI, Groq…). Bỏ trống thì không kiểm bằng
   * AI dù có khoá nào: mọi quiz bật Công khai chờ người duyệt.
   */
  @IsOptional()
  @IsIn(['gemini', 'openai-compatible'], {
    message: 'chỉ nhận gemini, openai-compatible hoặc để trống',
  })
  QUIZ_MODERATION_PROVIDER?: 'gemini' | 'openai-compatible';

  /**
   * Mô hình kiểm duyệt quiz của nhà cung cấp đã chọn. gemini: mặc định gemini-3.5-flash-lite; openai-compatible: bắt
   * buộc (ví dụ gemma4:26b-a4b với Ollama).
   */
  @IsOptional()
  @IsString()
  QUIZ_MODERATION_MODEL?: string;

  /**
   * Địa chỉ gốc API kiểu OpenAI khi QUIZ_MODERATION_PROVIDER=openai-compatible, tới trước /chat/completions (ví dụ
   * http://localhost:11434/v1 với Ollama). Bắt buộc với openai-compatible.
   */
  @IsOptional()
  @IsString()
  QUIZ_MODERATION_BASE_URL?: string;

  /** Khoá API kiểu OpenAI (gửi Bearer). Chỉ ở máy chủ, không commit; Ollama tự chạy thì bỏ trống. */
  @IsOptional()
  @IsString()
  QUIZ_MODERATION_API_KEY?: string;

  /**
   * Mức suy nghĩ gửi kèm (`reasoning_effort` kiểu OpenAI) với openai-compatible: none, low, medium, high. Bỏ trống thì
   * theo mặc định của mô hình. Mô hình suy luận (Gemma 4, Qwen3, gpt-oss) đặt none để kiểm nhanh hơn nhiều lần.
   */
  @IsOptional()
  @IsIn(['none', 'low', 'medium', 'high'], {
    message: 'chỉ nhận none, low, medium, high hoặc để trống',
  })
  QUIZ_MODERATION_REASONING_EFFORT?: 'none' | 'low' | 'medium' | 'high';

  /** Thời gian chờ tối đa một lần kiểm (ms) với openai-compatible; bỏ trống hay 0 thì 20000. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  QUIZ_MODERATION_TIMEOUT_MS?: number;

  /** Hạn mức chi phí AI mỗi bài và mỗi tháng (USD); mặc định AI_GRADING_LIMITS ở contracts (RB-81). */
  @IsOptional()
  @IsNumber()
  ESSAY_AI_BUDGET_EXAM_USD?: number;

  @IsOptional()
  @IsNumber()
  ESSAY_AI_BUDGET_MONTH_USD?: number;

  // Tích hợp LMS qua LTI 1.3 (F95, ADR-0013). Các LMS (Moodle, Canvas…) và công tắc bật tắt nằm trong database, quản
  // trị nền tảng sửa ở apps/admin; ở đây chỉ có khoá và địa chỉ của Classail. Thiếu một trong ba biến thì LMS không mở
  // được Classail (trang quản trị báo "chưa cấu hình khoá").

  /** Khoá riêng RSA của Classail (PEM PKCS#8, xuống dòng viết \n). Chỉ ở máy chủ, không commit, không lưu database. */
  @IsOptional()
  @IsString()
  LTI_PRIVATE_KEY?: string;

  /** kid của khoá trong JWKS của Classail; đổi kid khi xoay khoá. */
  @IsOptional()
  @IsString()
  LTI_KEY_ID?: string;

  /**
   * Redirection URI đăng ký với LMS, cũng là địa chỉ nhận launch: https://<api>/api/v1/lti/launch. Initiate login URL
   * và Public keyset URL suy ra cùng thư mục (…/lti/login, …/lti/jwks).
   */
  @IsOptional()
  @IsString()
  LTI_TOOL_URL?: string;

  /** Trang web nhận vé sau launch; mặc định origin đầu tiên của WEB_ORIGIN. */
  @IsOptional()
  @IsString()
  LTI_WEB_URL?: string;
}

/**
 * Biến đặt mà để rỗng (`SUPABASE_URL=` trong .env, ô trống trên Render) coi như không đặt: bỏ đi trước khi chuyển
 * kiểu và kiểm tra. Không bỏ thì `@IsUrl` báo sai định dạng và `Number('')` thành 0 (PORT 0, hạn mức AI 0 USD).
 */
function dropBlankValues(
  raw: Record<string, unknown>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(raw).filter(
      ([, value]) => !(typeof value === 'string' && value.trim() === ''),
    ),
  );
}

export function validateEnv(raw: Record<string, unknown>): Env {
  const env = plainToInstance(Env, dropBlankValues(raw), {
    enableImplicitConversion: true,
  });
  const errors = validateSync(env, { skipMissingProperties: false });
  const problems = errors.map(
    (e) => `${e.property}: ${Object.values(e.constraints ?? {}).join(', ')}`,
  );

  if (env.NODE_ENV === NodeEnv.Production) {
    for (const key of [
      'DATABASE_URL',
      'SUPABASE_URL',
      'SUPABASE_SECRET_KEY',
    ] as const) {
      if (!env[key]) problems.push(`${key}: bắt buộc ở production`);
    }
    if (!env.SUPABASE_JWKS_URL && !env.SUPABASE_JWT_SECRET)
      problems.push(
        'SUPABASE_JWKS_URL hoặc SUPABASE_JWT_SECRET: bắt buộc ở production',
      );
    if (env.AUTH_DEV_BYPASS === 'true' || env.AUTH_DEV_BYPASS === '1')
      problems.push('AUTH_DEV_BYPASS: không được bật ở production');
    if (!env.TRUST_PROXY)
      problems.push(
        'TRUST_PROXY: bắt buộc ở production (Render: 1) để giới hạn tần suất theo IP thật của người gọi; thiếu thì mọi người dùng chung một bộ đếm',
      );
    if (env.TRUSTED_EDGE && !env.EDGE_SECRET)
      problems.push(
        'EDGE_SECRET: bắt buộc ở production khi đặt TRUSTED_EDGE; thiếu thì ai gọi thẳng vào Render cũng giả được CF-Connecting-IP và vượt qua Cloudflare',
      );
  }
  if (env.EDGE_SECRET && !env.TRUSTED_EDGE)
    problems.push(
      'TRUSTED_EDGE: bắt buộc khi đặt EDGE_SECRET (Cloudflare: cloudflare); thiếu thì mọi request qua Cloudflare bị coi là cùng một IP',
    );

  const r2Keys = [
    'R2_ACCOUNT_ID',
    'R2_ACCESS_KEY_ID',
    'R2_SECRET_ACCESS_KEY',
    'R2_BUCKET',
  ] as const;
  const r2Set = r2Keys.filter((key) => env[key]);
  if (r2Set.length > 0 && r2Set.length < r2Keys.length)
    problems.push(
      `${r2Keys.filter((key) => !env[key]).join(', ')}: thiếu, phải đặt đủ cả bốn biến R2 hoặc bỏ trống cả bốn`,
    );

  if (problems.length)
    throw new Error(
      `Biến môi trường của API chưa hợp lệ (xem apps/api/.env.example):\n- ${problems.join('\n- ')}`,
    );
  return env;
}
