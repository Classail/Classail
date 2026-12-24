import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  GAME_LIMITS,
  blankGameContent,
  type FieldError,
  type GameContent,
  type GameDetail,
  type GameKind,
  type GameSummary,
  type Paginated,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { paginate, toOrderBy, toSkipTake } from '../../common/http/paginated';
import type { Game, Prisma } from '../../generated/prisma/client';
import {
  PAPER_SHEET_IMAGE_STORE,
  type PaperSheetImageStore,
} from '../paper-exams/paper-exams.image-store';
import { PlansService } from '../platform-system/plans.service';
import type { CreateGameDto, GameQueryDto, UpdateGameDto } from './games.dto';
import { toGameDetail, toGameSummary } from './games.mapper';
import { GamesPolicy } from './games.policy';
import { GAMES_REPOSITORY, type GamesRepository } from './games.repository';

export interface UploadedGameImage {
  buffer: Buffer;
  mimetype: string;
  size: number;
}

/** Trần cấu trúc khi nhận nội dung, để chặn dữ liệu quá cỡ trước khi kiểm tra nghiệp vụ. */
const MAX_ROWS = GAME_LIMITS.keyword.max;
const MAX_TILES = GAME_LIMITS.picture.grid.max ** 2;

/**
 * Use case trò chơi lớp học trình chiếu (F42, F43; BRD v1.0 BR-18, BR-TEA-16, BR-TEA-17, RB-83 đến RB-86).
 * Quy tắc chung:
 * - Mọi tài khoản thường (RB-43, RB-46); chỉ chủ trò chơi đọc, sửa, xoá (NOT_OWNER).
 * - Bản nháp lưu được khi nội dung còn lỗi nghiệp vụ (validateGame ở @classail/contracts); response trả `issues` và
 *   `valid` để web chặn trình chiếu (RB-86). Dữ liệu sai cấu trúc (kiểu, quá số hàng, đổi loại) thì VALIDATION_FAILED.
 * - Tiến độ lượt chơi không lưu ở máy chủ (RB-86).
 */
@Injectable()
export class GamesService {
  private readonly logger = new Logger(GamesService.name);

  constructor(
    @Inject(GAMES_REPOSITORY) private readonly repo: GamesRepository,
    private readonly policy: GamesPolicy,
    @Inject(PAPER_SHEET_IMAGE_STORE)
    private readonly images: PaperSheetImageStore,
    private readonly plans: PlansService,
  ) {}

  /** GET /games — trò chơi của tôi, mới sửa trước; lọc theo loại, tìm theo tên. */
  async list(
    user: AuthUser,
    query: GameQueryDto,
  ): Promise<Paginated<GameSummary>> {
    this.policy.assertTeacher(user);
    const { items, total } = await this.repo.list({
      ownerId: user.id,
      kind: query.kind,
      q: query.q,
      ...toSkipTake(query),
      orderBy: toOrderBy(query.sort, ['title', 'createdAt', 'updatedAt'], {
        updatedAt: 'desc',
      }),
    });
    return paginate(items.map(toGameSummary), total, query);
  }

  /**
   * POST /games — tạo trò chơi với nội dung trống theo loại (ô chữ 5 hàng, lưới 3×3). Cần tính năng GAMES của gói
   * (PLAN_FEATURE_REQUIRED, RB-134); trò chơi đã có vẫn mở, sửa và trình chiếu được khi gói hết hạn.
   */
  async create(user: AuthUser, dto: CreateGameDto): Promise<GameDetail> {
    this.policy.assertTeacher(user);
    await this.plans.requireAccountFeature(user.id, 'GAMES');
    const game = await this.repo.create({
      ownerId: user.id,
      kind: dto.kind,
      title: dto.title,
      content: blankGameContent(dto.kind) as unknown as Prisma.InputJsonValue,
    });
    return toGameDetail(game, null);
  }

  /** GET /games/{id} — nội dung, lỗi còn lại và URL có hạn của ảnh (chỉ chủ trò chơi, RB-85). */
  async get(user: AuthUser, gameId: string): Promise<GameDetail> {
    return this.detail(await this.findOwned(user, gameId));
  }

