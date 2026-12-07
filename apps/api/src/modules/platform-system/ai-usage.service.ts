import { Inject, Injectable, NotImplementedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AiBudgetStatus, AiUsageReport } from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import type { Env } from '../../config/env.validation';
import { ClockService } from '../../infrastructure/clock/clock.service';
import type { AiUsageQueryDto } from './platform-system.dto';
import {
  AI_USAGE_REPOSITORY,
  type AiUsageRepository,
} from './ai-usage.repository';

/**
 * Lượt gọi AI và chi phí (F71, BR-37, RB-119), đọc bảng ai_calls.
 *
 * Quy tắc:
 * - Chỉ quản trị nền tảng (assertPlatformAdmin).
 * - Khoảng [from, to): to sau from, tối đa AI_USAGE_MAX_DAYS ngày (400 VALIDATION_FAILED).
 * - Tổng, theo ngày (giờ Việt Nam, đủ mọi ngày, ngày trống là 0), theo mô hình, theo tính năng (AI_FEATURES); 10 tổ chức,
 *   10 tài khoản tốn nhiều nhất. Tỉ lệ lỗi = errors / calls; thời gian phản hồi trung bình chỉ tính dòng có latencyMs.
 * - Không trả nội dung gửi tới AI (tên, câu hỏi quiz, bài làm).
 * - Ngân sách: chi phí từ đầu tháng giờ Việt Nam so với ESSAY_AI_BUDGET_MONTH_USD; warn khi >= AI_BUDGET_WARN_RATIO.
 * - Các nơi gọi AI (essay-exams grading, quizzes moderation) ghi thêm feature, orgId, accountId, inputTokens,
 *   outputTokens, latencyMs vào ai_calls (TODO(SCRUM-318) ở từng nơi).
 */
@Injectable()
export class AiUsageService {
  constructor(
    @Inject(AI_USAGE_REPOSITORY) protected readonly repo: AiUsageRepository,
    protected readonly clock: ClockService,
    protected readonly config: ConfigService<Env, true>,
  ) {}

  /** GET /platform-admin/ai-usage. */
  async report(user: AuthUser, query: AiUsageQueryDto): Promise<AiUsageReport> {
    throw new NotImplementedException(
      `TODO(SCRUM-318): chi phí AI ${query.from}–${query.to} cho ${user.id}`,
    );
  }

  /** Ngân sách AI tháng này; dùng trong report. */
  async budget(): Promise<AiBudgetStatus> {
    throw new NotImplementedException(
      'TODO(SCRUM-318): ngân sách AI tháng này',
    );
  }
}
