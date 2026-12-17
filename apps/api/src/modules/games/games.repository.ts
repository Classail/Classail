import type { GameKind } from '@classail/contracts';
import type { Game, Prisma } from '../../generated/prisma/client';

export interface GameListFilter {
  ownerId: string;
  kind?: GameKind;
  q?: string;
  skip: number;
  take: number;
  orderBy: Prisma.GameOrderByWithRelationInput;
}

export interface NewGame {
  ownerId: string;
  kind: GameKind;
  title: string;
  content: Prisma.InputJsonValue;
}

export interface GamePatch {
  title?: string;
  content?: Prisma.InputJsonValue;
  imagePath?: string | null;
}

export const GAMES_REPOSITORY = Symbol('GAMES_REPOSITORY');

/** Truy cập dữ liệu trò chơi. Repository không quyết định nghiệp vụ; việc đó ở service và policy. */
export interface GamesRepository {
  list(filter: GameListFilter): Promise<{ items: Game[]; total: number }>;
  findById(id: string): Promise<Game | null>;
  create(data: NewGame): Promise<Game>;
  update(id: string, patch: GamePatch): Promise<Game>;
  delete(id: string): Promise<void>;
}