  /**
   * PATCH /games/{id} — đổi tên hoặc thay toàn bộ nội dung. Nội dung phải cùng loại với trò chơi; lưới Lật tranh đổi
   * kích thước thì số ô gửi lên phải khớp (validateGame báo nếu chưa). Body không có `title` lẫn `content` thì
   * VALIDATION_FAILED "Cần gửi ít nhất một thay đổi." (như PATCH /assignments), không ghi và không đổi updatedAt.
   */
  async update(
    user: AuthUser,
    gameId: string,
    dto: UpdateGameDto,
  ): Promise<GameDetail> {
    const game = await this.findOwned(user, gameId);
    if (dto.title === undefined && dto.content === undefined) {
      const detail = 'Cần gửi ít nhất một thay đổi.';
      throw new AppError('VALIDATION_FAILED', detail, [
        { field: 'title', message: detail },
      ]);
    }
    const content =
      dto.content === undefined
        ? undefined
        : parseContent(game.kind, dto.content);
    const updated = await this.repo.update(game.id, {
      ...(dto.title !== undefined ? { title: dto.title } : {}),
      ...(content
        ? { content: content as unknown as Prisma.InputJsonValue }
        : {}),
    });
    return this.detail(updated);
  }

  /** DELETE /games/{id} — xoá trò chơi và ảnh của nó. */
  async remove(user: AuthUser, gameId: string): Promise<void> {
    const game = await this.findOwned(user, gameId);
    await this.repo.delete(game.id);
    await this.removeStoredImage(game.imagePath);
  }

  /**
   * PUT /games/{id}/image — ảnh của Lật tranh (RB-85): JPEG hoặc PNG tối đa 5 MB; lưu ở kho riêng tư sau khi xoay
   * theo EXIF, thu nhỏ, bỏ metadata; thay ảnh cũ. Ô chữ không có ảnh (GAME_IMAGE_INVALID).
   */
  async putImage(
    user: AuthUser,
    gameId: string,
    file: UploadedGameImage | undefined,
  ): Promise<GameDetail> {
    const game = await this.findOwned(user, gameId);
    const P = GAME_LIMITS.picture;
    if (game.kind !== 'PICTURE')
      throw new AppError('GAME_IMAGE_INVALID', 'Chỉ trò Lật tranh có ảnh.');
    if (
      !file ||
      !P.imageTypes.includes(file.mimetype) ||
      file.size > P.imageMaxBytes
    )
      throw new AppError(
        'GAME_IMAGE_INVALID',
        'Ảnh phải là JPEG hoặc PNG, tối đa 5 MB.',
      );
    let path: string;
    try {
      path = await this.images.put(`games/${game.id}`, file.buffer);
    } catch (error) {
      if (error instanceof AppError) throw error;
      // sharp không đọc được: tệp hỏng hay không phải ảnh dù đuôi đúng.
      throw new AppError('GAME_IMAGE_INVALID', 'Không đọc được ảnh này.');
    }
    const updated = await this.repo.update(game.id, { imagePath: path });
    await this.removeStoredImage(game.imagePath);
    return this.detail(updated);
  }

  /** DELETE /games/{id}/image — bỏ ảnh của Lật tranh. */
  async removeImage(user: AuthUser, gameId: string): Promise<GameDetail> {
    const game = await this.findOwned(user, gameId);
    if (!game.imagePath) return this.detail(game);
    const updated = await this.repo.update(game.id, { imagePath: null });
    await this.removeStoredImage(game.imagePath);
    return this.detail(updated);
  }

  /**
   * Xoá ảnh cũ ở kho sau khi database đã ghi xong. Kho lỗi thì chỉ ghi log: thay đổi đã hoàn tất, không trả 500 cho
   * người dùng; ảnh mồ côi dọn sau.
   */
  private async removeStoredImage(path: string | null): Promise<void> {
    if (!path) return;
    try {
      await this.images.remove([path]);
    } catch (error) {
      this.logger.warn(`Không xoá được ảnh trò chơi ${path}: ${String(error)}`);
    }
  }

  private async detail(game: Game): Promise<GameDetail> {
    const image = game.imagePath
      ? await this.images.signedUrl(game.imagePath)
      : null;
    return toGameDetail(game, image);
  }

  private async findOwned(user: AuthUser, gameId: string): Promise<Game> {
    this.policy.assertTeacher(user);
    const game = await this.repo.findById(gameId);
    if (!game) throw new AppError('GAME_NOT_FOUND', 'Không tìm thấy trò chơi.');
    this.policy.assertOwner(user, game);
    return game;
  }
}

