import { Module } from '@nestjs/common';
import { TournamentsController } from './tournaments.controller';
import { TournamentsPolicy } from './tournaments.policy';
import { TournamentsPrismaRepository } from './tournaments.prisma-repository';
import { TOURNAMENTS_REPOSITORY } from './tournaments.repository';
import { TournamentsService } from './tournaments.service';

/** Giải đấu nhiều vòng trong tổ chức, lớp (BRD v1.0 BR-31, RB-111 đến RB-113). */
@Module({
  controllers: [TournamentsController],
  providers: [
    TournamentsService,
    TournamentsPolicy,
    {
      provide: TOURNAMENTS_REPOSITORY,
      useClass: TournamentsPrismaRepository,
    },
  ],
})
export class TournamentsModule {}
