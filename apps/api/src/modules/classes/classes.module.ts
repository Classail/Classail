import { Module } from '@nestjs/common';
import { PlatformSystemModule } from '../platform-system/platform-system.module';
import { AvatarImageStore } from '../accounts/avatar.image-store';
import { ClassesController } from './classes.controller';
import { ClassesPolicy } from './classes.policy';
import { ClassesPrismaRepository } from './classes.prisma-repository';
import { CLASSES_REPOSITORY } from './classes.repository';
import { ClassesService } from './classes.service';

@Module({
  // PlansService: áp hạn mức gói của tổ chức (F69, RB-117).
  imports: [PlatformSystemModule],
  controllers: [ClassesController],
  providers: [
    ClassesService,
    // Ảnh đại diện (RB-150): đọc cùng kho `avatars` với mô-đun accounts.
    AvatarImageStore,
    ClassesPolicy,
    // Repository pattern: service nhận interface qua token; đổi cài đặt chỉ sửa dòng này.
    { provide: CLASSES_REPOSITORY, useClass: ClassesPrismaRepository },
  ],
  exports: [ClassesService],
})
export class ClassesModule {}
