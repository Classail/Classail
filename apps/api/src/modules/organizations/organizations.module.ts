import { Module } from '@nestjs/common';
import { PlatformSystemModule } from '../platform-system/platform-system.module';
import { OrganizationsController } from './organizations.controller';
import { OrganizationsPolicy } from './organizations.policy';
import { OrganizationsPrismaRepository } from './organizations.prisma-repository';
import { ORGANIZATIONS_REPOSITORY } from './organizations.repository';
import { OrganizationsService } from './organizations.service';

// ClockService, SupabaseAdminService, ConfigService và EventEmitter2 đến từ mô-đun toàn cục ở app.module.ts.
@Module({
  // PlansService: áp hạn mức gói của tổ chức (F69, RB-117).
  imports: [PlatformSystemModule],
  controllers: [OrganizationsController],
  providers: [
    OrganizationsService,
    OrganizationsPolicy,
    // Repository pattern: service nhận interface qua token; đổi cài đặt chỉ sửa dòng này.
    {
      provide: ORGANIZATIONS_REPOSITORY,
      useClass: OrganizationsPrismaRepository,
    },
  ],
  exports: [OrganizationsService],
})
export class OrganizationsModule {}
