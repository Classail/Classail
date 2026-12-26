// Quy ước POST 201 (NFR-08, TC-TEC-016, docs/backend/rest-api.md mục 1): tạo tài nguyên đơn trả 201 kèm
// header Location trỏ đúng URL GET của tài nguyên vừa tạo, và trình duyệt khác origin đọc được qua CORS.
import { CLASSES, QUIZZES } from '../support/data';
import { hasDatabase } from '../support/db';
import { as, expectStatus } from '../support/http';

const describeDb = hasDatabase() ? describe : describe.skip;

describeDb('Header Location cho route POST tạo tài nguyên mới (NFR-08)', () => {
  it('POST /quizzes, /classes, /assignments, /live-sessions trả 201 kèm Location đọc lại được bằng GET và mở qua CORS', async () => {
    const origin = (process.env['WEB_ORIGIN'] ?? 'http://localhost:3000')
      .split(',')[0]
      .trim();

    const quizRes = await as('ha').post(
      '/quizzes',
      {},
      { headers: { Origin: origin } },
    );
    if (!expectStatus(quizRes, [201], 'tạo quiz nháp kiểm tra header Location'))
      return;
    expect(quizRes.headers['location']).toBe(
      `/api/v1/quizzes/${quizRes.data.id}`,
    );
    const exposed = String(
      quizRes.headers['access-control-expose-headers'] ?? '',
    ).toLowerCase();
    expect(exposed).toContain('location');
    expect(exposed).toContain('retry-after');

    const fetchedQuiz = await as('ha').get(`/quizzes/${quizRes.data.id}`);
    expect(fetchedQuiz.status).toBe(200);
    expect(fetchedQuiz.data.id).toBe(quizRes.data.id);

    const classRes = await as('ha').post('/classes', {
      name: 'CSC10004 · Kiểm thử Location',
      kind: 'CLASS',
    });
    if (!expectStatus(classRes, [201], 'tạo lớp kiểm tra header Location'))
      return;
    expect(classRes.headers['location']).toBe(
      `/api/v1/classes/${classRes.data.id}`,
    );

    const assignmentRes = await as('ha').post('/assignments', {
      quizId: QUIZZES.cppPrivate,
      classId: CLASSES.haClass,
    });
    if (
      !expectStatus(assignmentRes, [201], 'giao bài kiểm tra header Location')
    )
      return;
    expect(assignmentRes.headers['location']).toBe(
      `/api/v1/assignments/${assignmentRes.data.id}`,
    );

    const liveRes = await as('ha').post('/live-sessions', {
      quizId: QUIZZES.cppPrivate,
      kind: 'OPEN',
      advanceMode: 'TEACHER',
      questionDuration: 120,
    });
    if (
      !expectStatus(liveRes, [201], 'tạo phiên live kiểm tra header Location')
    )
      return;
    expect(liveRes.headers['location']).toBe(
      `/api/v1/live-sessions/${liveRes.data.id}`,
    );

    const enroll = await as('minh').post('/class-enrollments', {
      code: CLASSES.haCode,
    });
    if (
      !expectStatus(enroll, [200], 'vào lớp bằng mã trả 200 không đặt Location')
    )
      return;
    expect(enroll.headers['location']).toBeUndefined();
  });
});
