// Giới hạn tần suất (NFR-10, RB-70, RATE_LIMITS ở @classail/contracts): vượt ngưỡng thì 429 RATE_LIMITED kèm
// Retry-After, và web (khác origin) đọc được Retry-After qua CORS.
// Dùng khoá exportData (3 lần mỗi giờ, đếm theo tài khoản) với tài khoản `chi`: không bộ test nào khác tải dữ liệu
// của chi, nên bộ đếm không ảnh hưởng test khác. API giữ bộ đếm tới khi tắt (hay một giờ nếu có Redis), nên chạy
// lại ngay có thể gặp 429 từ lần đầu: test chỉ đòi 429 xuất hiện chậm nhất ở lần thứ limit + 1.
import { RATE_LIMITS } from '@classail/contracts';
import type { AxiosResponse } from 'axios';
import { as } from '../support/http';
import { hasDatabase } from '../support/db';

const describeDb = hasDatabase() ? describe : describe.skip;

describeDb('Bảo mật: giới hạn tần suất', () => {
  it('tải dữ liệu quá 3 lần một giờ: 429 RATE_LIMITED kèm Retry-After', async () => {
    const { limit, windowSeconds } = RATE_LIMITS.exportData;
    const statuses: number[] = [];
    let limited: AxiosResponse | undefined;
    for (let i = 0; i <= limit; i++) {
      const res = await as('chi').get('/me/export');
      statuses.push(res.status);
      if (res.status === 429) {
        limited = res;
        break;
      }
      expect(res.status).toBe(200);
    }
    expect(limited).toBeDefined();
    if (!limited) return;
    expect(limited.data).toEqual(
      expect.objectContaining({ status: 429, code: 'RATE_LIMITED' }),
    );
    const retryAfter = Number(limited.headers['retry-after']);
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(windowSeconds);
  });

  it('web khác origin đọc được Retry-After (CORS expose)', async () => {
    const origin = (process.env['WEB_ORIGIN'] ?? 'http://localhost:3000')
      .split(',')[0]
      .trim();
    const res = await as('chi').get('/me/export', {
      headers: { Origin: origin },
    });
    expect(res.headers['access-control-allow-origin']).toBe(origin);
    expect(
      String(res.headers['access-control-expose-headers']).toLowerCase(),
    ).toContain('retry-after');
  });
});
