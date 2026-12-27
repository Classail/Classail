import type { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.validation';
import { SupabaseAdminService } from './supabase-admin.service';

/** Gửi email kích hoạt qua Supabase Auth (RB-95): Invite user, tài khoản đã xác minh thì Magic link. */
describe('SupabaseAdminService.sendActivationEmail', () => {
  const input = {
    email: 'sv1@hcmus.edu.vn',
    redirectTo: 'https://classail.test/activate/token-1',
    orgName: 'Trường Đại học Khoa học Tự nhiên',
    invitedByName: 'Nguyễn Thu Hà',
  };

  function setup(inviteError: { message: string; code?: string } | null) {
    const inviteUserByEmail = jest
      .fn()
      .mockResolvedValue({ data: {}, error: inviteError });
    const signInWithOtp = jest
      .fn()
      .mockResolvedValue({ data: {}, error: null });
    const service = new SupabaseAdminService({
      get: () => 'x',
    } as unknown as ConfigService<Env, true>);
    (service as unknown as { client: unknown }).client = {
      auth: { admin: { inviteUserByEmail }, signInWithOtp },
    };
    return { service, inviteUserByEmail, signInWithOtp };
  }

  it('mời bằng mẫu Invite user với redirectTo là trang kích hoạt của web', async () => {
    const { service, inviteUserByEmail, signInWithOtp } = setup(null);
    await expect(service.sendActivationEmail(input)).resolves.toBe('invite');
    expect(inviteUserByEmail).toHaveBeenCalledWith('sv1@hcmus.edu.vn', {
      redirectTo: input.redirectTo,
      data: { org_name: input.orgName, invited_by: input.invitedByName },
    });
    expect(signInWithOtp).not.toHaveBeenCalled();
  });

  it('tài khoản đã xác minh (email_exists) thì gửi magic link, không tạo tài khoản mới', async () => {
    const { service, signInWithOtp } = setup({
      message: 'A user with this email address has already been registered',
      code: 'email_exists',
    });
    await expect(service.sendActivationEmail(input)).resolves.toBe('magiclink');
    expect(signInWithOtp).toHaveBeenCalledWith({
      email: 'sv1@hcmus.edu.vn',
      options: { shouldCreateUser: false, emailRedirectTo: input.redirectTo },
    });
  });

  it('lỗi khác (vượt giới hạn gửi) thì ném lỗi để nơi gọi ghi log', async () => {
    const { service, signInWithOtp } = setup({
      message: 'email rate limit exceeded',
      code: 'over_email_send_rate_limit',
    });
    await expect(service.sendActivationEmail(input)).rejects.toThrow(
      /rate limit/,
    );
    expect(signInWithOtp).not.toHaveBeenCalled();
  });
});

/** Khoá, mở khoá tài khoản và lần đăng nhập gần nhất (F70, RB-118). */
describe('SupabaseAdminService cấm đăng nhập, lần đăng nhập gần nhất', () => {
  const userId = '0a000000-0000-4000-8000-000000000001';

  function setup(admin: Record<string, jest.Mock>) {
    const service = new SupabaseAdminService({
      get: () => 'x',
    } as unknown as ConfigService<Env, true>);
    (service as unknown as { client: unknown }).client = {
      auth: { admin },
    };
    return service;
  }

  it('khoá thì đặt ban_duration rất dài, mở khoá thì none', async () => {
    const updateUserById = jest
      .fn()
      .mockResolvedValue({ data: { user: {} }, error: null });
    const service = setup({ updateUserById });
    await service.setBanned(userId, true);
    await service.setBanned(userId, false);
    expect(updateUserById).toHaveBeenNthCalledWith(1, userId, {
      ban_duration: '876000h',
    });
    expect(updateUserById).toHaveBeenNthCalledWith(2, userId, {
      ban_duration: 'none',
    });
  });

  it('xoá người dùng Auth không còn thì coi như đã xoá, lỗi khác thì ném', async () => {
    const notFound = jest.fn().mockResolvedValue({
      data: null,
      error: { message: 'User not found', status: 404, code: 'user_not_found' },
    });
    await expect(
      setup({ deleteUser: notFound }).deleteUser(userId),
    ).resolves.toBeUndefined();
    const down = jest.fn().mockResolvedValue({
      data: null,
      error: { message: 'down', status: 500 },
    });
    await expect(
      setup({ deleteUser: down }).deleteUser(userId),
    ).rejects.toThrow(/down/);
  });

  it('Supabase lỗi khi cấm thì ném lỗi để nơi gọi ghi log', async () => {
    const updateUserById = jest
      .fn()
      .mockResolvedValue({ data: { user: null }, error: { message: 'down' } });
    await expect(
      setup({ updateUserById }).setBanned(userId, true),
    ).rejects.toThrow(/down/);
  });

  it('đọc last_sign_in_at; chưa đăng nhập thì null; lỗi thì ném', async () => {
    const getUserById = jest
      .fn()
      .mockResolvedValueOnce({
        data: { user: { last_sign_in_at: '2026-12-01T02:00:00.000Z' } },
        error: null,
      })
      .mockResolvedValueOnce({ data: { user: {} }, error: null })
      .mockResolvedValueOnce({
        data: { user: null },
        error: { message: 'User not found' },
      });
    const service = setup({ getUserById });
    await expect(service.lastSignInAt(userId)).resolves.toEqual(
      new Date('2026-12-01T02:00:00.000Z'),
    );
    await expect(service.lastSignInAt(userId)).resolves.toBeNull();
    await expect(service.lastSignInAt(userId)).rejects.toThrow(/not found/);
  });
});

/** Phần Auth của GET /me: email đã xác minh, ảnh hồ sơ Google (RB-151). */
describe('SupabaseAdminService.loginProfile', () => {
  const PHOTO = 'https://lh3.googleusercontent.com/a/ACg8ocK=s96-c';
  const profileOf = (user: Record<string, unknown>) => {
    const service = new SupabaseAdminService({
      get: () => 'x',
    } as unknown as ConfigService<Env, true>);
    (service as unknown as { client: unknown }).client = {
      auth: {
        admin: {
          getUserById: jest.fn().mockResolvedValue({ data: { user } }),
        },
      },
    };
    return service.loginProfile('0a000000-0000-4000-8000-000000000001');
  };

  it('lấy ảnh từ danh tính Google', async () => {
    await expect(
      profileOf({
        email_confirmed_at: '2026-12-27T00:00:00Z',
        identities: [
          { provider: 'email', identity_data: {} },
          { provider: 'google', identity_data: { avatar_url: PHOTO } },
        ],
      }),
    ).resolves.toEqual({ emailConfirmed: true, googleAvatarUrl: PHOTO });
  });

  it('không lấy ảnh từ user_metadata hay danh tính khác', async () => {
    await expect(
      profileOf({
        email_confirmed_at: null,
        user_metadata: { avatar_url: PHOTO },
        identities: [
          { provider: 'azure', identity_data: { avatar_url: PHOTO } },
        ],
      }),
    ).resolves.toEqual({ emailConfirmed: false, googleAvatarUrl: null });
  });
});
