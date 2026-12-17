import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { ActiveSystemNotice } from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { Public } from '../../common/auth/public.decorator';
import { SystemNoticesService } from './system-notices.service';

/** Dải thông báo hệ thống cho web (F72, RB-120): công khai, có token thì thêm thông báo của tổ chức. */
@ApiTags('platform-system')
@Controller('system-notices')
export class SystemNoticesController {
  constructor(private readonly notices: SystemNoticesService) {}

  @Public()
  @Get('active')
  @ApiOperation({ summary: 'Thông báo hệ thống đang hiện (RB-120)' })
  active(
    @CurrentUser() user: AuthUser | undefined,
  ): Promise<ActiveSystemNotice[]> {
    return this.notices.active(user);
  }
}
