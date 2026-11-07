import { Module } from '@nestjs/common';
import { ClassesController } from './classes.controller';
import { ClassesPolicy } from './classes.policy';
import { ClassesPrismaRepository } from './classes.prisma-repository';
import { CLASSES_REPOSITORY } from './classes.repository';
import { ClassesService } from './classes.service';

@Module({
  controllers: [ClassesController],
  providers: [
    ClassesService,
    ClassesPolicy,
    // Repository pattern: service nhận interface qua token; đổi cài đặt chỉ sửa dòng này.
    { provide: CLASSES_REPOSITORY, useClass: ClassesPrismaRepository },
  ],
  exports: [ClassesService],
})
export class ClassesModule {}
