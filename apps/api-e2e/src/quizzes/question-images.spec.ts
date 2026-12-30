// SCRUM-178: ảnh trong câu hỏi khi soạn quiz (BRD RB-155 đến RB-157, DR-42; AC-90). Máy e2e không có kho ảnh nên phần
// lưu tệp, ký URL thử ở test đơn vị; ở đây ghi thẳng dòng question_images rồi thử lưu, bản sửa và vòng đời của dòng.
import { randomUUID } from 'node:crypto';
import { ACCOUNTS, QUIZZES } from '../support/data';
import { count, hasDatabase, withDb } from '../support/db';
import { as, expectStatus } from '../support/http';

const describeDb = hasDatabase() ? describe : describe.skip;

const PATH_PREFIX = 'e2e-question-images-';

const addImage = (quizId: string, ageHours = 0): Promise<string> =>
  withDb(async (db) => {
    const id = randomUUID();
    await db.query(
      `insert into question_images (id, quiz_id, path, width, height, last_used_at)
       values ($1, $2, $3, 1600, 900, now() - make_interval(hours => $4::int))`,
      [id, quizId, `${PATH_PREFIX}${id}.webp`, ageHours],
    );
    return id;
  });

/** Quiz đang gắn và số giờ từ lần dùng cuối; null khi dòng không còn. */
const imageRow = (
  id: string,
): Promise<{ quiz_id: string | null; age: number } | null> =>
  withDb(async (db) => {
    const { rows } = await db.query(
      `select quiz_id, (extract(epoch from now() - last_used_at) / 3600)::float as age from question_images where id = $1`,
      [id],
    );
    return rows[0] ?? null;
  });

const cleanUp = () =>
  withDb((db) =>
    db.query(`delete from question_images where path like $1`, [
      `${PATH_PREFIX}%`,
    ]),
  );

const single = {
  type: 'SINGLE_CHOICE',
  text: 'Cây nào là cây AVL?',
  options: ['Cây A', 'Cây B', 'Cây C', 'Cây D'],
  correctIndex: 1,
};

type Quiz = { id: string; version: number; questions: unknown[] };

async function newQuiz(): Promise<Quiz> {
  const res = await as('ha').post('/quizzes');
  expectStatus(res, [201], 'tạo quiz nháp để gắn ảnh');
  return res.data;
}

const save = (quiz: Quiz, questions: object[]) =>
  as('ha').put(`/quizzes/${quiz.id}`, {
    title: 'CSC10004 câu hỏi có ảnh',
    description: '',
    version: quiz.version,
    questions,
  });

const read = async (quizId: string): Promise<Quiz> =>
  (await as('ha').get(`/quizzes/${quizId}`)).data;

const form = (body: string | Uint8Array<ArrayBuffer>, type: string) => {
  const data = new FormData();
  data.append('file', new Blob([body], { type }), 'anh.png');
  return data;
};

/** Ảnh PNG 1x1 hợp lệ. */
const PNG = new Uint8Array(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  ),
);

