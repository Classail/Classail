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

/**
 * Đọc tệp của các ảnh nguồn khi nhân bản quiz và giữ khoá dòng tới hết giao dịch: việc dọn không xoá được dòng nguồn (rồi
 * xoá tệp) trước khi dòng mới dùng chung tệp được ghi. FOR KEY SHARE không chặn lượt lưu hay nhân bản khác của cùng quiz.
 * Ảnh đã bị dọn thì không có trong kết quả.
 */
export function lockImageFiles(
  tx: Prisma.TransactionClient,
  imageIds: string[],
): Promise<(QuestionImageFile & { id: string })[]> {
  return tx.$queryRaw`
    SELECT id, path, width, height FROM question_images
    WHERE id = ANY(${imageIds}::uuid[]) FOR KEY SHARE`;
}

/** Ảnh phải không được dùng tới lâu hơn mức này mới bị dọn; dài hơn mọi request đang giữ nội dung quiz đã đọc. */
const UNUSED_FOR = Prisma.sql`interval '24 hours'`;

/** Bản chụp câu hỏi của mỗi hoạt động nằm ở cột `questions` của các bảng này (RB-04); thêm bảng mới thì thêm vào đây. */
const SNAPSHOT_TABLES = ['assignments', 'live_sessions', 'paper_exams'];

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

  /**
   * Vì sao không xoá nhầm ảnh đang dùng:
   * - Ảnh chỉ vào được câu hỏi hay bản chụp từ quiz gốc của nó, nên chỉ cần tìm ở quiz gốc, bản sửa và hoạt động của quiz
   *   đó. quiz_id null là quiz đã xoá: khoá ngoại Restrict chỉ cho xoá quiz chưa có hoạt động nào, và quiz nhân bản có
   *   dòng ảnh riêng, nên không còn ai dùng dòng này.
   * - Lưu, áp dụng bản sửa, xoá quiz làm mới last_used_at của mọi ảnh, kể cả ảnh vừa gỡ (touchQuizImages). Giao bài, mở
   *   live, mở vòng giải, tạo bản sửa đọc quiz trước rồi mới ghi, nhưng ảnh bị gỡ ở giữa còn được giữ ít nhất 23 giờ.
   * - Tìm ứng viên không khoá dòng (có thể lâu). Lúc xoá, khoá từng dòng rồi so lại last_used_at trên bản mới nhất: quiz
   *   lưu xong ở giữa thì dòng không còn đủ cũ. Lượt lưu tới sau khi xoá thì chờ khoá rồi báo QUESTION_IMAGE_NOT_FOUND.
   * - SKIP LOCKED: dòng đang được lưu hay nhân bản thì để lượt sau. Việc dọn không chờ khoá dòng nên không gây deadlock.
   * - Đường dẫn mồ côi đọc bằng câu lệnh riêng sau khi xoá để thấy cả dòng nhân bản vừa ghi. Đường dẫn đã mồ côi không có
   *   dòng mới nữa vì nhân bản phải khoá được một dòng nguồn, nên xoá tệp sau commit là an toàn.
   * Khoá tư vấn theo giao dịch vì DATABASE_URL đi qua pooler theo giao dịch.
   */
  deleteUnused(
    limit: number,
  ): Promise<{ deleted: number; orphanPaths: string[] }> {
    return this.prisma.db.$transaction(
      async (tx) => {
        const [{ locked }] = await tx.$queryRaw<{ locked: boolean }[]>`
          SELECT pg_try_advisory_xact_lock(hashtext('question-images-cleanup')) AS locked`;
        const unused = locked ? await this.findUnused(tx, limit) : [];
        if (unused.length === 0) return { deleted: 0, orphanPaths: [] };
        const deleted = await tx.$queryRaw<{ path: string }[]>`
          WITH locked AS MATERIALIZED (
            SELECT id FROM question_images
            WHERE id = ANY(${unused}::uuid[]) AND last_used_at < now() - ${UNUSED_FOR}
            FOR UPDATE SKIP LOCKED
          )
          DELETE FROM question_images i USING locked WHERE i.id = locked.id RETURNING i.path`;
        const paths = [...new Set(deleted.map((row) => row.path))];
        const shared = await tx.questionImage.findMany({
          where: { path: { in: paths } },
          select: { path: true },
        });
        const kept = new Set(shared.map((row) => row.path));
        return {
          deleted: deleted.length,
          orphanPaths: paths.filter((path) => !kept.has(path)),
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        maxWait: 10_000,
        timeout: 60_000,
      },
    );
  }

  /** Tìm id theo chữ trong JSON (id lưu chữ thường): dư một chỗ nhắc tới thì chỉ giữ ảnh lâu hơn, không xoá nhầm. */
  private async findUnused(
    tx: Prisma.TransactionClient,
    limit: number,
  ): Promise<string[]> {
    const notInSnapshots = SNAPSHOT_TABLES.map(
      (table) => Prisma.sql`AND NOT EXISTS (
        SELECT 1 FROM ${Prisma.raw(table)} s
        WHERE s.quiz_id = i.quiz_id AND strpos(s.questions::text, i.id::text) > 0
      )`,
    );
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT i.id FROM question_images i
      WHERE i.last_used_at < now() - ${UNUSED_FOR}
        AND NOT EXISTS (
          SELECT 1 FROM questions q JOIN quizzes z ON z.id = q.quiz_id
          WHERE coalesce(z.revision_of_id, z.id) = i.quiz_id AND strpos(q.media::text, i.id::text) > 0
        )
        ${Prisma.join(notInSnapshots, ' ')}
      ORDER BY i.last_used_at LIMIT ${limit}`;
    return rows.map((row) => row.id);
  }
}
