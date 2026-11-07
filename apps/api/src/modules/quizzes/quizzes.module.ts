import { Module } from '@nestjs/common';
import { QuizzesController } from './quizzes.controller';
import { QuizzesPolicy } from './quizzes.policy';
import { QuizzesPrismaRepository } from './quizzes.prisma-repository';
import { QUIZZES_REPOSITORY } from './quizzes.repository';
import { QuizzesService } from './quizzes.service';

@Module({
  controllers: [QuizzesController],
  providers: [
    QuizzesService,
    QuizzesPolicy,
    // Repository pattern: service nhận interface qua token; đổi cài đặt chỉ sửa dòng này.
    { provide: QUIZZES_REPOSITORY, useClass: QuizzesPrismaRepository },
  ],
  exports: [QuizzesService],
})
export class QuizzesModule {}
