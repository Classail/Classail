import { Module } from '@nestjs/common';
import { PlatformSystemModule } from '../platform-system/platform-system.module';
import { AvatarImageStore } from '../accounts/avatar.image-store';
import { GradebookController } from './gradebook.controller';
import { GradebookPrismaRepository } from './gradebook.prisma-repository';
import { GRADEBOOK_REPOSITORY } from './gradebook.repository';
import { GradebookService } from './gradebook.service';

@Module({
  imports: [PlatformSystemModule],
  controllers: [GradebookController],
  providers: [
    GradebookService,
    // Ảnh đại diện (RB-150): đọc cùng kho `avatars` với mô-đun accounts.
    AvatarImageStore,
    { provide: GRADEBOOK_REPOSITORY, useClass: GradebookPrismaRepository },
  ],
})
export class GradebookModule {}
