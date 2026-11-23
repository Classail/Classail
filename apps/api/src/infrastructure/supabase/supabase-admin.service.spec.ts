import type { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.validation';
import { SupabaseAdminService } from './supabase-admin.service';

/** Gửi email kích hoạt qua Supabase Auth (RB-95): Invite user, tài khoản đã xác minh thì Magic link. */
describe('SupabaseAdminService.sendActivationEmail', () => {
  const input = {
    email: 'sv1@hcmus.edu.vn',
    redirectTo: 'https://aquora.test/activate/token-1',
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
