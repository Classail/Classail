import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import type { QuestionImageRef } from '@classail/contracts';
import {
  Prisma,
  type Quiz,
  type QuizModeration,
  type QuizVisibility,
} from '../../generated/prisma/client';
import { AppError } from '../../common/errors/app-error';
import {
  mediaOf,
  questionImageIds,
  type QuestionData,
} from '../../common/questions';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import {
  assertImagesOfQuiz,
  lockImageFiles,
  touchQuizImages,
} from '../question-images/question-images.prisma-repository';
import { foldVietnamese } from '../public-quizzes/public-quizzes.prisma-repository';
import type {
  ModerationAiCall,
  NewQuizModeration,
  QuizContent,
  QuizListFilter,
  QuizListItem,
  QuizWithQuestions,
  QuizzesRepository,
} from './quizzes.repository';

const withQuestions = {
  questions: { orderBy: { position: 'asc' } },
} as const;

const PUBLIC_SLUG_MAX_LENGTH = 60;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Tên quiz thành địa chỉ (RB-152): bỏ dấu, chữ thường, nối bằng gạch ngang, cắt ở ranh giới từ. Tên không có chữ cái
 * Latinh hay chữ số nào thì dùng "quiz". Tên có dạng UUID thì thêm tiền tố, vì địa chỉ dạng UUID được hiểu là id.
 */
export function publicSlugOf(title: string): string {
  let slug = foldVietnamese(title)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  if (slug.length > PUBLIC_SLUG_MAX_LENGTH)
    slug = slug
      .slice(0, PUBLIC_SLUG_MAX_LENGTH + 1)
      .replace(/-[^-]*$/, '')
      .slice(0, PUBLIC_SLUG_MAX_LENGTH);
  if (UUID_RE.test(slug)) return `quiz-${slug}`;
  return slug || 'quiz';
}

/**
 * Dữ liệu `slug` ghi cùng lúc quiz thành Công khai (RB-152); rỗng khi quiz đã có slug, nên đổi tên hay tắt rồi bật lại
 * Công khai không làm hỏng link đã gửi. Khoá tư vấn giữ tới hết giao dịch để hai quiz trùng tên công khai cùng lúc
 * không lấy một slug. Gọi trước khi khoá dòng khác trong giao dịch, tránh hai giao dịch chờ nhau.
 */
export async function nextPublicSlug(
  tx: Prisma.TransactionClient,
  quizId: string,
): Promise<{ slug?: string }> {
  // Khoá trước khi đọc: cùng một quiz được bật hai lần cùng lúc thì lượt sau thấy slug đã có.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('quiz-public-slug'))`;
  const quiz = await tx.quiz.findUnique({
    where: { id: quizId },
    select: { title: true, slug: true },
  });
  if (!quiz || quiz.slug) return {};
  const base = publicSlugOf(quiz.title);
  const rows = await tx.quiz.findMany({
    where: { slug: { startsWith: base } },
    select: { slug: true },
  });
  const taken = new Set(rows.map((row) => row.slug));
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
  return { slug };
}

/** Dữ liệu tạo quiz nháp kèm câu hỏi. */
const draftData = (
  ownerId: string,
  content: QuizContent,
  revisionOfId?: string,
) => ({
  ownerId,
  title: content.title,
  description: content.description,
  revisionOfId,
  questions: {
    create: content.questions.map((question, position) => ({
      type: question.type,
      details: question.details ?? Prisma.DbNull,
      media: question.media ?? Prisma.DbNull,
      text: question.text,
      options: [...question.options],
      correctIndex: question.correctIndex,
      ...(question.explanation !== undefined
        ? { explanation: question.explanation }
        : {}),
      position,
    })),
  },
});

