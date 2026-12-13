import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/auth/public.decorator';
import { HealthService, type HealthView } from './health.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Public()
  @Get()
  @ApiOperation({
    summary: 'Trạng thái API, kết nối database và commit đang chạy',
  })
  @ApiOkResponse({ description: '{ status, database, supabaseAdmin, commit }' })
  check(): Promise<HealthView> {
    return this.health.check();
  }
}
