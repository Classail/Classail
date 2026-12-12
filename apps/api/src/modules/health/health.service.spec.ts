import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { SupabaseAdminService } from '../../infrastructure/supabase/supabase-admin.service';
import { HealthService } from './health.service';

// Mẫu viết unit test: thay hạ tầng bằng đối tượng giả qua useValue, không cần database thật.
async function setup(
  prisma: Partial<PrismaService>,
  env: Record<string, string> = {},
) {
  const moduleRef = await Test.createTestingModule({
    providers: [
      HealthService,
      { provide: PrismaService, useValue: prisma },
      { provide: SupabaseAdminService, useValue: { isConfigured: false } },
      { provide: ConfigService, useValue: { get: (key: string) => env[key] } },
    ],
  }).compile();
  return moduleRef.get(HealthService);
}

describe('HealthService', () => {
  it('báo not_configured khi chưa có DATABASE_URL', async () => {
    const service = await setup({ isConfigured: false });
    await expect(service.check()).resolves.toMatchObject({
      database: 'not_configured',
    });
  });

  it('báo up khi truy vấn được database', async () => {
    const service = await setup({
      isConfigured: true,
      ping: jest.fn().mockResolvedValue(true),
    });
    await expect(service.check()).resolves.toMatchObject({ database: 'up' });
  });

  it('báo down khi không kết nối được', async () => {
    const service = await setup({
      isConfigured: true,
      ping: jest.fn().mockResolvedValue(false),
    });
    await expect(service.check()).resolves.toMatchObject({ database: 'down' });
  });

  it('trả commit của image (GIT_COMMIT), ưu tiên hơn RENDER_GIT_COMMIT', async () => {
    const sha = 'a'.repeat(40);
    const service = await setup(
      { isConfigured: false },
      { GIT_COMMIT: sha, RENDER_GIT_COMMIT: 'b'.repeat(40) },
    );
    await expect(service.check()).resolves.toMatchObject({ commit: sha });
  });

  it('không có GIT_COMMIT thì dùng RENDER_GIT_COMMIT; chạy máy cá nhân thì commit null', async () => {
    const sha = 'c'.repeat(40);
    await expect(
      (
        await setup({ isConfigured: false }, { RENDER_GIT_COMMIT: sha })
      ).check(),
    ).resolves.toMatchObject({ commit: sha });
    await expect(
      (await setup({ isConfigured: false })).check(),
    ).resolves.toMatchObject({ commit: null });
  });
});
