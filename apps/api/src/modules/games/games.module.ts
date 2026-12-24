import { Module } from '@nestjs/common';
import { PlatformSystemModule } from '../platform-system/platform-system.module';
import {
  PAPER_SHEET_IMAGE_STORE,
  SupabasePaperSheetImageStore,
} from '../paper-exams/paper-exams.image-store';
import { GamesController } from './games.controller';
import { GamesPolicy } from './games.policy';
import { GamesPrismaRepository } from './games.prisma-repository';
import { GAMES_REPOSITORY } from './games.repository';
import { GamesService } from './games.service';

@Module({
  imports: [PlatformSystemModule],
  controllers: [GamesController],
  providers: [
    GamesService,
    GamesPolicy,
    { provide: GAMES_REPOSITORY, useClass: GamesPrismaRepository },
    // Ảnh Lật tranh dùng chung kho riêng tư `paper-sheets` (đường dẫn `games/<id>/…`), bỏ metadata khi lưu (RB-85).
    {
      provide: PAPER_SHEET_IMAGE_STORE,
      useClass: SupabasePaperSheetImageStore,
    },
  ],
})
export class GamesModule {}
