import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import type {
  LinkParticipantRequest,
  LiveRosterView,
  ParticipantView,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { LiveRosterService } from './live-roster.service';

class LinkParticipantDto implements LinkParticipantRequest {
  @ApiProperty({ format: 'uuid', nullable: true, description: 'null: bỏ gắn' })
  @IsOptional()
  @IsUUID('all', { message: 'accountId phải là UUID hoặc null.' })
  accountId!: string | null;
}

/** Danh sách lớp của live lớp (F14). Endpoint: docs/backend/rest-api.md, mục Live. */
@ApiTags('live')
@Controller('live-sessions/:sessionId')
export class LiveRosterController {
  constructor(private readonly roster: LiveRosterService) {}

  @Get('roster')
  @ApiOperation({
    summary:
      'Đối chiếu người tham gia với danh sách lớp: đã gắn, Ngoài danh sách, vắng (F14, RB-58)',
  })
  get(
    @CurrentUser() user: AuthUser,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
  ): Promise<LiveRosterView> {
    return this.roster.getRoster(user, sessionId);
  }

  @Patch('participants/:participantId/link')
  @ApiOperation({
    summary:
      'Ghép tay người tham gia với sinh viên trong lớp, hoặc bỏ gắn (F14, RB-58)',
  })
  link(
    @CurrentUser() user: AuthUser,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Param('participantId', ParseUUIDPipe) participantId: string,
    @Body() dto: LinkParticipantDto,
  ): Promise<ParticipantView> {
    return this.roster.link(
      user,
      sessionId,
      participantId,
      dto.accountId ?? null,
    );
  }

  @Post('participants/:participantId/allow-rejoin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Cho MSSV này vào lại từ thiết bị khác (F14, RB-58)',
  })
  allowRejoin(
    @CurrentUser() user: AuthUser,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Param('participantId', ParseUUIDPipe) participantId: string,
  ): Promise<void> {
    return this.roster.allowRejoin(user, sessionId, participantId);
  }
}
