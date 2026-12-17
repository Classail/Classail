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
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { NotificationView, Paginated } from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import {
  NotificationQueryDto,
  UpdateNotificationDto,
} from './notifications.dto';
import { NotificationsService } from './notifications.service';

/**
 * Controller chỉ khai báo route, nhận DTO đã kiểm tra, lấy người dùng và gọi đúng một hàm service.
 * Không viết nghiệp vụ, không gọi Prisma ở đây. Endpoint: docs/backend/rest-api.md, mục Accounts, notifications.
 * Tạo thông báo không có endpoint: service nghe sự kiện ở common/events.ts.
 */
@ApiTags('notifications')
@Controller('me/notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'Thông báo của tôi, lọc unread=true (N-01)' })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: NotificationQueryDto,
  ): Promise<Paginated<NotificationView>> {
    return this.notifications.list(user, query);
  }

  @Patch(':notificationId')
  @ApiOperation({
    summary: 'Đánh dấu đã đọc hoặc chưa đọc, chỉ người nhận (N-01, RB-19)',
  })
  update(
    @CurrentUser() user: AuthUser,
    @Param('notificationId', ParseUUIDPipe) notificationId: string,
    @Body() dto: UpdateNotificationDto,
  ): Promise<NotificationView> {
    return this.notifications.update(user, notificationId, dto);
  }

  @Post('mark-all-read')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Đánh dấu tất cả thông báo của tôi đã đọc (N-01)' })
  markAllRead(@CurrentUser() user: AuthUser): Promise<void> {
    return this.notifications.markAllRead(user);
  }
}
