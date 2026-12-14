import { hasDatabase } from '../support/db';
import { as, expectStatus } from '../support/http';

const describeDb = hasDatabase() ? describe : describe.skip;

describeDb('Lưu quiz kích thước lớn (RB-01, RB-02)', () => {
  it('lưu được quiz hợp lệ khi JSON lớn hơn 100 KiB', async () => {
    const created = await as('ha').post('/quizzes');
    if (!expectStatus(created, [201], 'tạo quiz nháp để kiểm tra body lớn'))
      return;

    const body = {
      title: 'CSC10004 kiểm thử giới hạn body',
      description: '',
      questions: Array.from({ length: 100 }, () => ({
        text: 'a'.repeat(500),
        options: Array.from({ length: 4 }, () => 'b'.repeat(200)),
        correctIndex: 0,
      })),
      version: created.data.version as number,
    };
    expect(Buffer.byteLength(JSON.stringify(body), 'utf8')).toBeGreaterThan(
      100 * 1024,
    );

    const saved = await as('ha').put(`/quizzes/${created.data.id}`, body);
    if (!expectStatus(saved, [200], 'lưu quiz hợp lệ lớn hơn 100 KiB')) return;
    expect(saved.data.version).toBe(created.data.version + 1);
    expect(saved.data.questions).toHaveLength(100);
  });

  it('body vượt 2 MiB trả lỗi RFC 9457 bằng tiếng Việt', async () => {
    const oversized = await as('ha').put(
      '/quizzes/00000000-0000-4000-8000-000000000001',
      { content: 'x'.repeat(2 * 1024 * 1024) },
    );

    expect(oversized.status).toBe(413);
    expect(oversized.headers['content-type']).toContain(
      'application/problem+json',
    );
    expect(oversized.data).toMatchObject({
      status: 413,
      code: 'VALIDATION_FAILED',
      detail: 'Dữ liệu gửi lên quá lớn.',
    });
  });
});
