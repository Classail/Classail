// SCRUM-53: luồng bài tự làm thành công từ giao bài đến xem kết quả (AC-04, AC-05, AC-07, AC-12).
// Mã lỗi theo JSDoc "Quy tắc" ở apps/api/src/modules/assignments/assignments.service.ts và assignments.policy.ts.
// Các bước trong một describe chạy lần lượt và dùng chung bài giao tạo ở bước đầu; bài do test tạo được
// fixtures.ts xoá ở lần chạy sau. Không đụng bài giao cố định ASSIGNMENTS.haOpen của các tệp khác.
import { ACCOUNTS, CLASSES, EMAILS, QUIZZES } from '../support/data';
import { count, hasDatabase } from '../support/db';
import { as, expectStatus } from '../support/http';

const describeDb = hasDatabase() ? describe : describe.skip;

/** Phần AttemptView (@classail/contracts) mà test dùng; api-e2e không phụ thuộc thư viện contracts. */
interface AttemptView {
  id: string;
  version: number;
  questions: unknown[];
  answers: (number | null)[];
}

/** Bước trước phải chạy xong (đã tạo bài, đã bắt đầu lượt) thì bước sau mới có ý nghĩa. */
function need<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined)
    throw new Error(`Thiếu ${what}: bước trước chưa chạy được.`);
  return value;
}

/** Quiz C++ của Hà có 4 câu; đáp án đúng 0, 1, 3, 0 (fixtures.ts, CPP_QUESTIONS). */
const QUESTION_COUNT = 4;

describeDb('Người vào lớp sau khi giao bài (RB-146)', () => {
  it('giao bài đồng thời với vào lớp; mở lại bổ sung người còn thiếu', async () => {
    const classroom = await as('ha').post('/classes', {
      name: 'CSC10004 · Người vào sau',
      kind: 'CLASS',
    });
    expect(classroom.status).toBe(201);
    const assign = () =>
      as('ha').post('/assignments', {
        quizId: QUIZZES.cppPrivate,
        classId: classroom.data.id,
      });
    const closed = await assign();
    const open = await assign();
    expect(closed.status).toBe(201);
    expect(open.status).toBe(201);
    const closedPath = `/assignments/${closed.data.id}`;
    expect((await as('ha').post(`${closedPath}/close`)).status).toBe(200);
    const [joined, concurrent] = await Promise.all([
      as('linh').post('/class-enrollments', { code: classroom.data.code }),
      assign(),
    ]);
    expect(joined.status).toBe(200);
    expect(concurrent.status).toBe(201);
    for (const assignment of [open, concurrent]) {
      const path = `/assignments/${assignment.data.id}`;
      const detail = await as('ha').get(path);
      expect(detail.data).toMatchObject({
        recipientCount: 1,
        submittedCount: 0,
      });
      expect((await as('linh').post(`${path}/attempts`)).status).toBe(200);
    }
    expect((await as('ha').get(closedPath)).data.recipientCount).toBe(0);
    const book = await as('ha').get(`/classes/${classroom.data.id}/gradebook`);
    expect(book.data.rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          accountId: ACCOUNTS.linh,
          cells: [null],
          average10: null,
        }),
      ]),
    );
    const reopened = await as('ha').patch(closedPath, { status: 'OPEN' });
    expect(reopened.data).toMatchObject({
      recipientCount: 1,
      submittedCount: 0,
    });
    expect((await as('linh').post(`${closedPath}/attempts`)).status).toBe(200);
    const imported = await as('ha').post(
      `/classes/${classroom.data.id}/members/import`,
      {
        students: [
          { studentId: '20129003', name: 'Trần Minh', email: EMAILS.minh },
        ],
      },
    );
    expect([200, 201]).toContain(imported.status);
    expect((await as('minh').post(`${closedPath}/attempts`)).status).toBe(200);
    const removed = await as('ha').delete(
      `/classes/${classroom.data.id}/members/${ACCOUNTS.minh}`,
    );
    expect(removed.status).toBe(204);
    expect((await as('ha').get(closedPath)).data.recipientCount).toBe(2);
    const rejoined = await as('minh').post('/class-enrollments', {
      code: classroom.data.code,
    });
    expect(rejoined.status).toBe(200);
    expect((await as('ha').get(closedPath)).data.recipientCount).toBe(2);
  });
});

