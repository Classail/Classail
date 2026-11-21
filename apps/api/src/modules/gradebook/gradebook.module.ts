import { Module } from '@nestjs/common';
import { GradebookController } from './gradebook.controller';
import { GradebookPrismaRepository } from './gradebook.prisma-repository';
import { GRADEBOOK_REPOSITORY } from './gradebook.repository';
import { GradebookService } from './gradebook.service';

@Module({
  controllers: [GradebookController],
  providers: [
    GradebookService,
    { provide: GRADEBOOK_REPOSITORY, useClass: GradebookPrismaRepository },
  ],
})
export class GradebookModule {}
