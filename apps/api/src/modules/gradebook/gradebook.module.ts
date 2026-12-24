import { Module } from '@nestjs/common';
import { PlatformSystemModule } from '../platform-system/platform-system.module';
import { GradebookController } from './gradebook.controller';
import { GradebookPrismaRepository } from './gradebook.prisma-repository';
import { GRADEBOOK_REPOSITORY } from './gradebook.repository';
import { GradebookService } from './gradebook.service';

@Module({
  imports: [PlatformSystemModule],
  controllers: [GradebookController],
  providers: [
    GradebookService,
    { provide: GRADEBOOK_REPOSITORY, useClass: GradebookPrismaRepository },
  ],
})
export class GradebookModule {}
