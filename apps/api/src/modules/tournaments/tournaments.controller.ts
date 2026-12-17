import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  JoinTournamentResponse,
  StartTournamentRoundResponse,
  TournamentDetail,
  TournamentStandings,
  TournamentSummary,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { CreatedLocation } from '../../common/http/paginated';
import { RateLimit } from '../../common/http/rate-limit';
import {
  AddTournamentRoundDto,
  CreateTournamentDto,
  FinishTournamentRoundDto,
  JoinTournamentByIdDto,
  JoinTournamentDto,
  ListTournamentsQueryDto,
  UpdateTournamentDto,
} from './tournaments.dto';
import { TournamentsService } from './tournaments.service';

/**
 * Controller chỉ khai báo route và gọi đúng một hàm service. Endpoint: docs/backend/rest-api.md, mục Tournaments.
 * Mọi route cần đăng nhập.
 */
@ApiTags('tournaments')
@Controller('tournaments')
export class TournamentsController {
  constructor(private readonly tournaments: TournamentsService) {}

  @Get()
  @ApiOperation({
    summary:
      'Giải của tổ chức đang chọn mà tôi thấy được, lọc theo lớp, mới nhất trước (BR-31, RB-111)',
  })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: ListTournamentsQueryDto,
  ): Promise<TournamentSummary[]> {
    return this.tournaments.list(user, query);
  }

  @Post()
  @CreatedLocation('/tournaments')
  @ApiOperation({
    summary:
      'Tạo giải cấp tổ chức (quản trị tổ chức) hoặc cấp lớp (giảng viên phụ trách); cấp mã giải 6 ký tự (BR-31, RB-111)',
  })
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateTournamentDto,
  ): Promise<TournamentDetail> {
    return this.tournaments.create(user, dto);
  }

  @RateLimit('joinTournament')
  @Post('join')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Thành viên của phạm vi vào giải bằng mã khi giải còn đăng ký, tối đa 120 người (RB-111, RB-100)',
  })
  join(
    @CurrentUser() user: AuthUser,
    @Body() dto: JoinTournamentDto,
  ): Promise<JoinTournamentResponse> {
    return this.tournaments.join(user, dto);
  }

  @RateLimit('joinTournament')
  @Post(':tournamentId/join')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Thành viên của phạm vi bấm Vào giải, không cần mã (RB-111, RB-100)',
  })
  joinById(
    @CurrentUser() user: AuthUser,
    @Param('tournamentId', ParseUUIDPipe) tournamentId: string,
    @Body() dto: JoinTournamentByIdDto,
  ): Promise<JoinTournamentResponse> {
    return this.tournaments.joinById(user, tournamentId, dto);
  }

  @Get(':tournamentId')
  @ApiOperation({
    summary:
      'Chi tiết giải và các vòng; người tạo và người dẫn thấy mã giải (RB-111)',
  })
  get(
    @CurrentUser() user: AuthUser,
    @Param('tournamentId', ParseUUIDPipe) tournamentId: string,
  ): Promise<TournamentDetail> {
    return this.tournaments.get(user, tournamentId);
  }

  @Patch(':tournamentId')
  @ApiOperation({
    summary:
      'Đổi tên, mô tả; người tạo giải cấp tổ chức đổi người dẫn (RB-111)',
  })
  update(
    @CurrentUser() user: AuthUser,
    @Param('tournamentId', ParseUUIDPipe) tournamentId: string,
    @Body() dto: UpdateTournamentDto,
  ): Promise<TournamentDetail> {
    return this.tournaments.update(user, tournamentId, dto);
  }

  @Delete(':tournamentId/participants/:participantId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary:
      'Người tạo hoặc người dẫn loại người chơi khi giải còn đăng ký (RB-111)',
  })
  removeParticipant(
    @CurrentUser() user: AuthUser,
    @Param('tournamentId', ParseUUIDPipe) tournamentId: string,
    @Param('participantId', ParseUUIDPipe) participantId: string,
  ): Promise<void> {
    return this.tournaments.removeParticipant(
      user,
      tournamentId,
      participantId,
    );
  }

  @Post(':tournamentId/rounds')
  @ApiOperation({
    summary:
      'Thêm vòng kế tiếp: quiz đã xuất bản, live hoặc bài tự làm (RB-112)',
  })
  addRound(
    @CurrentUser() user: AuthUser,
    @Param('tournamentId', ParseUUIDPipe) tournamentId: string,
    @Body() dto: AddTournamentRoundDto,
  ): Promise<TournamentDetail> {
    return this.tournaments.addRound(user, tournamentId, dto);
  }

  @Post(':tournamentId/rounds/:roundIndex/start')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Mở vòng cho người chơi còn trong giải; vòng đầu chuyển giải sang đang diễn ra (RB-112)',
  })
  startRound(
    @CurrentUser() user: AuthUser,
    @Param('tournamentId', ParseUUIDPipe) tournamentId: string,
    @Param('roundIndex', ParseIntPipe) roundIndex: number,
  ): Promise<StartTournamentRoundResponse> {
    return this.tournaments.startRound(user, tournamentId, roundIndex);
  }

  @Post(':tournamentId/rounds/:roundIndex/finish')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Chốt điểm vòng sau khi phiên live kết thúc hoặc bài đóng, tuỳ chọn giữ top N (RB-113)',
  })
  finishRound(
    @CurrentUser() user: AuthUser,
    @Param('tournamentId', ParseUUIDPipe) tournamentId: string,
    @Param('roundIndex', ParseIntPipe) roundIndex: number,
    @Body() dto: FinishTournamentRoundDto,
  ): Promise<TournamentStandings> {
    return this.tournaments.finishRound(user, tournamentId, roundIndex, dto);
  }

  @Post(':tournamentId/end')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Kết thúc giải khi không có vòng đang chạy; bảng điểm chốt (RB-113)',
  })
  end(
    @CurrentUser() user: AuthUser,
    @Param('tournamentId', ParseUUIDPipe) tournamentId: string,
  ): Promise<TournamentDetail> {
    return this.tournaments.end(user, tournamentId);
  }

  @Get(':tournamentId/standings')
  @ApiOperation({
    summary:
      'Bảng điểm giải sau mỗi vòng kết thúc; người chơi thấy 10 dòng đầu và dòng của mình (RB-113, RB-29)',
  })
  standings(
    @CurrentUser() user: AuthUser,
    @Param('tournamentId', ParseUUIDPipe) tournamentId: string,
  ): Promise<TournamentStandings> {
    return this.tournaments.standings(user, tournamentId);
  }
}
