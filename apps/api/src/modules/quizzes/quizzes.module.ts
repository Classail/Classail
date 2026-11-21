import { Module } from '@nestjs/common';
import { QuizImportController } from './quiz-import.controller';
import { QuestionImportParser } from './quiz-import.parser';
import { QuizImportService } from './quiz-import.service';
import { QuizzesController } from './quizzes.controller';
import { QuizzesPolicy } from './quizzes.policy';
import { QuizzesPrismaRepository } from './quizzes.prisma-repository';
import { QUIZZES_REPOSITORY } from './quizzes.repository';
import { QuizzesService } from './quizzes.service';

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
  ],
  exports: [QuizzesService],
})
export class QuizzesModule {}
