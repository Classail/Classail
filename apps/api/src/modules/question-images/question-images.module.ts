import { Global, Module } from '@nestjs/common';
import { QuestionImageStore } from './question-images.image-store';
import { QuestionImagesPrismaRepository } from './question-images.prisma-repository';
import { QUESTION_IMAGES_REPOSITORY } from './question-images.repository';
import { QuestionImagesService } from './question-images.service';

/** Ảnh trong câu hỏi (RB-155 đến RB-157). Toàn cục để mọi mô-đun trả câu hỏi dùng chung một đệm URL ký. */
@Global()
@Module({
  providers: [
    QuestionImagesService,
    QuestionImageStore,
    {
      provide: QUESTION_IMAGES_REPOSITORY,
      useClass: QuestionImagesPrismaRepository,
    },
  ],
  exports: [QuestionImagesService],
})
export class QuestionImagesModule {}
