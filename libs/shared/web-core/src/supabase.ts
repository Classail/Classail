import {
  createClient,
  type EmailOtpType,
  type SupabaseClient,
} from '@supabase/supabase-js';
import { toAccountLocale, tr, useLocale } from './i18n/core';
import { aAuth } from './i18n/messages/a-auth';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

let client: SupabaseClient | null = null;

/**
 * Kiểm tra xem Supabase client trên trình duyệt đã được cấu hình đầy đủ chưa.
 */
export function isSupabaseConfigured(): boolean {
  return Boolean(supabaseUrl && supabaseKey);
}

/**
 * Lấy Supabase client singleton trên trình duyệt (dùng Publishable key / Anon key).
 */
export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured()) {
    return null;
  }
  if (!client && supabaseUrl && supabaseKey) {
    client = createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return client;
}

/**
 * Đăng ký tài khoản mới bằng Email và Mật khẩu (BR-TEA-01, BRD v0.6).
 * Không có vai trò: vai trò chỉ tồn tại trong phạm vi Tổ chức.
 */
export async function signUpWithPassword(
  name: string,
  email: string,
  password: string,
  captchaToken?: string,
) {
  const sb = getSupabase();
  if (!sb) {
    throw new Error(tr(aAuth, 'error.supabaseNotConfigured'));
  }

  const { data, error } = await sb.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: {
      data: {
        name: name.trim(),
        // Ngôn ngữ đang hiển thị (theo trình duyệt nếu chưa chọn): trigger tạo accounts ghi vào accounts.locale (RB-96).
        locale: toAccountLocale(useLocale.getState().locale),
      },
      captchaToken,
      emailRedirectTo:
        typeof window !== 'undefined'
          ? `${window.location.origin}/login`
          : undefined,
    },
  });

  if (error) throw error;
  return data;
}

/**
 * Đăng nhập bằng Email và Mật khẩu (C-04, BR-TEA-01).
 */
export async function signInWithPassword(
  email: string,
  password: string,
  captchaToken?: string,
) {
  const sb = getSupabase();
  if (!sb) {
    throw new Error(tr(aAuth, 'error.supabaseNotConfigured'));
  }

  const { data, error } = await sb.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
    options: { captchaToken },
  });

  if (error) throw error;
  return data;
}

export type OAuthProvider = 'google' | 'azure';

/**
 * Nhà cung cấp đã bật trên dự án Supabase đang dùng chưa, đọc từ cấu hình công khai của Supabase Auth. Hỏi trước khi
 * gọi `signInWithOAuth`: hàm đó chuyển trang ngay, nhà cung cấp chưa bật thì người dùng gặp trang lỗi JSON của Supabase
 * (SCRUM-388). Không đọc được cấu hình thì ném lỗi.
 */
export async function isOAuthProviderEnabled(
  provider: OAuthProvider,
): Promise<boolean> {
  if (!supabaseUrl || !supabaseKey) {
    throw new Error(tr(aAuth, 'error.supabaseNotConfigured'));
  }
  const res = await fetch(new URL('/auth/v1/settings', supabaseUrl).href, {
    headers: { apikey: supabaseKey },
  });
  if (!res.ok) throw new Error(`Supabase Auth settings ${res.status}`);
  const settings: { external?: Partial<Record<OAuthProvider, boolean>> } =
    await res.json();
  return settings.external?.[provider] === true;
}

/** Nhà cung cấp của lần đăng nhập đang dở, giữ trong tab qua lúc rời trang rồi quay về `/auth/callback`. */
const OAUTH_PROVIDER_KEY = 'aq-oauth-provider';

/**
 * Lấy một lần nhà cung cấp vừa đăng nhập. Không đọc từ `app_metadata.provider` vì đó là nhà cung cấp đầu tiên của tài
 * khoản: tài khoản nối cả Google lẫn Microsoft sẽ nhầm token của bên này sang bên kia.
 */
export function takeOAuthProvider(): string | null {
  try {
    const provider = sessionStorage.getItem(OAUTH_PROVIDER_KEY);
    sessionStorage.removeItem(OAUTH_PROVIDER_KEY);
    return provider;
  } catch {
    return null;
  }
}

/** Nhà cung cấp của ảnh đại diện đăng nhập; null khi tài khoản nối cả hai hay không rõ. */
export async function getPhotoProvider(): Promise<OAuthProvider | null> {
  const session = await getSession().catch(() => null);
  const linked: unknown = session?.user.app_metadata.providers;
  if (!Array.isArray(linked)) return null;
  const google = linked.includes('google');
  const azure = linked.includes('azure');
  if (google === azure) return null;
  return google ? 'google' : 'azure';
}

/** Bắt đầu đăng nhập hoặc đăng ký bằng Google/Microsoft (F65, BR-TEA-01). */
export async function signInWithOAuth(
  provider: OAuthProvider,
  returnTo?: string,
) {
  const sb = getSupabase();
  if (!sb) {
    throw new Error(tr(aAuth, 'error.supabaseNotConfigured'));
  }
  if (typeof window === 'undefined') {
    throw new Error(tr(aAuth, 'error.supabaseNotConfigured'));
  }

  const callback = new URL('/auth/callback', window.location.origin);
  if (returnTo) callback.searchParams.set('returnTo', returnTo);

  try {
    sessionStorage.setItem(OAUTH_PROVIDER_KEY, provider);
  } catch {
    // Trình duyệt chặn lưu: vẫn đăng nhập được, chỉ không lấy ảnh Microsoft.
  }

  const { data, error } = await sb.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: callback.toString(),
      // Supabase chỉ tự xin `openid` với Microsoft; thiếu `profile` thì Microsoft không gửi họ tên (SCRUM-374).
      // `User.Read` để đọc ảnh đại diện từ Microsoft Graph (microsoft-photo.ts).
      ...(provider === 'azure' ? { scopes: 'email profile User.Read' } : {}),
    },
  });
  if (error) throw error;
  return data;
}

