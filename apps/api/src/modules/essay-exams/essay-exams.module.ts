import { Module } from '@nestjs/common';
import { EssayExamsController } from './essay-exams.controller';
import { ESSAY_GRADER, NotConfiguredEssayGrader } from './essay-exams.grader';
import {
  ESSAY_PAGE_READER,
  SharpEssayPageReader,
} from './essay-exams.page-reader';
import { ESSAY_SHEET_PDF, PdfLibEssaySheetRenderer } from './essay-exams.pdf';
import { EssayExamsPolicy } from './essay-exams.policy';
import { EssayExamsPrismaRepository } from './essay-exams.prisma-repository';
import { ESSAY_EXAMS_REPOSITORY } from './essay-exams.repository';
import { EssayExamsService } from './essay-exams.service';

@Module({
  controllers: [EssayExamsController],
  providers: [
    EssayExamsService,
    EssayExamsPolicy,
    // Repository và adapter nhận qua token; F29 thay NotConfiguredEssayGrader bằng cài đặt gọi mô hình AI đã chọn.
    { provide: ESSAY_EXAMS_REPOSITORY, useClass: EssayExamsPrismaRepository },
    { provide: ESSAY_SHEET_PDF, useClass: PdfLibEssaySheetRenderer },
    { provide: ESSAY_PAGE_READER, useClass: SharpEssayPageReader },
    { provide: ESSAY_GRADER, useClass: NotConfiguredEssayGrader },
  ],
})
export class EssayExamsModule {}
