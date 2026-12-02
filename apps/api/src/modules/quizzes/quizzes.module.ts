import { Module } from '@nestjs/common';
import {
  QUIZ_COVER_IMAGE_STORE,
  SupabaseQuizCoverImageStore,
} from './quiz-cover.image-store';
import { QuizImportController } from './quiz-import.controller';
import { QuestionImportParser } from './quiz-import.parser';
import { QuizImportService } from './quiz-import.service';
import { QuizzesController } from './quizzes.controller';
import { QuizzesPolicy } from './quizzes.policy';
import { QuizzesPrismaRepository } from './quizzes.prisma-repository';
import { QUIZZES_REPOSITORY } from './quizzes.repository';
import { QuizzesService } from './quizzes.service';
import { GeminiQuizModerator, QUIZ_MODERATOR } from './quiz-moderator';

@Module({
  // QuizImportController đứng trước để /quizzes/import/... không bị route /quizzes/:quizId bắt nhầm.
  controllers: [QuizImportController, QuizzesController],
  providers: [
    QuizzesService,
    QuizzesPolicy,
    QuizImportService,
    QuestionImportParser,
    // Repository pattern: service nhận interface qua token; đổi cài đặt chỉ sửa dòng này.
    { provide: QUIZZES_REPOSITORY, useClass: QuizzesPrismaRepository },
    // AI kiểm duyệt quiz trước khi công khai (RB-99); thiếu GEMINI_API_KEY thì quiz chờ người duyệt.
    { provide: QUIZ_MODERATOR, useClass: GeminiQuizModerator },
    // Ảnh bìa quiz ở bucket riêng tư `quiz-covers` (RB-101); đổi nơi lưu chỉ sửa dòng này.
    {
      provide: QUIZ_COVER_IMAGE_STORE,
      useClass: SupabaseQuizCoverImageStore,
    },
  ],
  exports: [QuizzesService],
})
export class QuizzesModule {}
