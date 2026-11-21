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
}

type StorageError = { message: string } | null;

/** Phần của Supabase Storage mà API dùng (đặt kiểu riêng để không lộ kiểu nội bộ của thư viện). */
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
  remove(paths: string[]): Promise<{ error: StorageError }>;
  download(path: string): Promise<{ data: Blob | null; error: StorageError }>;
}

/**
 * Adapter bọc Supabase Admin API (dùng secret key). Chỉ dùng ở máy chủ cho việc frontend không làm được:
 * tạo tài khoản khi mời TH2, đặt mật khẩu khi kích hoạt, tạo tài khoản mẫu khi seed.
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

  /** Trả id người dùng Auth (trùng accounts.id). */
  async createUser(input: CreateAuthUserInput): Promise<string> {
    const { data, error } = await this.admin.createUser({
      email: input.email,
      password: input.password,
      email_confirm: input.emailConfirmed,
      user_metadata: { name: input.name },
    });
    if (error || !data.user)
      throw new Error(`Supabase createUser: ${error?.message}`);
    return data.user.id;
  }

  async setPassword(userId: string, password: string): Promise<void> {
    const { error } = await this.admin.updateUserById(userId, {
      password,
      email_confirm: true,
    });
    if (error) throw new Error(`Supabase updateUserById: ${error.message}`);
  }

  /** Xoá người dùng Auth khi xoá tài khoản (RB-63). Dòng accounts không có khoá ngoại tới auth.users nên không bị xoá theo. */
  async deleteUser(userId: string): Promise<void> {
    const { error } = await this.admin.deleteUser(userId);
    if (error) throw new Error(`Supabase deleteUser: ${error.message}`);
  }

  async isEmailConfirmed(userId: string): Promise<boolean> {
    const { data, error } = await this.admin.getUserById(userId);
    if (error) throw new Error(`Supabase getUserById: ${error.message}`);
    return Boolean(data.user?.email_confirmed_at);
  }
}
