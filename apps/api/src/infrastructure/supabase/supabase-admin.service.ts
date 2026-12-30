import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Env } from '../../config/env.validation';
import { AppError } from '../../common/errors/app-error';

export interface CreateAuthUserInput {
  email: string;
  name: string;
  /** Bỏ trống khi mời người chưa có tài khoản (TH2): họ đặt mật khẩu lúc kích hoạt. */
  password?: string;
  /** true: coi như đã xác minh email (người được mời, dữ liệu mẫu). */
  emailConfirmed: boolean;
  /** Thêm vào user_metadata, ví dụ đánh dấu tài khoản tạo từ LMS (tích hợp LTI, F95). */
  metadata?: Record<string, string>;
}

export type StorageError = { message: string } | null;

/** Thời gian cấm đăng nhập khi khoá tài khoản: 876000 giờ (khoảng 100 năm), gỡ bằng `none` khi mở khoá. */
const BAN_FOREVER = '876000h';

export interface ActivationEmailInput {
  email: string;
  /** Trang kích hoạt của web kèm token (hạn 7 ngày, RB-57); mẫu email trên Supabase dẫn thẳng tới `{{ .RedirectTo }}`. */
  redirectTo: string;
  orgName: string;
  invitedByName: string;
}

/** Kênh Supabase đã dùng để gửi email kích hoạt. */
export type ActivationChannel = 'invite' | 'magiclink';

/**
 * Phần của kho tệp mà API dùng (đặt kiểu riêng để không lộ kiểu nội bộ của thư viện). Supabase Storage và
 * R2StorageService (Cloudflare R2) cùng trả kiểu này.
 */
export interface StorageBucket {
  upload(
    path: string,
    body: Buffer,
    options: { contentType: string; upsert: boolean },
  ): Promise<{ error: StorageError }>;
  createSignedUrl(
    path: string,
    expiresIn: number,
  ): Promise<{ data: { signedUrl: string } | null; error: StorageError }>;
  /** Ký nhiều đường dẫn trong một lượt gọi (danh sách quiz có ảnh bìa). */
  createSignedUrls(
    paths: string[],
    expiresIn: number,
  ): Promise<{
    data: Array<{
      path: string | null;
      signedUrl: string;
      error: string | null;
    }> | null;
    error: StorageError;
  }>;
  /** Chép một tệp trong cùng bucket (nhân bản quiz dùng lại ảnh bìa). */
  copy(
    fromPath: string,
    toPath: string,
  ): Promise<{ data: { path: string } | null; error: StorageError }>;
  remove(paths: string[]): Promise<{ error: StorageError }>;
  download(path: string): Promise<{ data: Blob | null; error: StorageError }>;
}

/**
 * Adapter bọc Supabase Admin API (dùng secret key). Chỉ dùng ở máy chủ cho việc frontend không làm được:
 * tạo tài khoản khi mời TH2, gửi email kích hoạt (RB-95), đặt mật khẩu khi kích hoạt, tạo tài khoản mẫu khi seed.
 * Tạo người dùng Auth sẽ kích hoạt trigger tạo dòng public.accounts (docs/backend/supabase.md mục 5).
 */
@Injectable()
export class SupabaseAdminService {
  private client: SupabaseClient | null = null;

  constructor(private readonly config: ConfigService<Env, true>) {}

  get isConfigured(): boolean {
    return Boolean(
      this.config.get('SUPABASE_URL', { infer: true }) &&
      this.config.get('SUPABASE_SECRET_KEY', { infer: true }),
    );
  }

  private get supabase(): SupabaseClient {
    if (!this.client) {
      const url = this.config.get('SUPABASE_URL', { infer: true });
      const key = this.config.get('SUPABASE_SECRET_KEY', { infer: true });
      if (!url || !key)
        throw new AppError(
          'AUTH_NOT_CONFIGURED',
          'Thiếu SUPABASE_URL hoặc SUPABASE_SECRET_KEY trong apps/api/.env.',
        );
      this.client = createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
    }
    return this.client;
  }

  private get admin() {
    return this.supabase.auth.admin;
  }

  /** Một bucket Supabase Storage, đọc ghi bằng secret key (bỏ qua RLS). Dùng cho ảnh phiếu (RB-53). */
  bucket(name: string): StorageBucket {
    return this.supabase.storage.from(name) as unknown as StorageBucket;
  }

  /**
   * Địa chỉ tệp trong bucket riêng tư, không có chữ ký nên không mở được; trùng phần trước `?` của URL ký. Tính tại
   * chỗ, không gọi mạng.
   */
  unsignedUrl(bucket: string, path: string): string {
    const { data } = this.supabase.storage.from(bucket).getPublicUrl(path);
    return data.publicUrl.replace('/object/public/', '/object/sign/');
  }

  /** Trả id người dùng Auth (trùng accounts.id). */
  async createUser(input: CreateAuthUserInput): Promise<string> {
    const { data, error } = await this.admin.createUser({
      email: input.email,
      password: input.password,
      email_confirm: input.emailConfirmed,
      user_metadata: { ...input.metadata, name: input.name },
    });
    if (error || !data.user)
      throw new Error(`Supabase createUser: ${error?.message}`);
    return data.user.id;
  }

