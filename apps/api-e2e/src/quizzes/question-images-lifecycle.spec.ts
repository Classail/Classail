// SCRUM-178: nhân bản quiz có ảnh và dọn ảnh thừa (BRD RB-157, AC-90), gồm các trình tự tranh chấp, trên Postgres thật.
// Lưu, xuất bản, giao bài, nhân bản đi qua HTTP. Việc dọn không có endpoint nên chạy đúng code của API
// (QuestionImagesService.removeUnused, repository Prisma thật) ở tiến trình riêng, như một bản API thứ hai; chỉ kho tệp là
// giả, để biết tệp nào bị xoá. Gói build của API là một tệp main.js và Jest của dự án này không nạp được Prisma Client dạng
// TypeScript, nên tiến trình đó nạp thẳng mã nguồn bằng tsx.
// Muốn dừng một giao dịch thật ở giữa, test gắn trigger tạm chờ khoá tư vấn (whilePaused).
import { spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { Client } from 'pg';
import { ACCOUNTS, CLASSES } from '../support/data';
import { count, e2eDatabaseUrl, hasDatabase, withDb } from '../support/db';
import { as, expectStatus } from '../support/http';

const describeDb = hasDatabase() ? describe : describe.skip;

const PATH_PREFIX = 'e2e-lifecycle-';
const TITLE = 'CSC10004 vòng đời ảnh';
const API_DIR = join(__dirname, '../../../api');

const CLEANER = `
const { PrismaService } = require('./src/infrastructure/prisma/prisma.service');
const { QuestionImagesPrismaRepository } = require('./src/modules/question-images/question-images.prisma-repository');
const { QuestionImagesService } = require('./src/modules/question-images/question-images.service');
const prisma = new PrismaService({ get: () => process.env.DATABASE_URL });
let removed;
const store = { isConfigured: true, remove: async (paths) => { removed.push(...paths); return true; } };
const service = new QuestionImagesService(new QuestionImagesPrismaRepository(prisma), store, { now: () => new Date() });
process.on('message', async () => {
  removed = [];
  try {
    await service.removeUnused();
    process.send({ removed });
  } catch (error) {
    process.send({ error: String(error) });
  }
});
process.on('disconnect', () => process.exit(0));
process.send({ removed: [] });
`;

/** Một bản API chỉ làm việc dọn ảnh; cleanUp trả các đường dẫn của test đã bị xoá khỏi kho. */
class Cleaner {
  private readonly child: ChildProcess;
  readonly ready: Promise<string[]>;

  constructor() {
    this.child = spawn(
      process.execPath,
      ['--import', 'tsx', '--eval', CLEANER],
      {
        cwd: API_DIR,
        env: {
          ...process.env,
          DATABASE_URL: e2eDatabaseUrl() ?? '',
          TSX_TSCONFIG_PATH: 'tsconfig.app.json',
        },
        stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
      },
    );
    this.ready = this.reply();
  }

  cleanUp(): Promise<string[]> {
    const reply = this.reply();
    this.child.send('dọn');
    return reply;
  }

  stop(): void {
    this.child.kill();
  }

  private reply(): Promise<string[]> {
    return new Promise((resolve, reject) => {
      const settle = (done: () => void) => {
        clearTimeout(timer);
        this.child.off('exit', onExit);
        this.child.off('message', onMessage);
        done();
      };
      const fail = (why: string) => settle(() => reject(new Error(why)));
      const onExit = (code: number | null) =>
        fail(`tiến trình dọn ảnh dừng với mã ${code}`);
      const onMessage = ({
        removed,
        error,
      }: {
        removed?: string[];
        error?: string;
      }) =>
        removed
          ? settle(() =>
              resolve(removed.filter((p) => p.startsWith(PATH_PREFIX))),
            )
          : fail(error ?? 'dọn ảnh lỗi');
      const timer = setTimeout(() => fail('dọn ảnh bị treo'), 10_000);
      this.child.once('exit', onExit);
      this.child.once('message', onMessage);
    });
  }
}

const sql = <T extends object = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> =>
  withDb(async (db) => (await db.query(text, params)).rows as T[]);

const addImage = async (
  quizId: string,
  ageHours = 0,
  path = `${PATH_PREFIX}${randomUUID()}.webp`,
): Promise<{ id: string; path: string }> => {
  const id = randomUUID();
  await sql(
    `insert into question_images (id, quiz_id, path, width, height, last_used_at)
     values ($1, $2, $3, 1600, 900, now() - make_interval(hours => $4::int))`,
    [id, quizId, path, ageHours],
  );
  return { id, path };
};

const makeOld = (...ids: string[]) =>
  sql(
    `update question_images set last_used_at = now() - interval '30 hours' where id = any($1::uuid[])`,
    [ids],
  );

const exists = async (id: string) =>
  (await count('question_images where id = $1', [id])) === 1;

const PAUSE_KEY = 178178;

/** Chờ tới khi `done` đúng; quá 10 giây thì lỗi, để test không phụ thuộc vào chờ một khoảng cố định. */
async function until(what: string, done: () => Promise<boolean>) {
  const deadline = Date.now() + 10_000;
  while (!(await done())) {
    if (Date.now() > deadline) throw new Error(`Chờ quá lâu: ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

/**
 * Giao dịch nào chạm `event` trên `table` thì dừng ngay sau (hoặc trước) khi ghi dòng, vẫn giữ mọi khoá, tới khi gọi
 * `release`. `paused` chờ tới lúc có giao dịch đang dừng.
 */
async function whilePaused(
  timing: 'before' | 'after',
  event: 'insert' | 'update' | 'delete',
  table: string,
  run: (gate: {
    paused: () => Promise<void>;
    release: () => Promise<void>;
  }) => Promise<void>,
): Promise<void> {
  await withDb(async (db: Client) => {
    await db.query(
      `create or replace function e2e_pause() returns trigger language plpgsql as $$
       begin perform pg_advisory_xact_lock_shared(${PAUSE_KEY}); return new; end $$`,
    );
    await db.query(
      `create trigger e2e_pause ${timing} ${event} on ${table} for each row execute function e2e_pause()`,
    );
    await db.query(`select pg_advisory_lock(${PAUSE_KEY})`);
    const release = async () => {
      await db.query(`select pg_advisory_unlock_all()`);
    };
    try {
      await run({
        paused: () =>
          until(`giao dịch ${event} ${table} dừng lại`, async () =>
            Boolean(
              await count(
                `pg_locks where locktype = 'advisory' and not granted and objid = $1`,
                [PAUSE_KEY],
              ),
            ),
          ),
        release,
      });
    } finally {
      await release();
      await db.query(`drop trigger e2e_pause on ${table}`);
      await db.query(`drop function e2e_pause()`);
    }
  });
}

/** Có câu lệnh đang chờ khoá trên bảng ảnh. */
const waitForImageLock = () =>
  until('một câu lệnh chờ khoá question_images', async () =>
    Boolean(
      await count(
        `pg_stat_activity where wait_event_type = 'Lock' and query ilike '%question_images%'
           and pid <> pg_backend_pid() and datname = current_database()`,
      ),
    ),
  );

const question = (patch: object = {}) => ({
  type: 'SINGLE_CHOICE',
  text: 'Cây nào là cây AVL?',
  options: ['Cây A', 'Cây B', 'Cây C', 'Cây D'],
  correctIndex: 1,
  ...patch,
});
const withImage = (imageId: string, alt = '') =>
  question({ image: { imageId, alt } });

type Media = { imageId: string; alt: string } | null;
type Quiz = {
  id: string;
  version: number;
  questions: { image?: Media; optionImages?: Media[] }[];
};

async function newQuiz(): Promise<Quiz> {
  const res = await as('ha').post('/quizzes');
  expectStatus(res, [201], 'tạo quiz nháp để thử vòng đời ảnh');
  await sql(`update quizzes set title = $2 where id = $1`, [
    res.data.id,
    TITLE,
  ]);
  return res.data;
}

const save = (quiz: Quiz, questions: object[]) =>
  as('ha').put(`/quizzes/${quiz.id}`, {
    title: TITLE,
    description: '',
    version: quiz.version,
    questions,
  });

/** Quiz đã xuất bản có đúng các câu này. */
async function published(quiz: Quiz, questions: object[]): Promise<void> {
  expectStatus(await save(quiz, questions), [200], 'lưu quiz có ảnh');
  const res = await as('ha').post(`/quizzes/${quiz.id}/publish`, {
    visibility: 'PRIVATE',
  });
  expectStatus(res, [200], 'xuất bản quiz có ảnh');
}

/** Bản sửa đã lưu với các câu này, chưa xuất bản. */
async function revisionOf(quizId: string, questions: object[]): Promise<Quiz> {
  const res = await as('ha').post(`/quizzes/${quizId}/revision`);
  expectStatus(res, [201], 'tạo bản sửa');
  const saved = await save(res.data, questions);
  expectStatus(saved, [200], 'lưu bản sửa');
  return saved.data;
}

const publishRevision = (quizId: string) =>
  as('ha').post(`/quizzes/${quizId}/revision/publish`);

const removeTestData = () =>
  withDb(async (db) => {
    // Lần chạy trước hỏng giữa chừng có thể để lại trigger tạm.
    await db.query(`drop function if exists e2e_pause() cascade`);
    const mine = `(select id from quizzes where title like $1)`;
    for (const table of ['live_sessions', 'assignments', 'paper_exams'])
      await db.query(`delete from ${table} where quiz_id in ${mine}`, [
        `${TITLE}%`,
      ]);
    await db.query(`delete from quizzes where title like $1`, [`${TITLE}%`]);
    await db.query(`delete from question_images where path like $1`, [
      `${PATH_PREFIX}%`,
    ]);
  });

describeDb('Vòng đời ảnh trong câu hỏi (SCRUM-178)', () => {
  let cleaner: Cleaner;
  let other: Cleaner;

  beforeAll(async () => {
    await removeTestData();
    cleaner = new Cleaner();
    other = new Cleaner();
    await Promise.all([cleaner.ready, other.ready]);
  });
  afterAll(async () => {
    cleaner?.stop();
    other?.stop();
    await removeTestData();
  });

  describe('nhân bản (TC-08)', () => {
    const rowsOf = (quizId: string) =>
      sql<{ id: string; path: string; width: number; height: number }>(
        `select id, path, width, height from question_images where quiz_id = $1 order by path`,
        [quizId],
      );

    it('quiz công khai của người khác: imageId mới, cùng tệp, lưu lại được; xoá bản gốc rồi dọn, bản sao vẫn đủ ảnh', async () => {
      const source = await newQuiz();
      const [first, second] = [
        await addImage(source.id),
        await addImage(source.id),
      ];
      await published(source, [
        withImage(first.id, 'Đề'),
        question({
          image: { imageId: first.id, alt: 'Đề lần hai' },
          optionImages: [null, { imageId: second.id, alt: '' }, null, null],
        }),
      ]);
      await sql(`update quizzes set visibility = 'PUBLIC' where id = $1`, [
        source.id,
      ]);
      const res = await as('huy').post(`/quizzes/${source.id}/duplicate`, {
        title: `${TITLE} của Huy`,
      });
      expectStatus(res, [201], 'Huy nhân bản quiz công khai có ảnh');
      const copy: Quiz = res.data;
      expect(JSON.stringify(copy)).not.toContain(first.id);
      expect(JSON.stringify(copy)).not.toContain(second.id);

      const rows = await rowsOf(copy.id);
      expect(rows.map((row) => row.path)).toEqual(
        [first.path, second.path].sort(),
      );
      const newId = (path: string) => rows.find((r) => r.path === path)?.id;
      expect(copy.questions).toMatchObject([
        {
          image: {
            imageId: newId(first.path),
            alt: 'Đề',
            width: 1600,
            height: 900,
          },
        },
        {
          image: { imageId: newId(first.path), alt: 'Đề lần hai' },
          optionImages: [
            null,
            { imageId: newId(second.path), alt: '' },
            null,
            null,
          ],
        },
      ]);
      const saved = await as('huy').put(`/quizzes/${copy.id}`, {
        title: `${TITLE} của Huy`,
        description: '',
        version: copy.version,
        questions: copy.questions.map((q) =>
          question({
            ...(q.image
              ? { image: { imageId: q.image.imageId, alt: q.image.alt } }
              : {}),
            ...(q.optionImages
              ? {
                  optionImages: q.optionImages.map(
                    (o) => o && { imageId: o.imageId, alt: o.alt },
                  ),
                }
              : {}),
          }),
        ),
      });
      expectStatus(saved, [200], 'Huy lưu lại bản nhân bản');

      expectStatus(
        await as('ha').delete(`/quizzes/${source.id}`),
        [204],
        'xoá quiz gốc',
      );
      await makeOld(first.id, second.id, ...rows.map((row) => row.id));
      expect(await cleaner.cleanUp()).toEqual([]);
      expect(await exists(first.id)).toBe(false);
      expect(await exists(second.id)).toBe(false);
      expect(await rowsOf(copy.id)).toEqual(rows);
    });

    it('nhân bản bản sửa: ảnh của quiz gốc thành ảnh của bản sao', async () => {
      const root = await newQuiz();
      const image = await addImage(root.id);
      await published(root, [question()]);
      const revision = await revisionOf(root.id, [withImage(image.id)]);
      const res = await as('ha').post(`/quizzes/${revision.id}/duplicate`, {
        title: TITLE,
      });
      expectStatus(res, [201], 'nhân bản bản sửa có ảnh');
      expect(await rowsOf(res.data.id)).toEqual([
        {
          id: res.data.questions[0].image.imageId,
          path: image.path,
          width: 1600,
          height: 900,
        },
      ]);
    });

    it('ảnh nguồn không còn dòng: vẫn nhân bản, chỉ câu đó mất ảnh', async () => {
      const source = await newQuiz();
      const [lost, kept] = [
        await addImage(source.id),
        await addImage(source.id),
      ];
      expectStatus(
        await save(source, [withImage(lost.id), withImage(kept.id)]),
        [200],
        'lưu quiz có hai ảnh',
      );
      await sql(`delete from question_images where id = $1`, [lost.id]);
      const res = await as('ha').post(`/quizzes/${source.id}/duplicate`, {
        title: TITLE,
      });
      expectStatus(res, [201], 'nhân bản quiz có ảnh đã mất dòng');
      expect(res.data.questions[0]).not.toHaveProperty('image');
      expect(res.data.questions[1].image.imageId).toEqual(expect.any(String));
      expect((await rowsOf(res.data.id)).map((row) => row.path)).toEqual([
        kept.path,
      ]);
    });

    it('nhân bản đang chạy thì dọn không xoá dòng nguồn; xong rồi dọn dòng nguồn nhưng giữ tệp dùng chung', async () => {
      const source = await newQuiz();
      const image = await addImage(source.id);
      expectStatus(
        await save(source, [withImage(image.id)]),
        [200],
        'lưu quiz nguồn',
      );
      await whilePaused('before', 'insert', 'quizzes', async (gate) => {
        const duplicating = as('ha').post(`/quizzes/${source.id}/duplicate`, {
          title: TITLE,
        });
        await gate.paused();
        // Trường hợp xấu nhất: ảnh nguồn đã đủ điều kiện dọn trong lúc giao dịch nhân bản chưa xong.
        await sql(`update questions set media = null where quiz_id = $1`, [
          source.id,
        ]);
        await makeOld(image.id);
        expect(await cleaner.cleanUp()).toEqual([]);
        expect(await exists(image.id)).toBe(true);
        await gate.release();
        const res = await duplicating;
        expectStatus(res, [201], 'nhân bản trong lúc dọn');
        expect(await rowsOf(res.data.id)).toMatchObject([
          { id: res.data.questions[0].image.imageId, path: image.path },
        ]);
      });
      expect(await cleaner.cleanUp()).toEqual([]);
      expect(await exists(image.id)).toBe(false);
    });
  });

  describe('dọn ảnh (TC-14, TC-21)', () => {
    it('ảnh không dùng: 23 giờ còn, 25 giờ mất cả dòng lẫn tệp; ảnh trong câu của quiz gốc, bản sửa còn', async () => {
      const quiz = await newQuiz();
      const recent = await addImage(quiz.id, 23);
      const old = await addImage(quiz.id, 25);
      const inQuiz = await addImage(quiz.id);
      const inOption = await addImage(quiz.id);
      const inRevision = await addImage(quiz.id);
      await published(quiz, [
        question({
          image: { imageId: inQuiz.id, alt: '' },
          optionImages: [null, null, { imageId: inOption.id, alt: '' }, null],
        }),
      ]);
      await revisionOf(quiz.id, [withImage(inRevision.id)]);
      await sql(
        `update question_images set last_used_at = now() - make_interval(hours => case id when $2 then 23 else 25 end) where quiz_id = $1`,
        [quiz.id, recent.id],
      );
      expect(await cleaner.cleanUp()).toEqual([old.path]);
      expect(await exists(old.id)).toBe(false);
      for (const image of [recent, inQuiz, inOption, inRevision])
        expect(await exists(image.id)).toBe(true);
    });

    it('ảnh chỉ còn trong bản chụp của bài giao, phiên live, đề giấy vẫn còn; xoá hoạt động rồi mới dọn', async () => {
      const quiz = await newQuiz();
      const tables = ['assignments', 'live_sessions', 'paper_exams'] as const;
      const images = await Promise.all(tables.map(() => addImage(quiz.id)));
      await published(quiz, [question()]);
      const snapshot = (id: string) =>
        JSON.stringify([
          { ...question(), optionImages: [null, { imageId: id, alt: '' }] },
        ]);
      await sql(
        `insert into assignments (id, owner_id, quiz_id, title, questions) values ($1, $2, $3, 'Bài', $4::jsonb)`,
        [randomUUID(), ACCOUNTS.ha, quiz.id, snapshot(images[0].id)],
      );
      await sql(
        `insert into live_sessions (id, owner_id, quiz_id, title, kind, advance_mode, pin, status, questions)
         values ($1, $2, $3, 'Phiên', 'OPEN', 'TEACHER', '178178', 'ENDED', $4::jsonb)`,
        [randomUUID(), ACCOUNTS.ha, quiz.id, snapshot(images[1].id)],
      );
      await sql(
        `insert into paper_exams (id, owner_id, class_id, quiz_id, title, layout, questions) values ($1, $2, $3, $4, 'Đề', 'Q20', $5::jsonb)`,
        [
          randomUUID(),
          ACCOUNTS.ha,
          CLASSES.haClass,
          quiz.id,
          snapshot(images[2].id),
        ],
      );
      await makeOld(...images.map((image) => image.id));
      expect(await cleaner.cleanUp()).toEqual([]);
      for (const image of images) expect(await exists(image.id)).toBe(true);

      for (const [i, table] of tables.entries()) {
        await sql(`delete from ${table} where quiz_id = $1`, [quiz.id]);
        expect(await cleaner.cleanUp()).toEqual([images[i].path]);
      }
    });

    it('xoá quiz: ảnh được giữ thêm 24 giờ rồi mới dọn', async () => {
      const quiz = await newQuiz();
      const image = await addImage(quiz.id);
      expectStatus(await save(quiz, [withImage(image.id)]), [200], 'lưu');
      await makeOld(image.id);
      expectStatus(
        await as('ha').delete(`/quizzes/${quiz.id}`),
        [204],
        'xoá quiz có ảnh',
      );
      expect(await cleaner.cleanUp()).toEqual([]);
      expect(await exists(image.id)).toBe(true);
      await makeOld(image.id);
      expect(await cleaner.cleanUp()).toEqual([image.path]);
    });

    it('nhiều hơn một lượt (50 dòng): dọn hết trong một lần chạy', async () => {
      const quiz = await newQuiz();
      await sql(
        `insert into question_images (id, quiz_id, path, width, height, last_used_at)
         select gen_random_uuid(), $1, $2 || n || '.webp', 10, 10, now() - interval '25 hours' from generate_series(1, 120) n`,
        [quiz.id, `${PATH_PREFIX}nhieu-`],
      );
      const removed = await cleaner.cleanUp();
      expect(new Set(removed).size).toBe(120);
      expect(removed).toHaveLength(120);
      expect(await count('question_images where quiz_id = $1', [quiz.id])).toBe(
        0,
      );
    });

    it('hai dòng chung tệp: dòng còn hạn thì giữ tệp; cùng mồ côi thì xoá tệp đúng một lần', async () => {
      const [a, b] = [await newQuiz(), await newQuiz()];
      const first = await addImage(a.id, 25);
      const second = await addImage(b.id, 1, first.path);
      expect(await cleaner.cleanUp()).toEqual([]);
      expect(await exists(first.id)).toBe(false);
      await makeOld(second.id);
      expect(await cleaner.cleanUp()).toEqual([first.path]);

      const both = await addImage(a.id, 25);
      await addImage(b.id, 25, both.path);
      const runs = await Promise.all([cleaner.cleanUp(), other.cleanUp()]);
      expect(runs.flat()).toEqual([both.path]);
    });

    it('hai bản API cùng dọn: bản sau không làm gì khi bản trước chưa xong', async () => {
      const [a, b] = [await newQuiz(), await newQuiz()];
      const first = await addImage(a.id, 25);
      const second = await addImage(b.id, 1, first.path);
      await whilePaused('after', 'delete', 'question_images', async (gate) => {
        const running = cleaner.cleanUp();
        await gate.paused();
        await makeOld(second.id);
        expect(await other.cleanUp()).toEqual([]);
        await gate.release();
        // Lượt hai của lần chạy đầu gặp dòng thứ hai, lúc đó tệp mới mồ côi.
        expect(await running).toEqual([first.path]);
      });
      expect(await exists(second.id)).toBe(false);
    });
  });

  describe('dọn đồng thời với lưu (TC-15)', () => {
    it('lượt lưu làm mới ảnh trước: dọn bỏ qua dòng đang khoá, không chờ; ảnh còn', async () => {
      const quiz = await newQuiz();
      const image = await addImage(quiz.id, 30);
      await whilePaused('after', 'update', 'question_images', async (gate) => {
        const saving = save(quiz, [withImage(image.id)]);
        await gate.paused();
        expect(await cleaner.cleanUp()).toEqual([]);
        await gate.release();
        expectStatus(await saving, [200], 'lưu trong lúc dọn');
      });
      expect(await exists(image.id)).toBe(true);
    });

    it('quiz lưu xong giữa lúc tìm và lúc xoá: câu xoá so lại last_used_at nên ảnh còn', async () => {
      const quiz = await newQuiz();
      const image = await addImage(quiz.id, 30);
      await withDb(async (db) => {
        await db.query('begin');
        // Khoá SHARE cho đọc nhưng chặn ghi: việc dọn tìm xong ứng viên rồi dừng ở câu xoá.
        await db.query('lock table question_images in share mode');
        const cleaning = cleaner.cleanUp();
        await waitForImageLock();
        await db.query(
          `update question_images set last_used_at = now() where id = $1`,
          [image.id],
        );
        await db.query('commit');
        expect(await cleaning).toEqual([]);
      });
      expect(await exists(image.id)).toBe(true);
      expectStatus(await save(quiz, [withImage(image.id)]), [200], 'lưu lại');
    });

    it('dọn xoá trước: lượt lưu chờ rồi báo 422, quiz không đổi, không có câu trỏ tới ảnh đã xoá', async () => {
      const quiz = await newQuiz();
      const image = await addImage(quiz.id, 30);
      await whilePaused('after', 'delete', 'question_images', async (gate) => {
        const cleaning = cleaner.cleanUp();
        await gate.paused();
        const saving = save(quiz, [withImage(image.id)]);
        await waitForImageLock();
        await gate.release();
        expect(await cleaning).toEqual([image.path]);
        const res = await saving;
        expectStatus(res, [422], 'lưu ảnh vừa bị dọn');
        expect(res.data.code).toBe('QUESTION_IMAGE_NOT_FOUND');
      });
      const after = await as('ha').get(`/quizzes/${quiz.id}`);
      expect(after.data).toMatchObject({
        version: quiz.version,
        questions: quiz.questions,
      });
    });
  });

  describe('gỡ ảnh bằng bản sửa (TC-19, TC-20)', () => {
    it('gỡ ảnh giữa lúc giao bài rồi dọn: bài vừa giao vẫn có ảnh, kể cả khi ảnh đã cũ', async () => {
      const quiz = await newQuiz();
      const image = await addImage(quiz.id);
      await published(quiz, [withImage(image.id, 'Cây AVL')]);
      await revisionOf(quiz.id, [question()]);
      await makeOld(image.id);
      let assignmentId = '';
      await whilePaused('before', 'insert', 'assignments', async (gate) => {
        // Giao bài đã đọc quiz (còn ảnh), chưa ghi bản chụp.
        const assigning = as('ha').post('/assignments', {
          quizId: quiz.id,
          classId: null,
        });
        await gate.paused();
        expectStatus(
          await publishRevision(quiz.id),
          [200],
          'xuất bản bản sửa gỡ ảnh',
        );
        expect(await cleaner.cleanUp()).toEqual([]);
        await gate.release();
        const res = await assigning;
        expectStatus(res, [201], 'giao bài đúng lúc ảnh bị gỡ');
        assignmentId = res.data.id;
      });
      const [{ questions }] = await sql<{ questions: { image: Media }[] }>(
        `select questions from assignments where id = $1`,
        [assignmentId],
      );
      expect(questions[0].image).toEqual({
        imageId: image.id,
        alt: 'Cây AVL',
      });
      await makeOld(image.id);
      expect(await cleaner.cleanUp()).toEqual([]);
      expect(await exists(image.id)).toBe(true);
    });

    it('xuất bản bản sửa trong lúc dọn: ảnh mới còn, ảnh vừa gỡ được giữ thêm 24 giờ', async () => {
      const quiz = await newQuiz();
      const [removed, added] = [
        await addImage(quiz.id),
        await addImage(quiz.id),
      ];
      await published(quiz, [withImage(removed.id)]);
      await revisionOf(quiz.id, [withImage(added.id)]);
      await makeOld(removed.id, added.id);
      await whilePaused('after', 'update', 'question_images', async (gate) => {
        const publishing = publishRevision(quiz.id);
        await gate.paused();
        expect(await cleaner.cleanUp()).toEqual([]);
        await gate.release();
        expectStatus(await publishing, [200], 'xuất bản bản sửa trong lúc dọn');
      });
      expect(await cleaner.cleanUp()).toEqual([]);
      expect(await exists(removed.id)).toBe(true);
      expect(await exists(added.id)).toBe(true);
      await makeOld(removed.id, added.id);
      expect(await cleaner.cleanUp()).toEqual([removed.path]);
      expect(await exists(added.id)).toBe(true);
    });

    it('dọn đang xoá ảnh thừa của quiz thì xuất bản bản sửa chờ rồi thành công, không deadlock', async () => {
      const quiz = await newQuiz();
      const used = await addImage(quiz.id);
      await published(quiz, [withImage(used.id)]);
      await revisionOf(quiz.id, [withImage(used.id, 'Mô tả mới')]);
      const unused = await addImage(quiz.id, 30);
      await makeOld(used.id);
      await whilePaused('after', 'delete', 'question_images', async (gate) => {
        const cleaning = cleaner.cleanUp();
        await gate.paused();
        const publishing = publishRevision(quiz.id);
        await waitForImageLock();
        await gate.release();
        expect(await cleaning).toEqual([unused.path]);
        const res = await publishing;
        expectStatus(res, [200], 'xuất bản bản sửa sau khi dọn xong');
        expect(res.data.questions[0].image).toMatchObject({
          imageId: used.id,
          alt: 'Mô tả mới',
        });
      });
      expect(await exists(used.id)).toBe(true);
    });
  });

  describe('xoá quiz gốc đồng thời với bản sửa', () => {
    it.each(['lưu', 'xoá', 'xuất bản'])(
      '%s bản sửa trong lúc quiz gốc đang bị xoá: chờ rồi báo lỗi nghiệp vụ, không deadlock',
      async (action) => {
        const quiz = await newQuiz();
        const image = await addImage(quiz.id);
        await published(quiz, [withImage(image.id)]);
        const revision = await revisionOf(quiz.id, [withImage(image.id)]);
        await makeOld(image.id);
        await whilePaused(
          'after',
          'update',
          'question_images',
          async (gate) => {
            const deleting = as('ha').delete(`/quizzes/${quiz.id}`);
            await gate.paused();
            const changing =
              action === 'lưu'
                ? save(revision, [withImage(image.id, 'Mới')])
                : action === 'xoá'
                  ? as('ha').delete(`/quizzes/${revision.id}`)
                  : publishRevision(quiz.id);
            await until('thao tác trên bản sửa chờ khoá', async () =>
              Boolean(
                await count(
                  `pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'
                 and wait_event in ('transactionid', 'tuple')`,
                ),
              ),
            );
            await gate.release();
            expectStatus(await deleting, [204], 'xoá quiz gốc');
            expectStatus(await changing, [404, 409], `${action} bản sửa`);
          },
        );
        expect(await exists(image.id)).toBe(true);
      },
    );
  });
});