/**
 * Kiểm tra cấu trúc nội dung gửi lên (kiểu, độ dài thô, số hàng hay ô tối đa) và trả bản đã làm sạch. Không kiểm tra
 * quy tắc nghiệp vụ (chữ từ khoá, số ô theo lưới): việc đó ở validateGame và được lưu như bản nháp.
 */
export function parseContent(kind: GameKind, raw: unknown): GameContent {
  const errors: FieldError[] = [];
  const fail = (field: string, message: string) =>
    errors.push({ field, message });
  const obj = (raw ?? {}) as Record<string, unknown>;
  const str = (field: string, v: unknown, max: number): string => {
    if (typeof v !== 'string') {
      fail(field, 'Phải là chuỗi.');
      return '';
    }
    if (v.length > max) fail(field, `Tối đa ${max} ký tự.`);
    return v;
  };
  const L = GAME_LIMITS;

  if (obj.kind !== kind)
    throw new AppError(
      'VALIDATION_FAILED',
      'Nội dung không đúng loại trò chơi.',
      [{ field: 'content.kind', message: `Phải là ${kind}.` }],
    );

  let content: GameContent;
  if (kind === 'KEYWORD') {
    const rows = Array.isArray(obj.rows) ? obj.rows : [];
    if (!Array.isArray(obj.rows)) fail('content.rows', 'Phải là mảng.');
    if (rows.length > MAX_ROWS)
      fail('content.rows', `Tối đa ${MAX_ROWS} hàng.`);
    content = {
      kind,
      keyword: str('content.keyword', obj.keyword, L.answerRawMaxLength),
      hint: str('content.hint', obj.hint ?? '', L.keyword.hintMaxLength),
      rows: rows.slice(0, MAX_ROWS).map((r, i) => {
        const row = (r ?? {}) as Record<string, unknown>;
        const keyIndex = row.keyIndex ?? null;
        if (
          keyIndex !== null &&
          (!Number.isInteger(keyIndex) ||
            (keyIndex as number) < 0 ||
            (keyIndex as number) >= L.answer.max)
        )
          fail(`content.rows[${i}].keyIndex`, 'Vị trí chữ không hợp lệ.');
        return {
          question: str(
            `content.rows[${i}].question`,
            row.question,
            L.questionMaxLength,
          ),
          answer: str(
            `content.rows[${i}].answer`,
            row.answer,
            L.answerRawMaxLength,
          ),
          keyIndex: keyIndex as number | null,
        };
      }),
    };
  } else {
    const tiles = Array.isArray(obj.tiles) ? obj.tiles : [];
    if (!Array.isArray(obj.tiles)) fail('content.tiles', 'Phải là mảng.');
    if (tiles.length > MAX_TILES)
      fail('content.tiles', `Tối đa ${MAX_TILES} ô.`);
    const alternatives = Array.isArray(obj.alternatives)
      ? obj.alternatives
      : [];
    if (alternatives.length > L.picture.alternatives)
      fail(
        'content.alternatives',
        `Tối đa ${L.picture.alternatives} cách viết khác.`,
      );
    const int = (field: string, v: unknown) => {
      if (!Number.isInteger(v) || (v as number) < 1 || (v as number) > 10) {
        fail(field, 'Phải là số nguyên từ 1 đến 10.');
        return 1;
      }
      return v as number;
    };
    content = {
      kind,
      keyword: str('content.keyword', obj.keyword, L.picture.keywordMaxLength),
      alternatives: alternatives
        .slice(0, L.picture.alternatives)
        .map((a, i) =>
          str(`content.alternatives[${i}]`, a, L.picture.keywordMaxLength),
        ),
      rows: int('content.rows', obj.rows),
      cols: int('content.cols', obj.cols),
      tiles: tiles.slice(0, MAX_TILES).map((t, i) => {
        const tile = (t ?? {}) as Record<string, unknown>;
        return {
          question: str(
            `content.tiles[${i}].question`,
            tile.question,
            L.questionMaxLength,
          ),
          answer: str(
            `content.tiles[${i}].answer`,
            tile.answer,
            L.answerRawMaxLength,
          ),
        };
      }),
    };
  }
  if (errors.length)
    throw new AppError(
      'VALIDATION_FAILED',
      'Nội dung trò chơi không đúng định dạng.',
      errors,
    );
  return content;
}