describeDb('Ảnh trong câu hỏi khi soạn quiz (SCRUM-178)', () => {
  beforeAll(cleanUp);
  afterAll(cleanUp);

  it('tải ảnh: chỉ chủ quiz, quiz còn nháp, tệp đúng loại; không đổi version (TC-03)', async () => {
    const quiz = await newQuiz();
    const url = `/quizzes/${quiz.id}/images`;
    const stranger = await as('huy').post(url, form(PNG, 'image/png'));
    expectStatus(stranger, [403], 'Huy tải ảnh vào quiz của Hà');
    const published = await as('ha').post(
      `/quizzes/${QUIZZES.cppPrivate}/images`,
      form(PNG, 'image/png'),
    );
    expectStatus(published, [409], 'tải ảnh vào quiz đã xuất bản');
    expect(published.data.code).toBe('VERSION_CONFLICT');
    for (const [what, body] of [
      ['PDF đổi đuôi', form('%PDF-1.7', 'image/png')],
      ['quá 2 MB', form(new Uint8Array(2 * 1024 * 1024 + 1), 'image/png')],
      ['thiếu tệp', new FormData()],
    ] as const) {
      const res = await as('ha').post(url, body);
      expectStatus(res, [422], what);
      expect(res.data.code).toBe('QUESTION_IMAGE_INVALID');
    }
    // Máy e2e không có kho ảnh: ảnh hợp lệ dừng ở bước lưu tệp, chưa ghi database. Máy có cấu hình kho thì 201.
    const valid = await as('ha').post(url, form(PNG, 'image/png'));
    expectStatus(valid, [503, 201], 'tải ảnh hợp lệ');
    expect(await count('question_images where quiz_id = $1', [quiz.id])).toBe(
      valid.status === 201 ? 1 : 0,
    );
    expect((await read(quiz.id)).version).toBe(quiz.version);
  });

  it('lưu rồi đọc lại: đủ imageId, mô tả, kích thước, đúng vị trí lựa chọn; câu không ảnh giữ dạng cũ', async () => {
    const quiz = await newQuiz();
    const [first, second] = [await addImage(quiz.id), await addImage(quiz.id)];
    const saved = await save(quiz, [
      {
        ...single,
        options: ['Cây A', '', 'Cây C', 'Cây D'],
        image: { imageId: first, alt: '  Bốn cây nhị phân  ' },
        optionImages: [null, { imageId: second, alt: '' }, null, null],
      },
      single,
    ]);
    expectStatus(saved, [200], 'lưu câu có ảnh');
    const detail = await as('ha').get(`/quizzes/${quiz.id}`);
    for (const { questions } of [saved.data, detail.data]) {
      expect(questions[0].image).toEqual({
        imageId: first,
        alt: 'Bốn cây nhị phân',
        url: expect.any(String),
        urlExpiresAt: expect.any(String),
        width: 1600,
        height: 900,
      });
      expect(questions[0].optionImages).toEqual([
        null,
        expect.objectContaining({ imageId: second, alt: '' }),
        null,
        null,
      ]);
      expect(questions[1]).not.toHaveProperty('image');
      expect(questions[1]).not.toHaveProperty('optionImages');
    }
    const validation = await as('ha').get(`/quizzes/${quiz.id}/validation`);
    expect(validation.data).toEqual({ valid: true, issues: [] });
  });

  it('dữ liệu ảnh sai dạng: 400 đúng trường (TC-05)', async () => {
    const quiz = await newQuiz();
    const ref = { imageId: await addImage(quiz.id), alt: '' };
    for (const [patch, field] of [
      [{ optionImages: [ref, null, null] }, 'questions[1].optionImages'],
      [{ image: { ...ref, alt: 'a'.repeat(201) } }, 'questions[1].image.alt'],
      [{ image: { ...ref, imageId: 'abc' } }, 'questions[1].image.imageId'],
    ] as const) {
      const res = await save(quiz, [single, { ...single, ...patch }]);
      expectStatus(res, [400], `ảnh sai dạng: ${field}`);
      expect(res.data.code).toBe('VALIDATION_FAILED');
      expect(res.data.errors.map((e: { field: string }) => e.field)).toContain(
        field,
      );
    }
  });

  it('ảnh của quiz khác hay không tồn tại: 422 và quiz không đổi gì (TC-04)', async () => {
    const quiz = await newQuiz();
    const mine = await addImage(quiz.id, 30);
    const other = await addImage((await newQuiz()).id);
    const stranger = await addImage(QUIZZES.huyPublic);
    const before = await save(quiz, [
      { ...single, image: { imageId: mine, alt: 'Đề' } },
    ]);
    expectStatus(before, [200], 'lưu ảnh của chính quiz');
    for (const imageId of [other, stranger, randomUUID()]) {
      const res = await save(before.data, [
        { ...single, text: 'Nội dung không được ghi' },
        {
          ...single,
          optionImages: [
            { imageId: mine, alt: '' },
            { imageId, alt: '' },
            null,
            null,
          ],
        },
      ]);
      expectStatus(res, [422], 'lưu ảnh không thuộc quiz');
      expect(res.data.code).toBe('QUESTION_IMAGE_NOT_FOUND');
    }
    const after = await read(quiz.id);
    expect(after.version).toBe(before.data.version);
    expect(after.questions).toEqual(before.data.questions);
  });

  it('bản sửa: dùng được ảnh của quiz gốc, xuất bản xong giữ ảnh kể cả ảnh tải lúc soạn bản sửa (TC-04, TC-07)', async () => {
    const quiz = await newQuiz();
    const old = await addImage(quiz.id);
    expectStatus(
      await save(quiz, [{ ...single, image: { imageId: old, alt: 'Cũ' } }]),
      [200],
      'lưu quiz gốc có ảnh',
    );
    expectStatus(
      await as('ha').post(`/quizzes/${quiz.id}/publish`, {
        visibility: 'PRIVATE',
      }),
      [200],
      'xuất bản quiz gốc',
    );
    const revision = await as('ha').post(`/quizzes/${quiz.id}/revision`);
    expectStatus(revision, [201], 'tạo bản sửa');
    expect(revision.data.questions[0].image).toMatchObject({
      imageId: old,
      alt: 'Cũ',
    });

    // API ghi ảnh tải lúc soạn bản sửa theo quiz gốc (test đơn vị uploadImage).
    const added = await addImage(quiz.id);
    expectStatus(
      await save(revision.data, [
        {
          ...single,
          image: { imageId: old, alt: 'Cũ' },
          optionImages: [{ imageId: added, alt: 'Mới' }, null, null, null],
        },
      ]),
      [200],
      'lưu bản sửa',
    );
    const applied = await as('ha').post(`/quizzes/${quiz.id}/revision/publish`);
    expectStatus(applied, [200], 'xuất bản bản sửa');
    expect(await count('quizzes where id = $1', [revision.data.id])).toBe(0);
    const [question] = (await read(quiz.id)).questions as {
      image: object;
      optionImages: object[];
    }[];
    expect(question.image).toMatchObject({ imageId: old, alt: 'Cũ' });
    expect(question.optionImages[0]).toMatchObject({
      imageId: added,
      alt: 'Mới',
    });
    expect((await imageRow(added))?.quiz_id).toBe(quiz.id);
  });

  it('gỡ ảnh khỏi quiz, xuất bản bản sửa: last_used_at của mọi ảnh thuộc quiz gốc được làm mới; dưới 1 giờ thì giữ', async () => {
    const quiz = await newQuiz();
    const removed = await addImage(quiz.id, 30);
    const recent = await addImage(quiz.id);
    await withDb((db) =>
      db.query(
        `update question_images set last_used_at = now() - interval '30 minutes' where id = $1`,
        [recent],
      ),
    );
    const other = await addImage((await newQuiz()).id, 30);
    const age = async (id: string) => (await imageRow(id))?.age;
    const makeOld = () =>
      withDb((db) =>
        db.query(
          `update question_images set last_used_at = now() - interval '30 hours' where id = $1`,
          [removed],
        ),
      );

    const withImage = await save(quiz, [
      { ...single, image: { imageId: removed, alt: '' } },
    ]);
    expectStatus(withImage, [200], 'gắn ảnh');
    await makeOld();
    expectStatus(await save(withImage.data, [single]), [200], 'gỡ ảnh');
    expect(await age(removed)).toBeLessThan(0.1);
    expect(await age(recent)).toBeCloseTo(0.5, 1);
    expect(await age(other)).toBeGreaterThan(29);

    await as('ha').post(`/quizzes/${quiz.id}/publish`, {
      visibility: 'PRIVATE',
    });
    const revision = await as('ha').post(`/quizzes/${quiz.id}/revision`);
    await makeOld();
    expectStatus(await save(revision.data, [single]), [200], 'lưu bản sửa');
    expect(await age(removed)).toBeLessThan(0.1);
    await makeOld();
    expectStatus(
      await as('ha').post(`/quizzes/${quiz.id}/revision/publish`),
      [200],
      'xuất bản bản sửa',
    );
    expect(await age(removed)).toBeLessThan(0.1);
  });

  it('xoá quiz: dòng ảnh còn, gỡ liên kết và làm mới last_used_at (RB-157)', async () => {
    const quiz = await newQuiz();
    const image = await addImage(quiz.id, 30);
    expectStatus(
      await as('ha').delete(`/quizzes/${quiz.id}`),
      [204],
      'xoá quiz có ảnh',
    );
    const row = await imageRow(image);
    expect(row?.quiz_id).toBeNull();
    expect(row?.age).toBeLessThan(0.1);
  });

  it('ảnh đang bị xoá ở giao dịch khác: lượt lưu chờ rồi trả 422, không có câu trỏ tới ảnh đã xoá', async () => {
    const quiz = await newQuiz();
    const image = await addImage(quiz.id, 30);
    const pending = await withDb(async (db) => {
      await db.query('begin');
      await db.query(`delete from question_images where id = $1`, [image]);
      const saving = save(quiz, [
        { ...single, image: { imageId: image, alt: '' } },
      ]);
      // Chờ tới khi lượt lưu thật sự bị khoá, rồi mới chốt việc xoá.
      const deadline = Date.now() + 5_000;
      let blocked = 0;
      while (blocked === 0 && Date.now() < deadline) {
        blocked = await count(
          `pg_stat_activity where wait_event_type = 'Lock' and query ilike '%question_images%' and datname = current_database()`,
        );
      }
      expect(blocked).toBeGreaterThan(0);
      await db.query('commit');
      return saving.then((res) => ({ res }));
    });
    expectStatus(pending.res, [422], 'lưu ảnh vừa bị xoá');
    expect((await read(quiz.id)).version).toBe(quiz.version);
  });

  it('nhân bản không trỏ tới ảnh của quiz gốc', async () => {
    const quiz = await newQuiz();
    const image = await addImage(quiz.id);
    await save(quiz, [{ ...single, image: { imageId: image, alt: '' } }]);
    const copy = await as('ha').post(`/quizzes/${quiz.id}/duplicate`, {});
    expectStatus(copy, [201], 'nhân bản quiz có ảnh');
    expect(JSON.stringify(copy.data)).not.toContain(image);
    expect(copy.data.id).not.toBe(quiz.id);
    expect(
      await count('quizzes where id = $1 and owner_id = $2', [
        copy.data.id,
        ACCOUNTS.ha,
      ]),
    ).toBe(1);
  });
});
