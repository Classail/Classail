import { Inject, Injectable, NotImplementedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { OverviewTrendPoint, SystemOverview } from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import type { Env } from '../../config/env.validation';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { RedisService } from '../../infrastructure/redis/redis.service';
import type { OverviewTrendQueryDto } from './platform-system.dto';
import {
  OVERVIEW_REPOSITORY,
  type OverviewRepository,
} from './overview.repository';

/**
 * Tổng quan hệ thống cho đội vận hành (F67, BR-33, RB-115).
 *
 * Quy tắc:
 * - Chỉ quản trị nền tảng (assertPlatformAdmin, 403 PLATFORM_ADMIN_ONLY).
 * - Chỉ số tổng hợp; không trả tên, email, điểm, bài làm của người học.
 * - "Tuần này" tính từ 00:00 thứ Hai giờ Việt Nam; "7 ngày", "30 ngày" tính lùi từ lúc gọi.
 * - Trạng thái gói đếm bằng planStateOf (EXPIRING, GRACE, READ_ONLY) với giờ của ClockService.
 * - Ngân sách AI: chi phí từ đầu tháng giờ Việt Nam so với ESSAY_AI_BUDGET_MONTH_USD; warn khi tỉ lệ >= AI_BUDGET_WARN_RATIO
 *   (RB-119). Chưa đặt ngân sách thì budgetUsd, ratio null và warn false.
 * - Dịch vụ: database UP/DOWN theo ping; redis DISABLED khi không cấu hình, UP/DOWN theo lệnh PING; version lấy
 *   RENDER_GIT_COMMIT (7 ký tự đầu) nếu có, không thì "dev".
 * - Xu hướng: 1 đến 90 ngày (mặc định 30), cũ nhất trước, đủ mọi ngày, ngày trống là 0.
 */
@Injectable()
export class OverviewService {
  constructor(
    @Inject(OVERVIEW_REPOSITORY) protected readonly repo: OverviewRepository,
    protected readonly clock: ClockService,
    protected readonly redis: RedisService,
    protected readonly config: ConfigService<Env, true>,
  ) {}

  /** GET /platform-admin/overview. */
  async overview(user: AuthUser): Promise<SystemOverview> {
    throw new NotImplementedException(
      `TODO(SCRUM-314): tổng quan hệ thống cho ${user.id}`,
    );
  }

  /** GET /platform-admin/overview/trends. */
  async trends(
    user: AuthUser,
    query: OverviewTrendQueryDto,
  ): Promise<OverviewTrendPoint[]> {
    throw new NotImplementedException(
      `TODO(SCRUM-314): xu hướng ${query.days ?? 30} ngày cho ${user.id}`,
    );
  }
}
