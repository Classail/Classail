import { Test } from '@nestjs/testing';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { SupabaseAdminService } from '../../infrastructure/supabase/supabase-admin.service';
import { HealthService } from './health.service';

// Mẫu viết unit test: thay hạ tầng bằng đối tượng giả qua useValue, không cần database thật.
async function setup(prisma: Partial<PrismaService>) {
  const moduleRef = await Test.createTestingModule({
    providers: [
      HealthService,
      { provide: PrismaService, useValue: prisma },
      { provide: SupabaseAdminService, useValue: { isConfigured: false } },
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
});
