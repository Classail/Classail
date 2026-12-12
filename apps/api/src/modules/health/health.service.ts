import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.validation';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { SupabaseAdminService } from '../../infrastructure/supabase/supabase-admin.service';

export interface HealthView {
  status: 'ok';
  /** up: truy vấn được. down: có DATABASE_URL nhưng không kết nối được. not_configured: chưa điền. */
  database: 'up' | 'down' | 'not_configured';
  supabaseAdmin: 'configured' | 'not_configured';
  /**
   * Commit đang chạy (đủ 40 ký tự): GIT_COMMIT ghi trong image, không có thì RENDER_GIT_COMMIT; chạy máy cá nhân thì
   * null. Workflow deploy-staging, deploy-production chờ tới khi giá trị này đúng commit vừa deploy (F82).
   */
  commit: string | null;
}

/** Mô-đun mẫu đã làm xong: controller gọi service, service gọi hạ tầng, không có nghiệp vụ. */
@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly supabase: SupabaseAdminService,
    private readonly config: ConfigService<Env, true>,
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
      commit:
        this.config.get('GIT_COMMIT', { infer: true }) ??
        this.config.get('RENDER_GIT_COMMIT', { infer: true }) ??
        null,
    };
  }
}
