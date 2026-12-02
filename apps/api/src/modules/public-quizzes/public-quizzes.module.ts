import { Module } from '@nestjs/common';
import { PublicQuizzesController } from './public-quizzes.controller';
import { PublicQuizzesPolicy } from './public-quizzes.policy';
import { PublicQuizzesPrismaRepository } from './public-quizzes.prisma-repository';
import { PUBLIC_QUIZZES_REPOSITORY } from './public-quizzes.repository';
import { PublicQuizzesService } from './public-quizzes.service';
import {
  QUIZ_COVER_IMAGE_STORE,
  SupabaseQuizCoverImageStore,
} from '../quizzes/quiz-cover.image-store';

@Module({
  controllers: [PublicQuizzesController],
  providers: [
    PublicQuizzesService,
    PublicQuizzesPolicy,
    // Repository pattern: service nhận interface qua token; đổi cài đặt chỉ sửa dòng này.
    {
      provide: PUBLIC_QUIZZES_REPOSITORY,
      useClass: PublicQuizzesPrismaRepository,
    },
    // Ảnh bìa quiz (RB-101): đọc cùng bucket `quiz-covers` với mô-đun quizzes.
    {
      provide: QUIZ_COVER_IMAGE_STORE,
      useClass: SupabaseQuizCoverImageStore,
    },
  ],
  exports: [PublicQuizzesService],
})
export class PublicQuizzesModule {}
