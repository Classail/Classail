import { Module } from '@nestjs/common';
import { PlatformSystemModule } from '../platform-system/platform-system.module';
import { ExamRoomsController } from './exam-rooms.controller';
import { EXAM_SEATING_PDF, PdfLibExamSeatingRenderer } from './exam-rooms.pdf';
import { ExamRoomsPolicy } from './exam-rooms.policy';
import { ExamRoomsPrismaRepository } from './exam-rooms.prisma-repository';
import { EXAM_ROOMS_REPOSITORY } from './exam-rooms.repository';
import { ExamRoomsService } from './exam-rooms.service';

// Sơ đồ phòng thi và buổi thi (E14, F45 đến F47). EventEmitter2 (ghi nhật ký thao tác) đến từ EventEmitterModule ở
// app.module.ts.
@Module({
  imports: [PlatformSystemModule],
  controllers: [ExamRoomsController],
  providers: [
    ExamRoomsService,
    ExamRoomsPolicy,
    { provide: EXAM_ROOMS_REPOSITORY, useClass: ExamRoomsPrismaRepository },
    { provide: EXAM_SEATING_PDF, useClass: PdfLibExamSeatingRenderer },
  ],
})
export class ExamRoomsModule {}
