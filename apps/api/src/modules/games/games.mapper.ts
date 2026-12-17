import {
  gameItemCount,
  validateGame,
  type GameContent,
  type GameDetail,
  type GameSummary,
} from '@classail/contracts';
import type { Game } from '../../generated/prisma/client';

const contentOf = (g: Game) => g.content as unknown as GameContent;

/** Lỗi nội dung hiện tại của trò chơi (RB-84, RB-85); Lật tranh tính cả việc đã tải ảnh chưa. */
export const issuesOf = (g: Game) =>
  validateGame(g.title, contentOf(g), {
    hasImage: g.kind === 'PICTURE' ? g.imagePath !== null : undefined,
  });

export function toGameSummary(g: Game): GameSummary {
  return {
    id: g.id,
    kind: g.kind,
    title: g.title,
    itemCount: gameItemCount(contentOf(g)),
    valid: issuesOf(g).length === 0,
    createdAt: g.createdAt.toISOString(),
    updatedAt: g.updatedAt.toISOString(),
  };
}

export function toGameDetail(
  g: Game,
  image: { url: string; expiresAt: Date } | null,
): GameDetail {
  const issues = issuesOf(g);
  return {
    ...toGameSummary(g),
    valid: issues.length === 0,
    content: contentOf(g),
    issues,
    imageUrl: image?.url ?? null,
    imageUrlExpiresAt: image?.expiresAt.toISOString() ?? null,
  };
}
