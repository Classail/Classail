import { Module } from '@nestjs/common';
import { SubjectsController } from './subjects.controller';
import { SubjectsPolicy } from './subjects.policy';
import { SubjectsPrismaRepository } from './subjects.prisma-repository';
import { SUBJECTS_REPOSITORY } from './subjects.repository';
import { SubjectsService } from './subjects.service';

@Module({
  controllers: [SubjectsController],
  providers: [
    SubjectsService,
    SubjectsPolicy,
    { provide: SUBJECTS_REPOSITORY, useClass: SubjectsPrismaRepository },
  ],
})
export class SubjectsModule {}
