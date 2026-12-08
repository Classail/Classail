import { Module } from '@nestjs/common';
import { PlatformSystemModule } from '../platform-system/platform-system.module';
import { SupabaseJwtGuard } from '../../common/auth/supabase-jwt.guard';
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
  // PlansService: áp hạn mức gói của tổ chức (F69, RB-117).
  imports: [PlatformSystemModule],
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
  ],
  // reports (bảng xếp hạng) dùng lại service.
  exports: [LiveService],
})
export class LiveModule {}
