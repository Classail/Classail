import { Module } from '@nestjs/common';
import { PlatformSystemModule } from '../platform-system/platform-system.module';
import { EssayExamsController } from './essay-exams.controller';
import {
  PAPER_SHEET_IMAGE_STORE,
  SupabasePaperSheetImageStore,
} from '../paper-exams/paper-exams.image-store';
import { GeminiEssayGrader, ESSAY_GRADER } from './essay-exams.grader';
import { EssayGradingQueue } from './essay-exams.grading';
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
  imports: [PlatformSystemModule],
  controllers: [EssayExamsController],
  providers: [
    EssayExamsService,
    EssayExamsPolicy,
    EssayGradingQueue,
    // Repository và adapter nhận qua token. GeminiEssayGrader không gọi AI khi thiếu GEMINI_API_KEY (ADR-0007).
    // Ảnh trang và vùng trả lời dùng chung kho riêng tư `paper-sheets` với phiếu trắc nghiệm (RB-53).
    { provide: ESSAY_EXAMS_REPOSITORY, useClass: EssayExamsPrismaRepository },
    { provide: ESSAY_SHEET_PDF, useClass: PdfLibEssaySheetRenderer },
    { provide: ESSAY_PAGE_READER, useClass: SharpEssayPageReader },
    { provide: ESSAY_GRADER, useClass: GeminiEssayGrader },
    {
      provide: PAPER_SHEET_IMAGE_STORE,
      useClass: SupabasePaperSheetImageStore,
    },
  ],
})
export class EssayExamsModule {}
