import { Module } from '@nestjs/common';
import { PlatformSystemModule } from '../platform-system/platform-system.module';
import { AssignmentsController } from './assignments.controller';
import { AssignmentsPolicy } from './assignments.policy';
import { AssignmentsPrismaRepository } from './assignments.prisma-repository';
import { ASSIGNMENTS_REPOSITORY } from './assignments.repository';
import { AssignmentsService } from './assignments.service';

@Module({
  // PlansService: áp hạn mức gói của tổ chức (F69, RB-117).
  imports: [PlatformSystemModule],
  controllers: [AssignmentsController],
  providers: [
    AssignmentsService,
    AssignmentsPolicy,
    // Repository pattern: service nhận interface qua token; đổi cài đặt chỉ sửa dòng này.
    { provide: ASSIGNMENTS_REPOSITORY, useClass: AssignmentsPrismaRepository },
  ],
  exports: [AssignmentsService],
})
export class AssignmentsModule {}
