import { Module } from '@nestjs/common';
import { PlatformSystemModule } from '../platform-system/platform-system.module';
import { AccountsController } from './accounts.controller';
import { AccountsPolicy } from './accounts.policy';
import { AccountsPrismaRepository } from './accounts.prisma-repository';
import { ACCOUNTS_REPOSITORY } from './accounts.repository';
import { AccountsService } from './accounts.service';
import { AvatarImageStore } from './avatar.image-store';
import { GoogleAvatarSource } from './google-avatar.source';

// ClockService, PrismaService, SupabaseAdminService đến từ mô-đun @Global() ở infrastructure, không cần import.
@Module({
  imports: [PlatformSystemModule],
  controllers: [AccountsController],
  providers: [
    AccountsService,
    AccountsPolicy,
    // Ảnh đại diện (RB-151): R2 khi có đủ biến R2, không thì bucket riêng tư `avatars` của Supabase (ADR-0012).
    AvatarImageStore,
    GoogleAvatarSource,
    // Repository pattern: service nhận interface qua token; đổi cài đặt chỉ sửa dòng này.
    { provide: ACCOUNTS_REPOSITORY, useClass: AccountsPrismaRepository },
  ],
  exports: [AccountsService],
})
export class AccountsModule {}
