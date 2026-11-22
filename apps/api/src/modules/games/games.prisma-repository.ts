import { Injectable } from '@nestjs/common';
import type { Game, Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  GameListFilter,
  GamePatch,
  GamesRepository,
  NewGame,
} from './games.repository';

@Injectable()
export class GamesPrismaRepository implements GamesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    filter: GameListFilter,
  ): Promise<{ items: Game[]; total: number }> {
    const where: Prisma.GameWhereInput = {
      ownerId: filter.ownerId,
      ...(filter.kind ? { kind: filter.kind } : {}),
      ...(filter.q
        ? { title: { contains: filter.q, mode: 'insensitive' as const } }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.db.game.findMany({
        where,
        orderBy: filter.orderBy,
        skip: filter.skip,
        take: filter.take,
      }),
      this.prisma.db.game.count({ where }),
    ]);
    return { items, total };
  }

  findById(id: string): Promise<Game | null> {
    return this.prisma.db.game.findUnique({ where: { id } });
  }

  create(data: NewGame): Promise<Game> {
    return this.prisma.db.game.create({ data });
  }

  update(id: string, patch: GamePatch): Promise<Game> {
    return this.prisma.db.game.update({ where: { id }, data: patch });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.db.game.delete({ where: { id } });
  }
}
