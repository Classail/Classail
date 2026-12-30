import type { QuestionImage } from '../../generated/prisma/client';

/** Phần không đổi của một ảnh: đổi ảnh là tệp mới, dòng mới, nên đệm được mãi. */
export type QuestionImageFile = Pick<
  QuestionImage,
  'path' | 'width' | 'height'
>;

/** Token để Nest tiêm cài đặt (QuestionImagesPrismaRepository) vào service. */
export const QUESTION_IMAGES_REPOSITORY = Symbol('QUESTION_IMAGES_REPOSITORY');

/**
 * Truy cập bảng question_images. Hai hàm chạy trong giao dịch của mô-đun quizzes (touchQuizImages,
 * assertImagesOfQuiz) nằm ở question-images.prisma-repository.ts.
 */
export interface QuestionImagesRepository {
  /** `quizId` là quiz gốc; quiz vừa bị xoá thì QUIZ_NOT_FOUND. */
  create(quizId: string, file: QuestionImageFile): Promise<{ id: string }>;

  /** Tệp của các ảnh, theo id; id không còn dòng thì không có trong Map. */
  findFiles(ids: string[]): Promise<Map<string, QuestionImageFile>>;
}