  /**
   * Tích hợp LTI (F95): sinh link đăng nhập một lần cho người dùng đã có (không gửi email), trả `hashed_token` để
   * web gọi `verifyOtp({ token_hash, type: 'email' })`. Chỉ gọi cho email đã có tài khoản: với email lạ Supabase tự tạo
   * người dùng (docs/research/lti-moodle.md mục 10.2).
   */
  async magicLinkTokenHash(email: string): Promise<string> {
    const { data, error } = await this.admin.generateLink({
      type: 'magiclink',
      email,
    });
    const hash = data?.properties?.hashed_token;
    if (error || !hash)
      throw new Error(
        `Supabase generateLink: ${error?.message ?? 'không có hashed_token'}`,
      );
    return hash;
  }

  /**
   * Gửi email kích hoạt bằng Supabase Auth (RB-95): mẫu "Invite user" với redirectTo là trang kích hoạt của web.
   * Supabase chỉ mời lại được tài khoản chưa xác minh; tài khoản đã xác minh mà chưa kích hoạt (tạo trước khi
   * chuyển email sang Supabase) thì gửi mẫu "Magic link" cùng redirectTo. API không tự gửi email.
   */
  async sendActivationEmail(
    input: ActivationEmailInput,
  ): Promise<ActivationChannel> {
    const { error } = await this.admin.inviteUserByEmail(input.email, {
      redirectTo: input.redirectTo,
      data: { org_name: input.orgName, invited_by: input.invitedByName },
    });
    if (!error) return 'invite';
    const exists =
      (error as { code?: string }).code === 'email_exists' ||
      /already been registered/i.test(error.message);
    if (!exists)
      throw new Error(`Supabase inviteUserByEmail: ${error.message}`);
    const otp = await this.supabase.auth.signInWithOtp({
      email: input.email,
      options: { shouldCreateUser: false, emailRedirectTo: input.redirectTo },
    });
    if (otp.error)
      throw new Error(`Supabase signInWithOtp: ${otp.error.message}`);
    return 'magiclink';
  }

  async setPassword(userId: string, password: string): Promise<void> {
    const { error } = await this.admin.updateUserById(userId, {
      password,
      email_confirm: true,
    });
    if (error) throw new Error(`Supabase updateUserById: ${error.message}`);
  }

  /**
   * Xoá người dùng Auth khi xoá tài khoản (RB-63). Dòng accounts không có khoá ngoại tới auth.users nên không bị xoá theo.
   * Người dùng Auth không còn (đã xoá ở lần gọi trước, tài khoản mẫu không có dòng auth.users) coi như đã xoá, để xoá
   * tài khoản gọi lại được tới khi ẩn danh xong.
   */
  async deleteUser(userId: string): Promise<void> {
    const { error } = await this.admin.deleteUser(userId);
    if (!error) return;
    const { status, code } = error as { status?: number; code?: string };
    if (status === 404 || code === 'user_not_found') return;
    throw new Error(`Supabase deleteUser: ${error.message}`);
  }

  /**
   * Cấm hoặc bỏ cấm đăng nhập ở Supabase Auth khi quản trị nền tảng khoá, mở khoá tài khoản (RB-118). Cấm bằng
   * `ban_duration` 876000 giờ (khoảng 100 năm, coi như vĩnh viễn tới khi mở khoá); bỏ cấm bằng `none`. Lỗi thì ném Error
   * để nơi gọi ghi log.
   */
  async setBanned(userId: string, banned: boolean): Promise<void> {
    const { error } = await this.admin.updateUserById(userId, {
      ban_duration: banned ? BAN_FOREVER : 'none',
    });
    if (error) throw new Error(`Supabase updateUserById: ${error.message}`);
  }

  /**
   * Lần đăng nhập gần nhất (auth.users.last_sign_in_at) để tra cứu tài khoản (RB-118); null khi chưa đăng nhập.
   * Lỗi thì ném Error để nơi gọi đổi thành null.
   */
  async lastSignInAt(userId: string): Promise<Date | null> {
    const { data, error } = await this.admin.getUserById(userId);
    if (error) throw new Error(`Supabase getUserById: ${error.message}`);
    const at = data.user?.last_sign_in_at;
    return at ? new Date(at) : null;
  }

  /**
   * Phần của người dùng Auth cần cho GET /me: email đã xác minh và địa chỉ ảnh hồ sơ Google. Ảnh đọc từ danh tính
   * Google (`identities`, chỉ Supabase Auth ghi), không đọc `user_metadata` vì người dùng tự sửa được trường đó.
   */
  async loginProfile(
    userId: string,
  ): Promise<{ emailConfirmed: boolean; googleAvatarUrl: string | null }> {
    const { data, error } = await this.admin.getUserById(userId);
    if (error) throw new Error(`Supabase getUserById: ${error.message}`);
    const google = data.user?.identities?.find((i) => i.provider === 'google');
    const url =
      google?.identity_data?.['avatar_url'] ??
      google?.identity_data?.['picture'];
    return {
      emailConfirmed: Boolean(data.user?.email_confirmed_at),
      googleAvatarUrl: typeof url === 'string' && url ? url : null,
    };
  }

  async isEmailConfirmed(userId: string): Promise<boolean> {
    const { data, error } = await this.admin.getUserById(userId);
    if (error) throw new Error(`Supabase getUserById: ${error.message}`);
    return Boolean(data.user?.email_confirmed_at);
  }
}
