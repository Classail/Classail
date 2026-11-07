import { Module } from '@nestjs/common';
import { ReportsController } from './reports.controller';
import { ReportsPolicy } from './reports.policy';
import { ReportsPrismaRepository } from './reports.prisma-repository';
import { REPORTS_REPOSITORY } from './reports.repository';
import { ReportsService } from './reports.service';

@Module({
  controllers: [ReportsController],
  providers: [
    ReportsService,
    ReportsPolicy,
    // Repository pattern: service nhận interface qua token; đổi cài đặt chỉ sửa dòng này.
    { provide: REPORTS_REPOSITORY, useClass: ReportsPrismaRepository },
  ],
  exports: [ReportsService],
})
export class ReportsModule {}
