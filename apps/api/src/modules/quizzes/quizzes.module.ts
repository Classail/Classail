import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  QUIZ_COVER_IMAGE_STORE,
  BucketQuizCoverImageStore,
} from './quiz-cover.image-store';
import { QuizImportController } from './quiz-import.controller';
import { QuestionImportParser } from './quiz-import.parser';
import { QuizImportService } from './quiz-import.service';
import { QuizzesController } from './quizzes.controller';
import { QuizzesPolicy } from './quizzes.policy';
import { QuizzesPrismaRepository } from './quizzes.prisma-repository';
import { QUIZZES_REPOSITORY } from './quizzes.repository';
import { QuizzesService } from './quizzes.service';
import { createQuizModerator, QUIZ_MODERATOR } from './quiz-moderator';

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
    // AI kiểm duyệt quiz trước khi công khai (RB-99): adapter theo QUIZ_MODERATION_PROVIDER (ADR-0010); để trống hay
    // thiếu khoá thì quiz chờ người duyệt.
    {
      provide: QUIZ_MODERATOR,
      useFactory: createQuizModerator,
      inject: [ConfigService],
    },
    // Ảnh bìa quiz (RB-101): R2 khi có đủ biến R2, không thì bucket riêng tư `quiz-covers` của Supabase (F88).
    {
      provide: QUIZ_COVER_IMAGE_STORE,
      useClass: BucketQuizCoverImageStore,
    },
  ],
  exports: [QuizzesService],
})
export class QuizzesModule {}
