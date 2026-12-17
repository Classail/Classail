import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import {
  GAME_KINDS,
  GAME_LIMITS,
  type CreateGameRequest,
  type GameContent,
  type GameKind,
  type GameQuery,
  type UpdateGameRequest,
} from '@classail/contracts';
import { PageQueryDto } from '../../common/http/pagination.dto';

// Request DTO của mô-đun games. DTO chỉ kiểm tra định dạng; cấu trúc nội dung kiểm ở GamesService (parseContent),
// quy tắc nghiệp vụ ở validateGame (@classail/contracts, RB-83 đến RB-85).

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class GameQueryDto extends PageQueryDto implements GameQuery {
  @ApiPropertyOptional({ enum: GAME_KINDS })
  @IsOptional()
  @IsIn(GAME_KINDS, { message: 'Loại trò chơi không hợp lệ.' })
  kind?: GameKind;

  @ApiPropertyOptional({ description: 'Tìm theo tên' })
  @IsOptional()
  @IsString()
  @MaxLength(GAME_LIMITS.titleMaxLength)
  @Transform(trim)
  override q?: string;
}

export class CreateGameDto implements CreateGameRequest {
  @ApiProperty({ enum: GAME_KINDS })
  @IsIn(GAME_KINDS, { message: 'Loại trò chơi không hợp lệ.' })
  kind!: GameKind;

  @ApiProperty({ example: 'Ôn tập bảng băm CSC10004' })
  @IsString()
  @IsNotEmpty({ message: 'Nhập tên trò chơi.' })
  @MaxLength(GAME_LIMITS.titleMaxLength, {
    message: `Tên trò chơi tối đa ${GAME_LIMITS.titleMaxLength} ký tự.`,
  })
  @Transform(trim)
  title!: string;
}

export class UpdateGameDto implements UpdateGameRequest {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Nhập tên trò chơi.' })
  @MaxLength(GAME_LIMITS.titleMaxLength, {
    message: `Tên trò chơi tối đa ${GAME_LIMITS.titleMaxLength} ký tự.`,
  })
  @Transform(trim)
  title?: string;

  @ApiPropertyOptional({
    description:
      'GameContent ở @classail/contracts, cùng loại với trò chơi; thay toàn bộ nội dung',
    type: Object,
  })
  @IsOptional()
  @IsObject({ message: 'Nội dung phải là đối tượng.' })
  content?: GameContent;
}
