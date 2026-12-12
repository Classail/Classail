import axios from 'axios';

describe('GET /api/v1/health', () => {
  it('trả trạng thái API', async () => {
    const res = await axios.get(`/api/v1/health`);

    expect(res.status).toBe(200);
    expect(res.data).toMatchObject({ status: 'ok' });
    // Commit đang chạy (F82): e2e không đặt GIT_COMMIT nên null, nhưng khoá luôn có.
    expect(res.data).toHaveProperty('commit');
  });
});
