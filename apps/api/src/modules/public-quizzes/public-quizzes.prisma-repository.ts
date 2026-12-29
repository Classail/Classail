import { Injectable } from '@nestjs/common';
import type { QuizReportReason } from '@classail/contracts';
import { AppError } from '../../common/errors/app-error';
import {
  Prisma,
  type QuizRating,
  type QuizReport,
} from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  PublicQuizListFilter,
  PublicQuizListItem,
  PublicQuizWithQuestions,
  PublicQuizzesRepository,
  QuizRatingStats,
} from './public-quizzes.repository';

/**
 * Bỏ dấu tiếng Việt và hạ chữ thường để tìm không phân biệt dấu ("cay avl va cay do" khớp "Cây AVL và cây đỏ-đen").
 * Database làm cùng việc bằng translate() với bảng VI_LETTERS (không cần extension unaccent), rồi lower()
 * trên chữ ASCII nên kết quả không phụ thuộc locale của database.
 */
export function foldVietnamese(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

/** Mọi chữ có dấu tiếng Việt (dạng dựng sẵn NFC, cả hoa và thường) và chữ không dấu tương ứng. */
const VI_LETTERS = (() => {
  const bases = ['a', 'ă', 'â', 'e', 'ê', 'i', 'o', 'ô', 'ơ', 'u', 'ư', 'y'];
  const tones = ['', '\u0300', '\u0301', '\u0303', '\u0309', '\u0323'];
  const lower = bases.flatMap((b) =>
    tones.map((t) => (b + t).normalize('NFC')),
  );
  const chars = [...lower, 'đ'].flatMap((c) => [c, c.toUpperCase()]);
  // Bỏ chữ không dấu (a, e…): translate giữ nguyên chúng. Hai chuỗi cùng độ dài, mỗi chữ một ký tự.
  const accented = chars.filter((c) => foldVietnamese(c) !== c.toLowerCase());
  return { from: accented.join(''), to: accented.map(foldVietnamese).join('') };
})();

const ORDER_COLUMNS = {
  plays: 'q.plays',
  updatedAt: 'q.updated_at',
  title: 'q.title',
} as const;

/** Thoát ký tự đặc biệt của LIKE để người dùng gõ "%" hay "_" không thành ký tự đại diện. */
const escapeLike = (text: string) => text.replace(/[\\%_]/g, (c) => `\\${c}`);

@Injectable()
export class PublicQuizzesPrismaRepository implements PublicQuizzesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listPublic(
    filter: PublicQuizListFilter,
  ): Promise<{ items: PublicQuizListItem[]; total: number }> {
    const include = {
      owner: { select: { name: true } },
      _count: { select: { questions: true } },
    } as const;
    // Thêm id vào cuối thứ tự để phân trang ổn định khi nhiều quiz cùng số lượt chơi (Tải thêm không trùng, không sót).
    const orderBy: Prisma.QuizOrderByWithRelationInput[] = [
      ...Object.entries(filter.orderBy).map(([field, dir]) => ({
        [field]: dir,
      })),
      { id: 'asc' },
    ];
    const q = filter.q ? foldVietnamese(filter.q) : '';
    if (!q) {
      const where: Prisma.QuizWhereInput = {
        status: 'PUBLISHED',
        visibility: 'PUBLIC',
        publicHiddenAt: null,
        // Chủ quiz bị quản trị nền tảng khoá thì quiz thôi hiện tới khi mở khoá (RB-118).
        owner: { suspendedAt: null },
      };
      // Chạy song song, không bọc giao dịch: BEGIN và COMMIT tốn thêm hai lượt đi về database.
      const [items, total] = await Promise.all([
        this.prisma.db.quiz.findMany({
          where,
          orderBy,
          skip: filter.skip,
          take: filter.take,
          include,
        }),
        this.prisma.db.quiz.count({ where }),
      ]);
      return { items, total };
    }

    // Có từ khoá: lọc và sắp bằng SQL (Prisma không gọi được translate trong where), rồi nạp đủ quan hệ theo id.
    const term = `%${escapeLike(q)}%`;
    const folded = (column: string) =>
      Prisma.sql`lower(translate(${Prisma.raw(column)}, ${VI_LETTERS.from}, ${VI_LETTERS.to})) LIKE ${term} ESCAPE '\\'`;
    const where = Prisma.sql`
      q.status = 'PUBLISHED'::"QuizStatus"
      AND q.visibility = 'PUBLIC'::"QuizVisibility"
      AND q.public_hidden_at IS NULL
      AND a.suspended_at IS NULL
      AND (${folded('q.title')} OR ${folded('q.description')} OR ${folded('a.name')})`;
    const order = Prisma.raw(
      [
        ...Object.entries(filter.orderBy).map(
          ([field, dir]) =>
            `${ORDER_COLUMNS[field as keyof typeof ORDER_COLUMNS]} ${dir === 'asc' ? 'ASC' : 'DESC'}`,
        ),
        'q.id ASC',
      ].join(', '),
    );
    const [rows, counted] = await Promise.all([
      this.prisma.db.$queryRaw<Array<{ id: string }>>`
        SELECT q.id FROM quizzes AS q INNER JOIN accounts AS a ON a.id = q.owner_id
        WHERE ${where}
        ORDER BY ${order}
        OFFSET ${filter.skip} LIMIT ${filter.take}`,
      this.prisma.db.$queryRaw<Array<{ total: number }>>`
        SELECT count(*)::int AS total FROM quizzes AS q INNER JOIN accounts AS a ON a.id = q.owner_id
        WHERE ${where}`,
    ]);
    const ids = rows.map((r) => r.id);
    const found = ids.length
      ? await this.prisma.db.quiz.findMany({
          where: { id: { in: ids } },
          include,
        })
      : [];
    const byId = new Map(found.map((quiz) => [quiz.id, quiz]));
    return {
      items: ids.flatMap((id) => byId.get(id) ?? []),
      total: counted[0]?.total ?? 0,
    };
  }

  findById(id: string): Promise<PublicQuizWithQuestions | null> {
    return this.findOne({ id });
  }

  findBySlug(slug: string): Promise<PublicQuizWithQuestions | null> {
    return this.findOne({ slug });
  }

  private findOne(
    where: { id: string } | { slug: string },
  ): Promise<PublicQuizWithQuestions | null> {
    return this.prisma.db.quiz.findUnique({
      where,
      include: {
        owner: { select: { name: true, suspendedAt: true } },
        questions: { orderBy: { position: 'asc' } },
      },
    });
  }

  async incrementPlays(id: string): Promise<void> {
    const updatedRows = await this.prisma.db.$executeRaw`
      UPDATE quizzes
      SET plays = plays + 1
      WHERE id = ${id}::uuid
        AND status = 'PUBLISHED'::"QuizStatus"
        AND visibility = 'PUBLIC'::"QuizVisibility"
        AND public_hidden_at IS NULL
        AND EXISTS (
          SELECT 1 FROM accounts AS a WHERE a.id = quizzes.owner_id AND a.suspended_at IS NULL
        )
    `;
    if (updatedRows === 0)
      throw new AppError('QUIZ_NOT_PUBLIC', 'Quiz không còn công khai.');
  }

  async recordAccountPlay(data: {
    quizId: string;
    accountId: string;
    at: Date;
  }): Promise<void> {
    const { quizId, accountId, at } = data;
    await this.prisma.db.quizPlay.upsert({
      where: { quizId_accountId: { quizId, accountId } },
      create: { quizId, accountId, completedAt: at },
      update: { completedAt: at },
    });
  }

  async createReport(data: {
    quizId: string;
    reporterId: string;
    reason: QuizReportReason;
    note: string;
    createdAt: Date;
  }): Promise<QuizReport | null> {
    try {
      return await this.prisma.db.quizReport.create({ data });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        return null;
      throw error;
    }
  }

  async ratingStats(quizIds: string[]): Promise<Map<string, QuizRatingStats>> {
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

  findRating(quizId: string, accountId: string): Promise<QuizRating | null> {
    return this.prisma.db.quizRating.findUnique({
      where: { quizId_accountId: { quizId, accountId } },
    });
  }

  upsertRating(data: {
    quizId: string;
    accountId: string;
    stars: number;
    at: Date;
  }): Promise<QuizRating> {
    const { quizId, accountId, stars, at } = data;
    return this.prisma.db.quizRating.upsert({
      where: { quizId_accountId: { quizId, accountId } },
      create: { quizId, accountId, stars, createdAt: at, updatedAt: at },
      update: { stars, updatedAt: at },
    });
  }

  async deleteRating(quizId: string, accountId: string): Promise<boolean> {
    const { count } = await this.prisma.db.quizRating.deleteMany({
      where: { quizId, accountId },
    });
    return count > 0;
  }

  async hasCompletedPlay(quizId: string, accountId: string): Promise<boolean> {
    const play = await this.prisma.db.quizPlay.findUnique({
      where: { quizId_accountId: { quizId, accountId } },
      select: { id: true },
    });
    return play !== null;
  }
}