/**
 * Đăng xuất: xóa phiên làm việc trên trình duyệt (BR-TEA-01). Mặc định `global` thu hồi mọi phiên của tài khoản;
 * web truyền `local` để chỉ đăng xuất thiết bị này, còn trang quản trị dùng `local` theo ADR-0009 mục 3.
 */
export async function signOut(scope: 'global' | 'local' = 'global') {
  const sb = getSupabase();
  if (!sb) return;
  await sb.auth.signOut({ scope });
}

/**
 * Gửi email đặt lại mật khẩu (C-05, BR-TEA-01).
 * Tuân thủ NFR-06: Không ghi log mật khẩu hoặc token ra console.
 */
export async function resetPasswordForEmail(
  email: string,
  captchaToken?: string,
) {
  const sb = getSupabase();
  if (!sb) {
    throw new Error(tr(aAuth, 'error.supabaseNotConfigured'));
  }

  const redirectTo =
    typeof window !== 'undefined'
      ? `${window.location.origin}/reset-password`
      : undefined;

  const { data, error } = await sb.auth.resetPasswordForEmail(
    email.trim().toLowerCase(),
    {
      redirectTo,
      captchaToken,
    },
  );

  if (error) throw error;
  return data;
}

/**
 * Cập nhật mật khẩu mới sau khi mở liên kết từ email (C-05 bước 2).
 */
export async function updatePassword(newPassword: string) {
  const sb = getSupabase();
  if (!sb) {
    throw new Error(tr(aAuth, 'error.supabaseNotConfigured'));
  }

  const { data, error } = await sb.auth.updateUser({
    password: newPassword,
  });

  if (error) throw error;
  return data;
}

/**
 * Gửi lại email xác minh tài khoản (C-03).
 */
export async function resendVerificationEmail(
  email: string,
  captchaToken?: string,
) {
  const sb = getSupabase();
  if (!sb) {
    throw new Error(tr(aAuth, 'error.supabaseNotConfigured'));
  }

  const { data, error } = await sb.auth.resend({
    type: 'signup',
    email: email.trim().toLowerCase(),
    options: {
      captchaToken,
      emailRedirectTo:
        typeof window !== 'undefined'
          ? `${window.location.origin}/login`
          : undefined,
    },
  });

  if (error) throw error;
  return data;
}

/** Số chữ số của mã trong email; phải khớp "Email OTP Length" trên Supabase (Authentication → Providers → Email). */
export const EMAIL_OTP_LENGTH = 6;

/**
 * Loại mã email web nhận (`EmailOtpType` của auth-js):
 * `email` cho mã xác minh đăng ký (thay cho `signup` đã cũ), `recovery` cho mã đặt lại mật khẩu.
 */
export type EmailCodeType = Extract<EmailOtpType, 'email' | 'recovery'>;

/** Giữ lại các chữ số người dùng gõ hoặc dán (bỏ khoảng trắng, gạch nối), cắt theo độ dài mã. */
export function cleanEmailCode(input: string): string {
  return input.replace(/\D/g, '').slice(0, EMAIL_OTP_LENGTH);
}

/**
 * Xác nhận mã gửi qua email (C-03, C-05). Đúng mã thì Supabase tạo phiên đăng nhập ngay trên trình duyệt:
 * `email` thì tài khoản đã xác minh và đăng nhập; `recovery` thì có phiên để đặt mật khẩu mới.
 * NFR-06: không ghi mã ra console.
 */
export async function verifyEmailCode(
  email: string,
  code: string,
  type: EmailCodeType,
) {
  const sb = getSupabase();
  if (!sb) {
    throw new Error(tr(aAuth, 'error.supabaseNotConfigured'));
  }

  const { data, error } = await sb.auth.verifyOtp({
    email: email.trim().toLowerCase(),
    token: cleanEmailCode(code),
    type,
  });

  if (error) throw error;
  return data;
}

/**
 * Lấy phiên đăng nhập hiện tại từ trình duyệt.
 */
export async function getSession() {
  const sb = getSupabase();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session;
}

/** Lỗi Supabase Auth (tiếng Anh) sang câu cho người dùng theo ngôn ngữ đang chọn. */
export function authErrorMessage(err: unknown, fallback: string) {
  const msg = err instanceof Error ? err.message.toLowerCase() : '';
  // Tài khoản bị quản trị nền tảng khoá (RB-118): Supabase Auth trả "User is banned".
  if (msg.includes('banned')) return tr(aAuth, 'error.accountSuspended');
  if (msg.includes('email not confirmed'))
    return tr(aAuth, 'error.emailNotConfirmed');
  if (
    msg.includes('invalid login credentials') ||
    msg.includes('invalid_grant')
  )
    return tr(aAuth, 'error.invalidCredentials');
  if (msg.includes('already registered') || msg.includes('user already exists'))
    return tr(aAuth, 'error.alreadyRegistered');
  if (msg.includes('rate limit') || msg.includes('too many'))
    return tr(aAuth, 'error.rateLimited');
  if (msg.includes('password')) return tr(aAuth, 'error.weakPassword');
  if (msg.includes('fetch')) return tr(aAuth, 'error.network');
  return fallback;
}
