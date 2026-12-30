// SCRUM-178: ảnh trong câu hỏi ở bài tự làm và báo cáo (BRD RB-155 đến RB-157, RB-16; AC-90 phần bài giao, AC-91).
// Máy e2e không có kho ảnh nên ghi thẳng dòng question_images, URL là dạng dự phòng; mỗi ảnh có bề rộng và mô tả riêng
// để kiểm đúng vị trí. Các bước chạy lần lượt trên cùng một bài giao; dữ liệu do test tạo được xoá ở cuối.
import { randomUUID } from 'node:crypto';
import { CLASSES } from '../support/data';
import { hasDatabase, withDb } from '../support/db';
import { as, expectStatus } from '../support/http';

const describeDb = hasDatabase() ? describe : describe.skip;

const PATH_PREFIX = 'e2e-assignment-images-';

/** Ảnh trong test: bề rộng khác nhau, mô tả theo tên. */
const IMAGES = {
  de: { id: randomUUID(), width: 1600 },
  a: { id: randomUUID(), width: 1001 },
  b: { id: randomUUID(), width: 1002 },
  c: { id: randomUUID(), width: 1003 },
  d: { id: randomUUID(), width: 1004 },
  hinh: { id: randomUUID(), width: 1005 },
  moi: { id: randomUUID(), width: 1006 },
};
type ImageName = keyof typeof IMAGES;

const ref = (name: ImageName) => ({
  imageId: IMAGES[name].id,
  alt: `Mô tả ${name}`,
});
/** Đúng các trường người làm được nhận: không có imageId. */
const seen = (name: ImageName) => ({
  url: expect.any(String),
  urlExpiresAt: expect.any(String),
  width: IMAGES[name].width,
  height: 900,
  alt: `Mô tả ${name}`,
});

// Câu 0: bốn ảnh lựa chọn, lựa chọn C (đáp án đúng) trống chữ. Câu 1: chỉ có ảnh của câu. Câu 2: không có ảnh.
const QUESTIONS = [
  {
    type: 'SINGLE_CHOICE',
    text: 'Cây nào là cây AVL?',
    options: ['Cây A', 'Cây B', '', 'Cây D'],
    correctIndex: 2,
    explanation: 'Hai cây con lệch nhau tối đa 1.',
    image: ref('de'),
    optionImages: [ref('a'), ref('b'), ref('c'), ref('d')],
  },
  {
    type: 'TRUE_FALSE',
    text: 'Hình bên là cây nhị phân tìm kiếm.',
    correct: true,
    image: ref('hinh'),
  },
  {
    type: 'SINGLE_CHOICE',
    text: 'Chiều cao của cây AVL có n nút là?',
    options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
    correctIndex: 1,
  },
];

/** Ảnh của `items` (câu hỏi, kết quả hay thống kê) đúng như lúc giao bài, đúng vị trí; câu không ảnh không có khoá ảnh. */
function expectOriginalImages(items: object[]) {
  expect(items).toHaveLength(QUESTIONS.length);
  expect(items[0]).toMatchObject({
    image: seen('de'),
    optionImages: [seen('a'), seen('b'), seen('c'), seen('d')],
  });
  expect(items[1]).toMatchObject({ image: seen('hinh') });
  expect(items[1]).not.toHaveProperty('optionImages');
  expect(items[2]).not.toHaveProperty('image');
  expect(items[2]).not.toHaveProperty('optionImages');
}

/** Phản hồi không lộ id ảnh hay đường dẫn tệp (RB-157). */
function expectNoImageIds(data: unknown) {
  const body = JSON.stringify(data);
  expect(body).not.toMatch(/imageId|"path"/);
  for (const { id } of Object.values(IMAGES)) expect(body).not.toContain(id);
}

