// Bảo mật (docs/testing/e2e.md mục 5): gọi mọi route của API mà không đăng nhập.
// Route không ghi "Mở" ở cột Quyền của rest-api.md phải trả 401 trước khi đọc tham số hay body, nên không lộ việc
// tài nguyên có tồn tại (RB-19). Không route nào được trả 5xx với đầu vào rác.
// Danh sách route lấy từ Swagger nên route thêm sau này tự được kiểm, không cần sửa test.
import { LIVE } from '../support/data';
import { hasDatabase } from '../support/db';
import { anon } from '../support/http';
import {
  docEndpoints,
  endpointKey,
  fillPath,
  openApiEndpoints,
} from '../support/openapi';

/**
 * Cột Quyền mở cho khách: "Mở", "Mở (cả live lớp, RB-58)". Route của người tham gia live ("Khách") dùng
 * X-Participant-Token thay cho đăng nhập: không có token thì cũng 401.
 */
const isOpen = (access?: string) => !!access && /^Mở(\s|$)/.test(access);

/**
 * Route trả mã khác 401 khi chưa đăng nhập, kèm lý do đã xét. Thêm vào đây phải ghi lý do; không có lý do thì sửa
 * API cho đúng.
 */
const KNOWN: Record<string, { status: number; reason: string }> = {
  'GET /live-sessions/{}/leaderboard': {
    status: 404,
    reason:
      'Tìm phiên trước khi xét token: phiên không có thì 404, phiên có thì 401. Id phiên là UUID ngẫu nhiên nên ' +
      'không dò được phiên nào tồn tại.',
  },
};

describe('Bảo mật: gọi API khi chưa đăng nhập', () => {
  it('route cần đăng nhập trả 401, không route nào trả 5xx', async () => {
    const api = await openApiEndpoints();
    const access = new Map(
      docEndpoints().map((e) => [endpointKey(e), e.access]),
    );
    const client = anon();

    const leaks: string[] = [];
    const crashes: string[] = [];
    for (const e of api) {
      const open = isOpen(access.get(endpointKey(e)));
      const res = await client.request({
        method: e.method,
        url: fillPath(e.path),
        data: e.method === 'GET' || e.method === 'DELETE' ? undefined : {},
      });
      const line = `${e.method} ${e.path} → ${res.status}`;
      if (res.status >= 500 && res.status !== 501) crashes.push(line);
      const known = KNOWN[endpointKey(e)];
      if (!open && res.status !== 401 && res.status !== known?.status)
        leaks.push(line);
    }
    expect({ 'Không đăng nhập vẫn qua': leaks, 'Lỗi 5xx': crashes }).toEqual({
      'Không đăng nhập vẫn qua': [],
      'Lỗi 5xx': [],
    });
  });

  const itDb = hasDatabase() ? it : it.skip;

  itDb('token người tham gia sai không đọc được gì của phiên', async () => {
    const sessionId = LIVE.running.id;
    const res = await anon().get(
      `/live-sessions/${sessionId}/participants/me`,
      {
        headers: { 'X-Participant-Token': 'khong-ton-tai' },
      },
    );
    // Token không thuộc phiên: 404 PARTICIPANT_NOT_FOUND, giống token của phòng khác (rest-api.md, mục Live).
    expect([401, 404]).toContain(res.status);
    expect(res.data).not.toHaveProperty('participantId');
  });
});
