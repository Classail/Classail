import { Module } from '@nestjs/common';
import { AssignmentsController } from './assignments.controller';
import { AssignmentsPolicy } from './assignments.policy';
import { AssignmentsPrismaRepository } from './assignments.prisma-repository';
import { ASSIGNMENTS_REPOSITORY } from './assignments.repository';
import { AssignmentsService } from './assignments.service';

@Module({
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
