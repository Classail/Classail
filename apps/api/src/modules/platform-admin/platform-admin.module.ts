import { Module } from '@nestjs/common';
import { PlatformAdminController } from './platform-admin.controller';
import { PlatformAdminPrismaRepository } from './platform-admin.prisma-repository';
import { PLATFORM_ADMIN_REPOSITORY } from './platform-admin.repository';
import { PlatformAdminService } from './platform-admin.service';

// Quản trị nền tảng (F52, RB-98): hàng chờ duyệt, hàng báo cáo vi phạm, ẩn và bỏ ẩn quiz công khai.
@Module({
  controllers: [PlatformAdminController],
  providers: [
    PlatformAdminService,
    // Repository pattern: service nhận interface qua token; đổi cài đặt chỉ sửa dòng này.
    {
      provide: PLATFORM_ADMIN_REPOSITORY,
      useClass: PlatformAdminPrismaRepository,
    },
  ],
})
export class PlatformAdminModule {}