/** Màn làm bài: đủ ảnh, không có id ảnh, không có đáp án hay giải thích (AC-91). */
function expectAttemptView(data: { questions: object[] }) {
  expectOriginalImages(data.questions);
  expect(data.questions[0]).toMatchObject({
    options: ['Cây A', 'Cây B', '', 'Cây D'],
  });
  expectNoImageIds(data);
  expect(JSON.stringify(data)).not.toMatch(/correct|explanation|score/);
}

describeDb('Ảnh trong câu hỏi ở bài tự làm (SCRUM-178)', () => {
  let quizId = '';
  let assignmentId = '';
  let attemptId = '';

  beforeAll(async () => {
    const quiz = await as('ha').post('/quizzes');
    expectStatus(quiz, [201], 'tạo quiz có ảnh để giao');
    quizId = quiz.data.id;
    await withDb(async (db) => {
      for (const { id, width } of Object.values(IMAGES))
        await db.query(
          `insert into question_images (id, quiz_id, path, width, height) values ($1, $2, $3, $4, 900)`,
          [id, quizId, `${PATH_PREFIX}${id}.webp`, width],
        );
    });
    expectStatus(
      await as('ha').put(`/quizzes/${quizId}`, {
        title: 'CSC10004 bài có ảnh',
        description: '',
        version: quiz.data.version,
        questions: QUESTIONS,
      }),
      [200],
      'lưu quiz có ảnh',
    );
    expectStatus(
      await as('ha').post(`/quizzes/${quizId}/publish`, {
        visibility: 'PRIVATE',
      }),
      [200],
      'xuất bản quiz có ảnh, lựa chọn C trống chữ',
    );
    const assignment = await as('ha').post('/assignments', {
      quizId,
      classId: CLASSES.haClass,
    });
    expectStatus(assignment, [201], 'giao quiz có ảnh cho lớp');
    assignmentId = assignment.data.id;
  });

  afterAll(async () => {
    if (!quizId) return;
    await withDb(async (db) => {
      await db.query(`delete from assignments where quiz_id = $1`, [quizId]);
      await db.query(`delete from quizzes where id = $1`, [quizId]);
      await db.query(`delete from question_images where path like $1`, [
        `${PATH_PREFIX}%`,
      ]);
    });
  });

  it('bắt đầu, vào lại, đọc, nộp, nộp lặp: đủ ảnh đúng vị trí; không có imageId, không có đáp án (AC-90, AC-91)', async () => {
    const start = await as('linh').post(
      `/assignments/${assignmentId}/attempts`,
    );
    expectStatus(start, [200], 'Linh bắt đầu bài có ảnh');
    attemptId = start.data.id;
    const save = await as('linh').put(`/attempts/${attemptId}/answers/0`, {
      choice: 2,
      version: start.data.version,
    });
    expectStatus(save, [200], 'Linh chọn lựa chọn chỉ có ảnh');

    const calls = [
      start,
      await as('linh').post(`/assignments/${assignmentId}/attempts`),
      await as('linh').get(`/attempts/${attemptId}`),
      await as('linh').post(`/attempts/${attemptId}/submit`),
      await as('linh').post(`/attempts/${attemptId}/submit`),
    ];
    for (const res of calls) {
      expectStatus(res, [200], 'màn làm bài có ảnh');
      expect(res.data.id).toBe(attemptId);
      expectAttemptView(res.data);
    }
    expect(calls.map((res) => res.data.status)).toEqual([
      'IN_PROGRESS',
      'IN_PROGRESS',
      'IN_PROGRESS',
      'SUBMITTED',
      'SUBMITTED',
    ]);
  });

  it('người khác không đọc được lượt làm, kể cả chủ bài và bạn cùng lớp; chủ lượt đọc được (RB-19)', async () => {
    for (const who of ['ha', 'manh', 'huy'] as const) {
      const res = await as(who).get(`/attempts/${attemptId}`);
      expectStatus(res, [403], `${who} đọc lượt làm của Linh`);
      expect(res.data.code).toBe('NOT_OWNER');
      expect(JSON.stringify(res.data)).not.toContain('Mô tả');
    }
    const owner = await as('linh').get(`/attempts/${attemptId}`);
    expectStatus(owner, [200], 'Linh đọc lượt làm của mình');
    expectAttemptView(owner.data);
  });

  it('chưa đóng bài: kết quả và báo cáo bị từ chối, không có ảnh hay đáp án (AC-91, RB-16)', async () => {
    for (const res of [
      await as('linh').get(`/attempts/${attemptId}/result`),
      await as('ha').get(`/assignments/${assignmentId}/report`),
    ]) {
      expectStatus(res, [409], 'xem kết quả trước khi công bố');
      expect(res.data.code).toBe('RESULT_NOT_PUBLISHED');
      expectNoImageIds(res.data);
      expect(JSON.stringify(res.data)).not.toMatch(/correct|Mô tả/);
    }
  });

  /** Đọc ba nơi hiện ảnh sau khi đóng bài: ảnh đúng như lúc giao. */
  const expectPublishedImages = async () => {
    const attempt = await as('linh').get(`/attempts/${attemptId}`);
    expectStatus(attempt, [200], 'Linh mở lại lượt làm');
    expectAttemptView(attempt.data);

    const result = await as('linh').get(`/attempts/${attemptId}/result`);
    expectStatus(result, [200], 'Linh xem kết quả bài có ảnh');
    expectOriginalImages(result.data.items);
    expect(result.data.items[0]).toMatchObject({
      options: ['Cây A', 'Cây B', '', 'Cây D'],
      choice: 2,
      correctIndex: 2,
    });
    expect(result.data.correctCount).toBe(1);
    expectNoImageIds(result.data);

    const report = await as('ha').get(`/assignments/${assignmentId}/report`);
    expectStatus(report, [200], 'Hà xem báo cáo bài có ảnh');
    expectOriginalImages(report.data.questions);
    expect(report.data.questions[0]).toMatchObject({
      choiceCounts: [0, 0, 1, 0],
      correctIndex: 2,
    });
    expectNoImageIds(report.data);
  };

  it('đóng bài: kết quả của sinh viên và báo cáo của giảng viên có đủ ảnh đúng vị trí (AC-90)', async () => {
    expectStatus(
      await as('ha').post(`/assignments/${assignmentId}/close`),
      [200],
      'Hà đóng bài có ảnh',
    );
    await expectPublishedImages();
  });

  it('đổi ảnh ở quiz qua bản sửa: lượt làm, kết quả, báo cáo vẫn trả ảnh cũ; bài giao mới có ảnh mới (AC-90, RB-157)', async () => {
    const revision = await as('ha').post(`/quizzes/${quizId}/revision`);
    expectStatus(revision, [201], 'tạo bản sửa của quiz có ảnh');
    expectStatus(
      await as('ha').put(`/quizzes/${revision.data.id}`, {
        title: revision.data.title,
        description: '',
        version: revision.data.version,
        questions: [
          {
            ...QUESTIONS[0],
            image: null,
            optionImages: [ref('a'), ref('b'), ref('moi'), ref('d')],
          },
          ...QUESTIONS.slice(1),
        ],
      }),
      [200],
      'đổi ảnh lựa chọn C, gỡ ảnh của câu',
    );
    expectStatus(
      await as('ha').post(`/quizzes/${quizId}/revision/publish`),
      [200],
      'xuất bản bản sửa đổi ảnh',
    );

    await expectPublishedImages();

    const next = await as('ha').post('/assignments', {
      quizId,
      classId: CLASSES.haClass,
    });
    expectStatus(next, [201], 'giao lại quiz sau khi đổi ảnh');
    const attempt = await as('linh').post(
      `/assignments/${next.data.id}/attempts`,
    );
    expectStatus(attempt, [200], 'Linh bắt đầu bài giao lại');
    expect(attempt.data.questions[0]).not.toHaveProperty('image');
    expect(attempt.data.questions[0].optionImages).toEqual([
      seen('a'),
      seen('b'),
      seen('moi'),
      seen('d'),
    ]);
  });
});