describeDb('Bài tự làm: luồng thành công (SCRUM-53)', () => {
  describe('Giao cho lớp, làm, nộp, đóng, xem kết quả', () => {
    let assignmentId: string | null = null;
    let linh: AttemptView | null = null;
    let manh: AttemptView | null = null;

    it('Hà giao quiz cho lớp A: cả 5 thành viên được giao, chưa ai bắt đầu (RB-22, RB-30)', async () => {
      const res = await as('ha').post('/assignments', {
        quizId: QUIZZES.cppPrivate,
        classId: CLASSES.haClass,
      });
      if (!expectStatus(res, [201], 'Hà giao quiz C++ cho lớp A')) return;
      assignmentId = res.data.id;
      expect(res.data).toMatchObject({
        status: 'OPEN',
        classId: CLASSES.haClass,
        quizId: QUIZZES.cppPrivate,
        recipientCount: 5,
        submittedCount: 0,
        completionRate: 0,
        questionCount: QUESTION_COUNT,
      });
      expect(
        res.data.recipients.map((r: { accountId: string }) => r.accountId),
      ).toEqual(
        expect.arrayContaining([
          ACCOUNTS.minh,
          ACCOUNTS.trang,
          ACCOUNTS.linh,
          ACCOUNTS.manh,
          ACCOUNTS.chi,
        ]),
      );
      expect(
        res.data.recipients.every(
          (r: { status: string }) => r.status === 'NOT_STARTED',
        ),
      ).toBe(true);
    });

    it('Linh bắt đầu hai lần vẫn ra một lượt, không có đáp án đúng (RB-11, RB-16, AC-04)', async () => {
      const id = need(assignmentId, 'bài giao');
      const first = await as('linh').post(`/assignments/${id}/attempts`);
      if (!expectStatus(first, [200], 'Linh bắt đầu làm bài')) return;
      const again = await as('linh').post(`/assignments/${id}/attempts`);
      if (!expectStatus(again, [200], 'Linh bắt đầu lại ở thiết bị khác'))
        return;

      linh = first.data as AttemptView;
      expect(again.data.id).toBe(linh.id);
      expect(linh).toMatchObject({
        assignmentId: id,
        status: 'IN_PROGRESS',
        assignmentStatus: 'OPEN',
        currentIndex: 0,
        submittedAt: null,
      });
      expect(linh.questions).toHaveLength(QUESTION_COUNT);
      expect(linh.answers).toEqual([null, null, null, null]);
      expect(JSON.stringify(first.data)).not.toMatch(/correctIndex/);
      expect(
        await count(`attempts where assignment_id = $1 and account_id = $2`, [
          id,
          ACCOUNTS.linh,
        ]),
      ).toBe(1);
    });

    it('lưu đáp án theo version: khớp thì version + 1, version cũ bị chặn (RB-13, S-08)', async () => {
      const attempt = need(linh, 'lượt của Linh');
      const url = (i: number) => `/attempts/${attempt.id}/answers/${i}`;
      let version = attempt.version;

      // Linh chọn 0 (đúng), 1 (đúng), 0 (sai), 0 (đúng) rồi bỏ chọn câu cuối.
      for (const [index, choice] of [
        [0, 0],
        [1, 1],
        [2, 0],
        [3, 0],
        [3, null],
      ] as const) {
        const res = await as('linh').put(url(index), { choice, version });
        if (!expectStatus(res, [200], `Linh lưu câu ${index} = ${choice}`))
          return;
        expect(res.data.version).toBe(version + 1);
        version = res.data.version;
      }

      const stale = await as('linh').put(url(2), {
        choice: 2,
        version: attempt.version,
      });
      if (expectStatus(stale, [409], 'Linh lưu với version cũ'))
        expect(stale.data.code).toBe('VERSION_CONFLICT');

      const outOfRange = await as('linh').put(url(QUESTION_COUNT), {
        choice: 0,
        version,
      });
      if (expectStatus(outOfRange, [400], 'Linh lưu câu ngoài phạm vi'))
        expect(outOfRange.data.code).toBe('VALIDATION_FAILED');

      // Version cũ không ghi đè im lặng: câu 2 vẫn là lựa chọn đã lưu.
      const read = await as('linh').get(`/attempts/${attempt.id}`);
      if (!expectStatus(read, [200], 'Linh đọc lại lượt làm')) return;
      expect(read.data.answers).toEqual([0, 1, 0, null]);
      expect(read.data.version).toBe(version);
      linh = read.data;
    });

    it('nhớ câu đang xem không đổi version (RB-13)', async () => {
      const attempt = need(linh, 'lượt của Linh');
      const res = await as('linh').patch(`/attempts/${attempt.id}`, {
        currentIndex: 2,
      });
      if (!expectStatus(res, [204], 'Linh nhớ câu đang xem')) return;

      const read = await as('linh').get(`/attempts/${attempt.id}`);
      if (!expectStatus(read, [200], 'Linh mở lại lượt làm')) return;
      expect(read.data.currentIndex).toBe(2);
      expect(read.data.version).toBe(attempt.version);
    });

    it('chưa đóng bài thì chưa xem được kết quả (RB-16)', async () => {
      const attempt = need(linh, 'lượt của Linh');
      const res = await as('linh').get(`/attempts/${attempt.id}/result`);
      if (expectStatus(res, [409], 'Linh xem kết quả khi bài còn mở'))
        expect(res.data.code).toBe('RESULT_NOT_PUBLISHED');
    });

    it('nộp hai lần ra cùng một lượt, nộp xong thì khoá sửa (RB-14, AC-05)', async () => {
      const attempt = need(linh, 'lượt của Linh');
      const first = await as('linh').post(`/attempts/${attempt.id}/submit`);
      if (!expectStatus(first, [200], 'Linh nộp bài')) return;
      const again = await as('linh').post(`/attempts/${attempt.id}/submit`);
      if (!expectStatus(again, [200], 'Linh nộp lặp')) return;

      expect(first.data).toMatchObject({ id: attempt.id, status: 'SUBMITTED' });
      expect(again.data).toMatchObject({
        id: attempt.id,
        status: 'SUBMITTED',
        submittedAt: first.data.submittedAt,
        version: first.data.version,
      });
      expect(JSON.stringify(first.data)).not.toMatch(/correctIndex|score/);

      const save = await as('linh').put(`/attempts/${attempt.id}/answers/3`, {
        choice: 0,
        version: first.data.version,
      });
      if (expectStatus(save, [409], 'Linh lưu đáp án sau khi nộp'))
        expect(save.data.code).toBe('ATTEMPT_SUBMITTED');

      const move = await as('linh').patch(`/attempts/${attempt.id}`, {
        currentIndex: 0,
      });
      if (expectStatus(move, [409], 'Linh đổi câu đang xem sau khi nộp'))
        expect(move.data.code).toBe('ATTEMPT_SUBMITTED');
    });

    it('Hà thấy tiến độ từng người trước khi đóng (T-08, RB-30)', async () => {
      const id = need(assignmentId, 'bài giao');
      const start = await as('manh').post(`/assignments/${id}/attempts`);
      if (!expectStatus(start, [200], 'Mạnh bắt đầu làm bài')) return;
      manh = start.data as AttemptView;
      const save = await as('manh').put(`/attempts/${manh.id}/answers/0`, {
        choice: 0,
        version: manh.version,
      });
      expectStatus(save, [200], 'Mạnh lưu câu 0');

      const res = await as('ha').get(`/assignments/${id}`);
      if (!expectStatus(res, [200], 'Hà theo dõi bài')) return;
      const byId = Object.fromEntries(
        res.data.recipients.map(
          (r: { accountId: string; status: string; answeredCount: number }) => [
            r.accountId,
            r,
          ],
        ),
      );
      expect(byId[ACCOUNTS.linh]).toMatchObject({
        status: 'SUBMITTED',
        answeredCount: 3,
      });
      expect(byId[ACCOUNTS.manh]).toMatchObject({
        status: 'IN_PROGRESS',
        answeredCount: 1,
      });
      expect(byId[ACCOUNTS.chi]).toMatchObject({
        status: 'NOT_STARTED',
        answeredCount: 0,
      });
      expect(res.data).toMatchObject({ submittedCount: 1, completionRate: 20 });
    });

    it('đóng bài chốt lượt đang làm, không tạo lượt cho người chưa bắt đầu (RB-12, RB-15, AC-05)', async () => {
      const id = need(assignmentId, 'bài giao');
      const res = await as('ha').post(`/assignments/${id}/close`);
      if (!expectStatus(res, [200], 'Hà đóng bài')) return;
      expect(res.data).toMatchObject({
        status: 'CLOSED',
        recipientCount: 5,
        submittedCount: 2,
        completionRate: 40,
      });
      expect(res.data.closedAt).not.toBeNull();
      const statuses = Object.fromEntries(
        res.data.recipients.map((r: { accountId: string; status: string }) => [
          r.accountId,
          r.status,
        ]),
      );
      expect(statuses).toEqual({
        [ACCOUNTS.minh]: 'NOT_STARTED',
        [ACCOUNTS.trang]: 'NOT_STARTED',
        [ACCOUNTS.linh]: 'SUBMITTED',
        [ACCOUNTS.manh]: 'AUTO_CLOSED',
        [ACCOUNTS.chi]: 'NOT_STARTED',
      });
      expect(await count(`attempts where assignment_id = $1`, [id])).toBe(2);

      const again = await as('ha').post(`/assignments/${id}/close`);
      if (expectStatus(again, [409], 'Hà đóng bài lần hai'))
        expect(again.data.code).toBe('ASSIGNMENT_CLOSED');
    });

    it('sau khi đóng: không lưu, không nộp, người chưa bắt đầu không vào được (RB-15, RB-20)', async () => {
      const id = need(assignmentId, 'bài giao');
      const attempt = need(manh, 'lượt của Mạnh');
      const save = await as('manh').put(`/attempts/${attempt.id}/answers/1`, {
        choice: 1,
        version: attempt.version + 1,
      });
      if (expectStatus(save, [409], 'Mạnh lưu đáp án sau khi đóng'))
        expect(save.data.code).toBe('ASSIGNMENT_CLOSED');

      const submit = await as('manh').post(`/attempts/${attempt.id}/submit`);
      if (expectStatus(submit, [409], 'Mạnh nộp sau khi đóng'))
        expect(submit.data.code).toBe('ASSIGNMENT_CLOSED');

      const late = await as('chi').post(`/assignments/${id}/attempts`);
      if (expectStatus(late, [409], 'Chi bắt đầu sau khi đóng'))
        expect(late.data.code).toBe('ASSIGNMENT_CLOSED');
      expect(
        await count(`attempts where assignment_id = $1 and account_id = $2`, [
          id,
          ACCOUNTS.chi,
        ]),
      ).toBe(0);

      // Đã có lượt thì bắt đầu lại vẫn trả lượt cũ, kể cả khi bài đã đóng (RB-11).
      const reopen = await as('linh').post(`/assignments/${id}/attempts`);
      if (expectStatus(reopen, [200], 'Linh mở lại bài đã đóng'))
        expect(reopen.data).toMatchObject({
          id: need(linh, 'lượt của Linh').id,
          status: 'SUBMITTED',
          assignmentStatus: 'CLOSED',
        });
    });

    it('kết quả công bố sau khi đóng, phân biệt đã nộp với bị chốt (RB-16, RB-17, RB-18)', async () => {
      const linhAttempt = need(linh, 'lượt của Linh');
      const res = await as('linh').get(`/attempts/${linhAttempt.id}/result`);
      if (!expectStatus(res, [200], 'Linh xem kết quả')) return;
      // Đúng câu 0, 1; sai câu 2; bỏ trống câu 3: 200 điểm, 50%.
      expect(res.data).toMatchObject({
        attemptId: linhAttempt.id,
        status: 'SUBMITTED',
        correctCount: 2,
        questionCount: QUESTION_COUNT,
        score: 200,
        accuracy: 50,
      });
      expect(
        res.data.items.map((i: { choice: number | null }) => i.choice),
      ).toEqual([0, 1, 0, null]);
      expect(
        res.data.items.map((i: { correctIndex: number }) => i.correctIndex),
      ).toEqual([0, 1, 3, 0]);

      const manhAttempt = need(manh, 'lượt của Mạnh');
      const auto = await as('manh').get(`/attempts/${manhAttempt.id}/result`);
      if (!expectStatus(auto, [200], 'Mạnh xem kết quả lượt bị chốt')) return;
      expect(auto.data).toMatchObject({
        status: 'AUTO_CLOSED',
        correctCount: 1,
        score: 100,
        accuracy: 25,
      });
    });

    it('người học thấy số câu đúng ở danh sách bài sau khi đóng (S-01, RB-16)', async () => {
      const id = need(assignmentId, 'bài giao');
      const res = await as('linh').get('/me/assignments');
      if (!expectStatus(res, [200], 'Linh xem bài được giao')) return;
      const mine = res.data.find((a: { id: string }) => a.id === id);
      expect(mine).toMatchObject({
        status: 'CLOSED',
        attemptStatus: 'SUBMITTED',
        answeredCount: 3,
        correctCount: 2,
      });
    });

    it('người ngoài lớp và người khác không làm hay xem được (RB-19, RB-46)', async () => {
      const id = need(assignmentId, 'bài giao');
      // Vinh là quản trị HCMUS, không làm bài (RB-43).
      const vinh = await as('vinh').post(`/assignments/${id}/attempts`);
      if (expectStatus(vinh, [403], 'Vinh bắt đầu bài của lớp A'))
        expect(vinh.data.code).toBe('REGULAR_ACCOUNT_ONLY');

      const other = await as('manh').get(
        `/attempts/${need(linh, 'lượt của Linh').id}/result`,
      );
      if (expectStatus(other, [403], 'Mạnh xem kết quả của Linh'))
        expect(other.data.code).toBe('NOT_OWNER');
    });
  });

  describe('Giao bằng link', () => {
    let assignmentId: string | null = null;

    it('giao bằng link: danh sách rỗng, ai bắt đầu thì được thêm vào (T-04, RB-46)', async () => {
      const res = await as('ha').post('/assignments', {
        quizId: QUIZZES.cppPrivate,
        classId: null,
        timeLimitMinutes: 15,
      });
      if (!expectStatus(res, [201], 'Hà giao quiz C++ bằng link')) return;
      assignmentId = res.data.id;
      expect(res.data).toMatchObject({
        classId: null,
        className: null,
        recipientCount: 0,
        recipients: [],
      });

      // Trước khi bắt đầu đã biết giới hạn giờ, và chỉ xem thì chưa có lượt (S-03, RB-109, SCRUM-415).
      const before = await as('dat').get(`/me/assignments/${assignmentId}`);
      if (expectStatus(before, [200], 'Đạt xem bài trước khi bắt đầu'))
        expect(before.data).toMatchObject({
          id: assignmentId,
          title: res.data.title,
          timeLimitMinutes: 15,
          attemptId: null,
        });

      // Đạt là người học HCMUS không ở lớp A: có link là làm được.
      const start = await as('dat').post(
        `/assignments/${assignmentId}/attempts`,
      );
      if (!expectStatus(start, [200], 'Đạt bắt đầu bài giao bằng link')) return;
      expect(start.data.status).toBe('IN_PROGRESS');

      const detail = await as('ha').get(`/assignments/${assignmentId}`);
      if (!expectStatus(detail, [200], 'Hà theo dõi bài giao bằng link'))
        return;
      expect(detail.data.recipientCount).toBe(1);
      expect(detail.data.recipients).toEqual([
        expect.objectContaining({
          accountId: ACCOUNTS.dat,
          status: 'IN_PROGRESS',
        }),
      ]);

      const mine = await as('dat').get('/me/assignments');
      if (expectStatus(mine, [200], 'Đạt xem bài được giao'))
        expect(
          mine.data.some((a: { id: string }) => a.id === assignmentId),
        ).toBe(true);
    });

    it('bài giao bằng link đã đóng thì người mới không bắt đầu được (RB-20)', async () => {
      const id = need(assignmentId, 'bài giao bằng link');
      const close = await as('ha').post(`/assignments/${id}/close`);
      if (!expectStatus(close, [200], 'Hà đóng bài giao bằng link')) return;
      expect(close.data).toMatchObject({
        status: 'CLOSED',
        recipientCount: 1,
        submittedCount: 1,
        completionRate: 100,
      });

      const late = await as('chi').post(`/assignments/${id}/attempts`);
      if (expectStatus(late, [409], 'Chi bắt đầu bài link đã đóng'))
        expect(late.data.code).toBe('ASSIGNMENT_CLOSED');
      expect(
        await count(
          `assignment_recipients where assignment_id = $1 and account_id = $2`,
          [id, ACCOUNTS.chi],
        ),
      ).toBe(0);
    });
  });
});
