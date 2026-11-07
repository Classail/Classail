import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { SupabaseAdminService } from '../../infrastructure/supabase/supabase-admin.service';

export interface HealthView {
  status: 'ok';
  /** up: truy vấn được. down: có DATABASE_URL nhưng không kết nối được. not_configured: chưa điền. */
  database: 'up' | 'down' | 'not_configured';
  supabaseAdmin: 'configured' | 'not_configured';
}

/** Mô-đun mẫu đã làm xong: controller gọi service, service gọi hạ tầng, không có nghiệp vụ. */
@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly supabase: SupabaseAdminService,
  ) {}

  async check(): Promise<HealthView> {
    const database = !this.prisma.isConfigured
      ? 'not_configured'
      : (await this.prisma.ping())
        ? 'up'
        : 'down';
    return {
      status: 'ok',
      database,
      supabaseAdmin: this.supabase.isConfigured
        ? 'configured'
        : 'not_configured',
    };
  }
}