/** Cột media với imageId đổi theo `newIds` (id cũ sang id mới); ảnh không có trong đó thì bỏ. */
function withNewImageIds(
  media: QuestionData['media'],
  newIds: ReadonlyMap<string, string>,
): QuestionData['media'] {
  const renew = (ref: QuestionImageRef | null | undefined) => {
    const imageId = ref && newIds.get(ref.imageId);
    return imageId ? { imageId, alt: ref.alt } : null;
  };
  const old = mediaOf({ media });
  const image = renew(old.image);
  const optionImages = old.optionImages?.map(renew) ?? [];
  const hasOptionImages = optionImages.some(Boolean);
  if (!image && !hasOptionImages) return null;
  return {
    ...(image ? { image } : {}),
    ...(hasOptionImages ? { optionImages } : {}),
  };
}

@Injectable()
export class QuizzesPrismaRepository implements QuizzesRepository {
  private readonly logger = new Logger('Quizzes');

  constructor(private readonly prisma: PrismaService) {}

  // Mẫu đã làm: truy vấn có lọc, phân trang, đếm tổng trong một giao dịch.
  async listByOwner(
    filter: QuizListFilter,
  ): Promise<{ items: QuizListItem[]; total: number }> {
    const where = {
      ownerId: filter.ownerId,
      revisionOfId: null,
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.q
        ? { title: { contains: filter.q, mode: 'insensitive' as const } }
        : {}),
    };
    // Chạy song song, không bọc giao dịch: BEGIN và COMMIT tốn thêm hai lượt đi về database.
    const [items, total] = await Promise.all([
      this.prisma.db.quiz.findMany({
        where,
        orderBy: filter.orderBy,
        skip: filter.skip,
        take: filter.take,
        include: {
          _count: {
            select: { questions: true, assignments: true, liveSessions: true },
          },
          revision: { select: { id: true } },
          moderations: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { status: true, decisionReason: true },
          },
        },
      }),
      this.prisma.db.quiz.count({ where }),
    ]);
    return { items, total };
  }

  // Mẫu đã làm.
  findById(id: string): Promise<QuizWithQuestions | null> {
    return this.prisma.db.quiz.findUnique({
      where: { id },
      include: withQuestions,
    });
  }

  findRevisionOf(quizId: string): Promise<QuizWithQuestions | null> {
    return this.prisma.db.quiz.findUnique({
      where: { revisionOfId: quizId },
      include: withQuestions,
    });
  }

  async countActivities(quizId: string): Promise<number> {
    const quiz = await this.prisma.db.quiz.findUnique({
      where: { id: quizId },
      select: { _count: { select: { assignments: true, liveSessions: true } } },
    });
    if (!quiz) throw new AppError('QUIZ_NOT_FOUND', 'Không tìm thấy quiz.');
    return quiz._count.assignments + quiz._count.liveSessions;
  }

  async countOpenActivities(quizId: string): Promise<number> {
    // Bài giao còn OPEN và phiên live chưa ENDED (WAITING, RUNNING), RB-45.
    const [assignments, liveSessions] = await Promise.all([
      this.prisma.db.assignment.count({ where: { quizId, status: 'OPEN' } }),
      this.prisma.db.liveSession.count({
        where: { quizId, status: { not: 'ENDED' } },
      }),
    ]);
    return assignments + liveSessions;
  }

  async createDraft(
    ownerId: string,
    content: QuizContent,
    revisionOfId?: string,
  ): Promise<QuizWithQuestions> {
    const imageIds = questionImageIds(content.questions);
    if (!revisionOfId && imageIds.length > 0)
      return this.createDraftWithCopiedImages(ownerId, content, imageIds);
    try {
      return await this.prisma.db.quiz.create({
        data: draftData(ownerId, content, revisionOfId),
        include: withQuestions,
      });
    } catch (error) {
      // Hai tab cùng tạo bản sửa: khoá unique revisionOfId chọn đúng một bản.
      if (
        revisionOfId &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const existing = await this.findRevisionOf(revisionOfId);
        if (existing) return existing;
      }
      if (
        revisionOfId &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      ) {
        const cause = (
          error.meta?.['driverAdapterError'] as
            | { cause?: { kind?: string; constraint?: { index?: string } } }
            | undefined
        )?.cause;
        if (
          cause?.kind === 'ForeignKeyConstraintViolation' &&
          cause.constraint?.index === 'quizzes_revision_of_id_fkey'
        ) {
          const source = await this.prisma.db.quiz.findUnique({
            where: { id: revisionOfId },
            select: { id: true },
          });
          if (!source)
            throw new AppError('QUIZ_NOT_FOUND', 'Không tìm thấy quiz gốc.');
        }
      }
      throw error;
    }
  }

  private createDraftWithCopiedImages(
    ownerId: string,
    content: QuizContent,
    imageIds: string[],
  ): Promise<QuizWithQuestions> {
    return this.prisma.db.$transaction(async (tx) => {
      const sources = await lockImageFiles(tx, imageIds);
      const newIds = new Map(sources.map(({ id }) => [id, randomUUID()]));
      const lost = imageIds.filter((id) => !newIds.has(id));
      if (lost.length > 0)
        this.logger.warn(
          `Nhân bản quiz: bỏ ảnh câu hỏi không còn dòng ${lost.join(', ')}.`,
        );
      const quiz = await tx.quiz.create({
        data: draftData(ownerId, {
          ...content,
          questions: content.questions.map((question) => ({
            ...question,
            media: withNewImageIds(question.media, newIds),
          })),
        }),
        include: withQuestions,
      });
      await tx.questionImage.createMany({
        data: sources.map(({ id, path, width, height }) => ({
          id: newIds.get(id),
          quizId: quiz.id,
          path,
          width,
          height,
        })),
      });
      return quiz;
    });
  }

  saveDraft(
    id: string,
    expectedVersion: number,
    content: QuizContent,
  ): Promise<QuizWithQuestions | null> {
    return this.prisma.db.$transaction(async (tx) => {
      const updated = await tx.quiz.updateMany({
        where: { id, version: expectedVersion, status: 'DRAFT' },
        data: {
          title: content.title,
          description: content.description,
          version: { increment: 1 },
        },
      });
      if (updated.count === 0) return null;
      // Làm mới (giữ khoá dòng) trước, rồi mới kiểm imageId: việc dọn ảnh không xoá chen vào giữa.
      await touchQuizImages(tx, id);
      await assertImagesOfQuiz(tx, id, questionImageIds(content.questions));
      await tx.question.deleteMany({ where: { quizId: id } });
      await tx.question.createMany({
        data: content.questions.map((question, position) => ({
          quizId: id,
          position,
          type: question.type,
          details: question.details ?? Prisma.DbNull,
          media: question.media ?? Prisma.DbNull,
          text: question.text,
          options: [...question.options],
          correctIndex: question.correctIndex,
          ...(question.explanation !== undefined
            ? { explanation: question.explanation }
            : {}),
        })),
      });
      return tx.quiz.findUniqueOrThrow({
        where: { id },
        include: withQuestions,
      });
    });
  }

  async setVisibility(id: string, visibility: QuizVisibility): Promise<void> {
    const updated = await this.prisma.db.$transaction(async (tx) =>
      tx.quiz.updateMany({
        where: {
          id,
          ...(visibility !== 'PRIVATE'
            ? { status: 'PUBLISHED', revisionOfId: null }
            : {}),
        },
        data: {
          visibility,
          ...(visibility === 'PUBLIC' ? await nextPublicSlug(tx, id) : {}),
        },
      }),
    );
    if (updated.count === 0)
      throw new AppError(
        'QUIZ_NOT_PUBLISHED',
        'Quiz không còn tồn tại hoặc chưa xuất bản.',
      );
  }

  latestModeration(quizId: string): Promise<QuizModeration | null> {
    return this.prisma.db.quizModeration.findFirst({
      where: { quizId },
      orderBy: { createdAt: 'desc' },
    });
  }

  recordModeration(data: NewQuizModeration): Promise<QuizModeration> {
    return this.prisma.db.$transaction(async (tx) => {
      await tx.quizModeration.updateMany({
        where: { quizId: data.quizId, status: 'PENDING' },
        data: { status: 'WITHDRAWN' },
      });
      return tx.quizModeration.create({ data });
    });
  }

  applyModerationResult(input: {
    quizId: string;
    expected: Pick<Quiz, 'version' | 'visibility' | 'updatedAt'>;
    visibility: QuizVisibility;
    moderation: NewQuizModeration;
  }): Promise<boolean> {
    return this.prisma.db.$transaction(async (tx) => {
      const slug =
        input.visibility === 'PUBLIC'
          ? await nextPublicSlug(tx, input.quizId)
          : {};
      // updatedAt bắt cả lần tắt Công khai khi quiz vẫn PRIVATE (version, visibility không đổi nhưng dòng được ghi).
      const shown = await tx.quiz.updateMany({
        where: {
          id: input.quizId,
          version: input.expected.version,
          visibility: input.expected.visibility,
          updatedAt: input.expected.updatedAt,
          status: 'PUBLISHED',
          revisionOfId: null,
          publicHiddenAt: null,
        },
        data: { visibility: input.visibility, ...slug },
      });
      if (shown.count === 0) return false;
      await tx.quizModeration.updateMany({
        where: { quizId: input.quizId, status: 'PENDING' },
        data: { status: 'WITHDRAWN' },
      });
      await tx.quizModeration.create({ data: input.moderation });
      return true;
    });
  }

  async withdrawPendingModerations(quizId: string): Promise<void> {
    await this.prisma.db.quizModeration.updateMany({
      where: { quizId, status: 'PENDING' },
      data: { status: 'WITHDRAWN' },
    });
  }

  async logModerationCall(call: ModerationAiCall): Promise<void> {
    await this.prisma.db.aiCall.create({
      data: {
        ...call,
        feature: 'QUIZ_MODERATION',
        orgId: null,
        examId: null,
        questionIndex: -1,
      },
    });
  }

  async publish(
    id: string,
    visibility: QuizVisibility,
    at: Date,
  ): Promise<void> {
    const published = await this.prisma.db.$transaction(async (tx) =>
      tx.quiz.updateMany({
        where: { id, status: 'DRAFT', revisionOfId: null },
        data: {
          status: 'PUBLISHED',
          visibility,
          ...(visibility === 'PUBLIC' ? await nextPublicSlug(tx, id) : {}),
          publishedAt: at,
          updatedAt: at,
          version: { increment: 1 },
        },
      }),
    );
    if (published.count === 0) {
      const quiz = await this.prisma.db.quiz.findUnique({
        where: { id },
        select: { id: true },
      });
      if (!quiz) throw new AppError('QUIZ_NOT_FOUND', 'Không tìm thấy quiz.');
      throw new AppError(
        'VERSION_CONFLICT',
        'Quiz đã xuất bản, vừa thay đổi trạng thái hoặc là bản sửa.',
      );
    }
  }

  applyRevision(revisionId: string, targetId: string, at: Date): Promise<void> {
    return this.prisma.db.$transaction(async (tx) => {
      // Khoá bản sửa trước quiz gốc, giữ cùng thứ tự cho các lượt áp dụng.
      const locked = await tx.quiz.updateMany({
        where: { id: revisionId, status: 'DRAFT', revisionOfId: targetId },
        data: { updatedAt: at },
      });
      if (locked.count === 0) {
        const revision = await tx.quiz.findUnique({
          where: { id: revisionId },
          select: { id: true },
        });
        if (!revision)
          throw new AppError(
            'REVISION_NOT_FOUND',
            'Bản sửa không còn tồn tại.',
          );
        throw new AppError(
          'VERSION_CONFLICT',
          'Bản sửa không còn đúng trạng thái hoặc không thuộc quiz gốc.',
        );
      }
      const revision = await tx.quiz.findUnique({
        where: { id: revisionId },
        include: withQuestions,
      });
      if (!revision)
        throw new AppError('REVISION_NOT_FOUND', 'Bản sửa không còn tồn tại.');
      const applied = await tx.quiz.updateMany({
        where: {
          id: targetId,
          status: 'PUBLISHED',
          revisionOfId: null,
          ownerId: revision.ownerId,
        },
        data: {
          title: revision.title,
          description: revision.description,
          publishedAt: at,
          updatedAt: at,
          version: { increment: 1 },
        },
      });
      if (applied.count === 0) {
        const target = await tx.quiz.findUnique({
          where: { id: targetId },
          select: { id: true, status: true, revisionOfId: true },
        });
        if (!target)
          throw new AppError('QUIZ_NOT_FOUND', 'Không tìm thấy quiz gốc.');
        if (target.status !== 'PUBLISHED' || target.revisionOfId !== null)
          throw new AppError('QUIZ_NOT_PUBLISHED', 'Quiz gốc chưa xuất bản.');
        throw new AppError('VERSION_CONFLICT', 'Bản sửa không khớp quiz gốc.');
      }
      await touchQuizImages(tx, targetId);
      await tx.question.deleteMany({ where: { quizId: targetId } });
      await tx.question.createMany({
        data: revision.questions.map((question, position) => ({
          quizId: targetId,
          position,
          type: question.type,
          details: question.details ?? Prisma.DbNull,
          media: question.media ?? Prisma.DbNull,
          text: question.text,
          options: [...question.options],
          correctIndex: question.correctIndex,
          ...(question.explanation !== undefined
            ? { explanation: question.explanation }
            : {}),
        })),
      });
      const removed = await tx.quiz.deleteMany({
        where: { id: revisionId, status: 'DRAFT', revisionOfId: targetId },
      });
      if (removed.count === 0)
        throw new AppError('REVISION_NOT_FOUND', 'Bản sửa không còn tồn tại.');
    });
  }

  async delete(id: string): Promise<void> {
    try {
      const deleted = await this.prisma.db.$transaction(async (tx) => {
        // Khoá bản sửa, quiz gốc rồi mới tới ảnh, cùng thứ tự với saveDraft và applyRevision: xoá quiz gốc xoá luôn bản
        // sửa, khoá sau ảnh thì deadlock với lượt đang lưu bản sửa. Làm mới ảnh trước khi khoá ngoại gỡ liên kết quiz_id.
        await tx.$executeRaw`
          SELECT id FROM quizzes WHERE id = ${id}::uuid OR revision_of_id = ${id}::uuid
          ORDER BY revision_of_id NULLS LAST FOR UPDATE`;
        await touchQuizImages(tx, id);
        return tx.quiz.deleteMany({
          where: { id, assignments: { none: {} }, liveSessions: { none: {} } },
        });
      });
      if (deleted.count === 0) {
        const quiz = await this.prisma.db.quiz.findUnique({
          where: { id },
          select: { id: true },
        });
        if (!quiz) throw new AppError('QUIZ_NOT_FOUND', 'Không tìm thấy quiz.');
        throw new AppError(
          'QUIZ_HAS_ACTIVITIES',
          'Không thể xoá quiz đã có hoạt động.',
        );
      }
    } catch (error) {
      // Khoá ngoại Restrict bảo vệ cả hoạt động vừa được tạo đồng thời.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      )
        throw new AppError(
          'QUIZ_HAS_ACTIVITIES',
          'Không thể xoá quiz đã có hoạt động.',
        );
      throw error;
    }
  }

  setCoverImagePath(
    id: string,
    path: string | null,
  ): Promise<QuizWithQuestions> {
    return this.prisma.db.quiz.update({
      where: { id },
      data: { coverImagePath: path },
      include: withQuestions,
    });
  }

  async ratingStats(
    quizIds: string[],
  ): Promise<Map<string, { average: number; count: number }>> {
    if (quizIds.length === 0) return new Map();
    const rows = await this.prisma.db.quizRating.groupBy({
      by: ['quizId'],
      where: { quizId: { in: [...new Set(quizIds)] } },
      _avg: { stars: true },
      _count: { _all: true },
    });
    return new Map(
      rows.map((row) => [
        row.quizId,
        { average: row._avg.stars ?? 0, count: row._count._all },
      ]),
    );
  }
}
