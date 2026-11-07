import { Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';
import { NotificationsPolicy } from './notifications.policy';
import { NotificationsPrismaRepository } from './notifications.prisma-repository';
import { NOTIFICATIONS_REPOSITORY } from './notifications.repository';
import { NotificationsService } from './notifications.service';

// ClockService, PrismaService đến từ mô-đun @Global() ở infrastructure. @OnEvent trong service chạy nhờ
// EventEmitterModule.forRoot() ở app.module.ts, không cần import thêm ở đây.
@Module({
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    NotificationsPolicy,
    // Repository pattern: service nhận interface qua token; đổi cài đặt chỉ sửa dòng này.
    {
      provide: NOTIFICATIONS_REPOSITORY,
      useClass: NotificationsPrismaRepository,
    },
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
