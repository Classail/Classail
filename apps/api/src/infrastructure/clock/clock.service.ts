import { Injectable } from '@nestjs/common';

/**
 * Giờ máy chủ (Adapter). Mọi so sánh thời gian (timer live, hạn lời mời, khoá câu) gọi `clock.now()`
 * thay cho `new Date()`, để test đặt được giờ cố định và để không bao giờ dùng giờ máy khách (NFR-09).
 *
 * @example Trong test: { provide: ClockService, useValue: { now: () => new Date('2026-11-07T08:00:00Z') } }
 */
@Injectable()
export class ClockService {
  now(): Date {
    return new Date();
  }
}
