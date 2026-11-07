import { Module } from '@nestjs/common';
import { LiveController } from './live.controller';
import { LivePolicy } from './live.policy';
import { LivePrismaRepository } from './live.prisma-repository';
import { LIVE_REPOSITORY } from './live.repository';
import { LiveService } from './live.service';

// EventEmitter2 (EventEmitterModule.forRoot), ClockService và PrismaService đến từ module toàn cục ở app.module.ts.
@Module({
  controllers: [LiveController],
  providers: [
    LiveService,
    LivePolicy,
    // Repository pattern: service nhận interface qua token; đổi cài đặt chỉ sửa dòng này.
    { provide: LIVE_REPOSITORY, useClass: LivePrismaRepository },
  ],
  // reports (bảng xếp hạng) và Gateway (thêm sau) dùng lại service.
  exports: [LiveService],
})
export class LiveModule {}
