import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { tr } from './i18n/core';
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

/**
 * Đăng xuất: xóa phiên làm việc trên trình duyệt (BR-TEA-01).
 */
export async function signOut() {
  const sb = getSupabase();
  if (!sb) return;
  await sb.auth.signOut();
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

/**
 * Lấy phiên đăng nhập hiện tại từ trình duyệt.
 */
export async function getSession() {
  const sb = getSupabase();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session;
}
