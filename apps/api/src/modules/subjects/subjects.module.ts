import { Module } from '@nestjs/common';
import { PlatformSystemModule } from '../platform-system/platform-system.module';
import { SubjectsController } from './subjects.controller';
import { SubjectsPolicy } from './subjects.policy';
import { SubjectsPrismaRepository } from './subjects.prisma-repository';
import { SUBJECTS_REPOSITORY } from './subjects.repository';
import { SubjectsService } from './subjects.service';

@Module({
  imports: [PlatformSystemModule],
  controllers: [SubjectsController],
  providers: [
    SubjectsService,
    SubjectsPolicy,
    { provide: SUBJECTS_REPOSITORY, useClass: SubjectsPrismaRepository },
  ],
})
export class SubjectsModule {}
