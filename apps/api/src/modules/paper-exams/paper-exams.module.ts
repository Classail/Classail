import { Module } from '@nestjs/common';
import { PaperExamsController } from './paper-exams.controller';
import {
  PAPER_SHEET_IMAGE_STORE,
  SupabasePaperSheetImageStore,
} from './paper-exams.image-store';
import { DefaultPaperExamPdfRenderer, PAPER_EXAM_PDF } from './paper-exams.pdf';
import { PaperExamsPolicy } from './paper-exams.policy';
import { PaperExamsPrismaRepository } from './paper-exams.prisma-repository';
import {
  OpenCvSheetRecognizer,
  SHEET_RECOGNIZER,
} from './paper-exams.recognizer';
import { PAPER_EXAMS_REPOSITORY } from './paper-exams.repository';
import { PaperExamsService } from './paper-exams.service';
import { PaperSheetsService } from './paper-sheets.service';

@Module({
  controllers: [PaperExamsController],
  providers: [
    PaperExamsService,
    PaperSheetsService,
    PaperExamsPolicy,
    // Repository và adapter nhận qua token; đổi cài đặt (thư viện PDF, nhận dạng, nơi lưu ảnh) chỉ sửa ở đây.
    { provide: PAPER_EXAMS_REPOSITORY, useClass: PaperExamsPrismaRepository },
    { provide: PAPER_EXAM_PDF, useClass: DefaultPaperExamPdfRenderer },
    { provide: SHEET_RECOGNIZER, useClass: OpenCvSheetRecognizer },
    {
      provide: PAPER_SHEET_IMAGE_STORE,
      useClass: SupabasePaperSheetImageStore,
    },
  ],
})
export class PaperExamsModule {}
