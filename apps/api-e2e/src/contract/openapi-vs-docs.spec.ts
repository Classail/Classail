// Hợp đồng API (docs/testing/e2e.md mục 5): danh sách route API thật sự có (Swagger
// /api/docs-json) phải khớp danh sách endpoint ở docs/backend/rest-api.md, và mọi lỗi trả cùng một dạng
// ProblemDetails của @classail/contracts. Thêm route mà quên tài liệu, hay tài liệu ghi route không còn, đều đỏ.
import { ERROR_CODES } from '@classail/contracts';
import { anon, as } from '../support/http';
import {
  docEndpoints,
  endpointKey,
  openApiEndpoints,
} from '../support/openapi';

describe('Hợp đồng: Swagger khớp rest-api.md', () => {
  it('mọi route của API đều có trong rest-api.md và ngược lại', async () => {
    const api = await openApiEndpoints();
    const docs = docEndpoints();
    const apiKeys = new Set(api.map(endpointKey));
    const docKeys = new Set(docs.map(endpointKey));

    const undocumented = api.filter((e) => !docKeys.has(endpointKey(e)));
    const removed = docs.filter((e) => !apiKeys.has(endpointKey(e)));
    expect({
      'Có trong API, thiếu ở rest-api.md': undocumented.map(
        (e) => `${e.method} ${e.path}`,
      ),
      'Có ở rest-api.md, API không có': removed.map(
        (e) => `${e.method} ${e.path}`,
      ),
    }).toEqual({
      'Có trong API, thiếu ở rest-api.md': [],
      'Có ở rest-api.md, API không có': [],
    });
  });

  it('rest-api.md không ghi một endpoint hai lần', () => {
    const seen = new Map<string, number>();
    for (const e of docEndpoints())
      seen.set(endpointKey(e), (seen.get(endpointKey(e)) ?? 0) + 1);
    expect([...seen].filter(([, n]) => n > 1).map(([k]) => k)).toEqual([]);
  });
});

describe('Hợp đồng: dạng lỗi ProblemDetails', () => {
  const codes = new Set<string>(Object.values(ERROR_CODES));

  function expectProblem(body: unknown, status: number) {
    expect(body).toEqual(
      expect.objectContaining({
        type: expect.any(String),
        title: expect.any(String),
        status,
        code: expect.any(String),
      }),
    );
    expect(codes.has((body as { code: string }).code)).toBe(true);
  }

  it('route không tồn tại: 404 dạng ProblemDetails', async () => {
    const res = await anon().get('/khong-ton-tai');
    expect(res.status).toBe(404);
    expectProblem(res.data, 404);
  });

  it('chưa đăng nhập: 401 dạng ProblemDetails', async () => {
    const res = await anon().get('/me');
    expect(res.status).toBe(401);
    expectProblem(res.data, 401);
  });

  it('body sai: 400 kèm danh sách trường lỗi', async () => {
    const res = await as('ha').post('/organizations', {});
    expect(res.status).toBe(400);
    expectProblem(res.data, 400);
    expect(res.data.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          field: expect.any(String),
          message: expect.any(String),
        }),
      ]),
    );
  });
});
