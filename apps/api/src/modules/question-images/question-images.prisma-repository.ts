import { Injectable } from '@nestjs/common';
import { AppError } from '../../common/errors/app-error';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  QuestionImageFile,
  QuestionImagesRepository,
} from './question-images.repository';

/**
 * Làm mới last_used_at của mọi ảnh thuộc quiz gốc của `quizId` (truyền quiz gốc hay bản sửa đều được), kể cả ảnh vừa bị
 * gỡ: hoạt động đang tạo từ nội dung vừa đọc vẫn kịp chụp ảnh đó trước khi việc dọn (ảnh quá 24 giờ) xét tới. Gọi
 * trong giao dịch, trước khi đọc hay ghi câu hỏi: dòng được cập nhật bị khoá tới hết giao dịch nên việc dọn không xoá
 * chen vào. Dòng mới làm mới dưới 1 giờ thì bỏ qua, việc dọn không xét tới. Giờ lấy ở database để mọi bản API và việc
 * dọn dùng chung một đồng hồ.
 */
export async function touchQuizImages(
  tx: Prisma.TransactionClient,
  quizId: string,
): Promise<void> {
  await tx.$executeRaw`
    UPDATE question_images SET last_used_at = now()
    WHERE quiz_id = (SELECT coalesce(revision_of_id, id) FROM quizzes WHERE id = ${quizId}::uuid)
      AND last_used_at < now() - interval '1 hour'`;
}

/**
 * Mọi ảnh phải thuộc quiz gốc của `quizId`, không thì QUESTION_IMAGE_NOT_FOUND để giao dịch huỷ hết (RB-155). Gọi sau
 * touchQuizImages trong cùng giao dịch: ảnh đã qua kiểm tra thì không bị dọn trước khi câu hỏi được ghi.
 */
export async function assertImagesOfQuiz(
  tx: Prisma.TransactionClient,
  quizId: string,
  imageIds: string[],
): Promise<void> {
  if (imageIds.length === 0) return;
  const found = await tx.questionImage.count({
    where: {
      id: { in: imageIds },
      quiz: { OR: [{ id: quizId }, { revision: { id: quizId } }] },
    },
  });
  if (found !== new Set(imageIds).size)
    throw new AppError(
      'QUESTION_IMAGE_NOT_FOUND',
      'Có ảnh không còn hoặc không thuộc quiz này. Hãy tải lại ảnh rồi lưu.',
    );
}

@Injectable()
export class QuestionImagesPrismaRepository implements QuestionImagesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    quizId: string,
    file: QuestionImageFile,
  ): Promise<{ id: string }> {
    try {
      return await this.prisma.db.questionImage.create({
        data: { quizId, ...file },
        select: { id: true },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      )
        throw new AppError('QUIZ_NOT_FOUND', 'Không tìm thấy quiz.');
      throw error;
    }
  }

  async findFiles(ids: string[]): Promise<Map<string, QuestionImageFile>> {
    const rows = await this.prisma.db.questionImage.findMany({
      where: { id: { in: ids } },
      select: { id: true, path: true, width: true, height: true },
    });
    return new Map(rows.map(({ id, ...file }) => [id, file]));
  }
}
