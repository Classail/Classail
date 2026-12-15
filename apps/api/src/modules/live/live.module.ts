import { Module } from '@nestjs/common';
import { PlatformSystemModule } from '../platform-system/platform-system.module';
import {
  SupabaseJwtGuard,
  VERIFIED_SESSION_ACTIVATION,
} from '../../common/auth/supabase-jwt.guard';
import { OrganizationsModule } from '../organizations/organizations.module';
import { OrganizationsService } from '../organizations/organizations.service';
import { LiveRosterController } from './live-roster.controller';
import { LiveRosterService } from './live-roster.service';
import { LiveController } from './live.controller';
import { LiveGateway } from './live.gateway';
import { LivePolicy } from './live.policy';
import { LivePrismaRepository } from './live.prisma-repository';
import { LIVE_REPOSITORY } from './live.repository';
import { LiveService } from './live.service';

// EventEmitter2 (EventEmitterModule.forRoot), ClockService và PrismaService đến từ module toàn cục ở app.module.ts.
@Module({
  // PlansService: áp hạn mức gói của tổ chức (F69, RB-117). OrganizationsService: guard của gateway kích hoạt lời mời
  // của phiên Google/Microsoft (F65, RB-133).
  imports: [PlatformSystemModule, OrganizationsModule],
  controllers: [LiveController, LiveRosterController],
  providers: [
    LiveService,
    LiveRosterService,
    LivePolicy,
    // Repository pattern: service nhận interface qua token; đổi cài đặt chỉ sửa dòng này.
    { provide: LIVE_REPOSITORY, useClass: LivePrismaRepository },
    // Socket.IO (ADR-0003): nghe EVENTS.liveChanged; bắt tay xác thực JWT giống guard của REST.
    LiveGateway,
    SupabaseJwtGuard,
    { provide: VERIFIED_SESSION_ACTIVATION, useExisting: OrganizationsService },
  ],
  // reports (bảng xếp hạng) dùng lại service.
  exports: [LiveService],
})
export class LiveModule {}
