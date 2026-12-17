import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  GAME_LIMITS,
  type GameDetail,
  type GameSummary,
  type Paginated,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { CreatedLocation } from '../../common/http/paginated';
import { CreateGameDto, GameQueryDto, UpdateGameDto } from './games.dto';
import { GamesService, type UploadedGameImage } from './games.service';

const imageUpload = FileInterceptor('image', {
  limits: { fileSize: GAME_LIMITS.picture.imageMaxBytes, files: 1 },
});

/** Controller chỉ khai báo route và gọi đúng một hàm service. Endpoint: docs/backend/rest-api.md, mục Games. */
@ApiTags('games')
@Controller('games')
export class GamesController {
  constructor(private readonly games: GamesService) {}

  @Get()
  @ApiOperation({ summary: 'Trò chơi lớp học của tôi (F42, F43, RB-83)' })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: GameQueryDto,
  ): Promise<Paginated<GameSummary>> {
    return this.games.list(user, query);
  }

  @Post()
  @CreatedLocation('/games')
  @ApiOperation({
    summary: 'Tạo Ô chữ từ khoá hoặc Lật tranh với nội dung trống (RB-83)',
  })
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateGameDto,
  ): Promise<GameDetail> {
    return this.games.create(user, dto);
  }

  @Get(':gameId')
  @ApiOperation({ summary: 'Nội dung, lỗi còn lại, URL ảnh có hạn (RB-85)' })
  get(
    @CurrentUser() user: AuthUser,
    @Param('gameId', ParseUUIDPipe) gameId: string,
  ): Promise<GameDetail> {
    return this.games.get(user, gameId);
  }

  @Patch(':gameId')
  @ApiOperation({
    summary: 'Đổi tên hay thay nội dung; lưu được khi còn lỗi (RB-84, RB-85)',
  })
  update(
    @CurrentUser() user: AuthUser,
    @Param('gameId', ParseUUIDPipe) gameId: string,
    @Body() dto: UpdateGameDto,
  ): Promise<GameDetail> {
    return this.games.update(user, gameId, dto);
  }

  @Delete(':gameId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Xoá trò chơi và ảnh của nó' })
  remove(
    @CurrentUser() user: AuthUser,
    @Param('gameId', ParseUUIDPipe) gameId: string,
  ): Promise<void> {
    return this.games.remove(user, gameId);
  }

  @Put(':gameId/image')
  @UseInterceptors(imageUpload)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['image'],
      properties: {
        image: {
          type: 'string',
          format: 'binary',
          description: 'JPEG hoặc PNG, tối đa 5 MB',
        },
      },
    },
  })
  @ApiOperation({ summary: 'Tải ảnh cho Lật tranh, thay ảnh cũ (RB-85)' })
  putImage(
    @CurrentUser() user: AuthUser,
    @Param('gameId', ParseUUIDPipe) gameId: string,
    @UploadedFile() image: UploadedGameImage | undefined,
  ): Promise<GameDetail> {
    return this.games.putImage(user, gameId, image);
  }

  @Delete(':gameId/image')
  @ApiOperation({ summary: 'Bỏ ảnh của Lật tranh' })
  removeImage(
    @CurrentUser() user: AuthUser,
    @Param('gameId', ParseUUIDPipe) gameId: string,
  ): Promise<GameDetail> {
    return this.games.removeImage(user, gameId);
  }
}
