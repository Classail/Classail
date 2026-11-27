import { randomUUID } from 'node:crypto';
import { io } from 'socket.io-client';
import { ACCOUNTS, CLASSES, QUIZZES } from '../support/data';
import { hasDatabase, withDb, clearLiveSessionCache } from '../support/db';
import { anon, as, expectStatus, participant } from '../support/http';

const describeDb = hasDatabase() ? describe : describe.skip;

describeDb('Live lớp: PIN, quyền thành viên và kết nối lại', () => {
  it('biểu mẫu ba trường chặn câu trả lời sai qua HTTP và nhận câu trả lời hợp lệ', async () => {
    const form = {
      fields: [
        {
          id: 'mssv',
          type: 'NUMBER',
          label: 'MSSV',
          required: true,
          minLength: 8,
          maxLength: 8,
          identifier: true,
        },
        {
          id: 'name',
          type: 'LETTERS',
          label: 'Họ tên',
          required: true,
          displayName: true,
        },
        { id: 'email', type: 'EMAIL', label: 'Email', required: true },
      ],
    };
    const created = await as('ha').post('/live-sessions', {
      quizId: QUIZZES.cppPrivate,
      kind: 'CLASS',
      classId: CLASSES.haClass,
      advanceMode: 'TEACHER',
      questionDuration: 120,
      form,
    });
    if (!expectStatus(created, [201], 'tạo live lớp với biểu mẫu ba trường'))
      return;
    const url = `/live-sessions/${created.data.id}/participants`;
    const lookup = await anon().get(`/live-rooms/${created.data.pin}`);
    if (!expectStatus(lookup, [200], 'đọc biểu mẫu ba trường qua PIN')) return;
    expect(lookup.data.form).toEqual(form);

    const tooLong = await anon().post(url, {
      formAnswers: {
        mssv: '00123456',
        name: 'Nguyễn Văn Minh Anh',
        email: 'minh.tran@hcmus.edu.vn',
      },
    });
    expect(tooLong.status).toBe(400);
    expect(tooLong.data.code).toBe('NAME_INVALID');

    for (const [answers, field] of [
      [
        {
          mssv: '12A45678',
          name: 'Trần Minh',
          email: 'minh.tran@hcmus.edu.vn',
        },
        'mssv',
      ],
      [
        { mssv: '00123456', name: 'Minh 2', email: 'minh.tran@hcmus.edu.vn' },
        'name',
      ],
      [{ mssv: '00123456', name: 'Trần Minh', email: 'sai-email' }, 'email'],
    ] as const) {
      const rejected = await as('minh').post(url, { formAnswers: answers });
      if (
        !expectStatus(rejected, [400], `chặn ${field} sai định dạng qua HTTP`)
      )
        return;
      expect(rejected.data.code).toBe('VALIDATION_FAILED');
    }

    const formAnswers = {
      mssv: '00123456',
      name: 'Trần Minh',
      email: 'minh.tran@hcmus.edu.vn',
    };
    const joined = await as('minh').post(url, { formAnswers });
    if (!expectStatus(joined, [201], 'nhận biểu mẫu ba trường hợp lệ')) return;
    expect(joined.data.participant.name).toBe('Trần Minh');
    const participants = await as('ha').get(url);
    if (
      !expectStatus(participants, [200], 'giáo viên đọc câu trả lời biểu mẫu')
    )
      return;
    expect(participants.data).toEqual(
      expect.arrayContaining([expect.objectContaining({ formAnswers })]),
    );
  });

  it('F19: chạy đủ dạng câu, thống kê, duyệt câu mở và giữ điểm khi nối lại', async () => {
    const quizId = randomUUID();
    const rows = [
      [
        'MULTIPLE_CHOICE',
        ['Mảng', 'Cây', 'Danh sách', 'Đồ thị'],
        null,
        { correctIndexes: [0, 2] },
      ],
      ['TRUE_FALSE', [], null, { correct: true }],
      [
        'FILL_IN',
        [],
        null,
        {
          acceptedAnswers: ['CSC10004'],
          caseSensitive: false,
          ignoreDiacritics: false,
          ignoreWhitespace: false,
          numeric: false,
        },
      ],
      ['ORDERING', ['Một', 'Hai', 'Ba'], null, {}],
      ['MATCHING', ['Mảng', 'Cây'], null, { rights: ['Array', 'Tree'] }],
      ['POLL', ['CSC10004', 'CSC10007'], null, null],
      ['OPEN_ENDED', [], null, { maxLength: 200 }],
    ] as const;
    await withDb(async (db) => {
      await db.query(
        `INSERT INTO quizzes(id,owner_id,title,status,visibility,published_at) VALUES($1,$2,'CSC10004 · Các dạng câu hỏi','PUBLISHED','PRIVATE',now())`,
        [quizId, ACCOUNTS.ha],
      );
      for (const [index, row] of rows.entries())
        await db.query(
          `INSERT INTO questions(id,quiz_id,position,type,text,options,correct_index,details) VALUES($1,$2,$3,$4::"QuestionType",$5,$6,$7,$8::jsonb)`,
          [
            randomUUID(),
            quizId,
            index,
            row[0],
            `CSC10004 · Câu ${index + 1}`,
            [...row[1]],
            row[2],
            JSON.stringify(row[3]),
          ],
        );
    });
    const created = await as('ha').post('/live-sessions', {
      quizId,
      kind: 'OPEN',
      questionDuration: 120,
    });
    expect(created.status).toBe(201);
    const base = `/live-sessions/${created.data.id}`;
    const joined = await anon().post(`${base}/participants`, {
      name: 'Nguyễn Văn An',
    });
    expect(joined.status).toBe(201);
    expect((await as('ha').post(`${base}/start`)).status).toBe(200);
    const player = participant(joined.data.participantToken);
    for (let index = 0; index < rows.length; index++) {
      const state = await player.get(`${base}/participants/me`);
      expect(state.status).toBe(200);
      const question = state.data.question;
      expect(question.type).toBe(rows[index][0]);
      expect(question).not.toHaveProperty('correctIndexes');
      expect(question).not.toHaveProperty('acceptedAnswers');
      expect(question).not.toHaveProperty('rightOrder');
      const response =
        index === 0
          ? { choices: [0, 2] }
          : index === 1
            ? { choice: 0 }
            : index === 2
              ? { text: 'csc10004' }
              : index === 3
                ? {
                    order: ['Một', 'Hai', 'Ba'].map((item) =>
                      question.items.indexOf(item),
                    ),
                  }
                : index === 4
                  ? {
                      matches: ['Array', 'Tree'].map((item) =>
                        question.right.indexOf(item),
                      ),
                    }
                  : index === 5
                    ? { choice: 1 }
                    : { text: 'Cần thêm ví dụ CSC10004' };
      const accepted = await player.put(
        `${base}/participants/me/answers/${index}`,
        { response },
      );
      expect(accepted.status).toBe(200);
      expect(accepted.data.outcome).toBe('ACCEPTED');
      const retry = await player.put(
        `${base}/participants/me/answers/${index}`,
        { response },
      );
      expect(retry.status).toBe(200);
      expect(retry.data.outcome).toBe('DUPLICATE');
      expect(
        (await as('ha').get(`${base}/questions/${index}/results`)).status,
      ).toBe(409);
      await withDb((db) =>
        db.query(
          `UPDATE live_sessions SET question_started_at=now()-interval '121 seconds' WHERE id=$1`,
          [created.data.id],
        ),
      );
      await clearLiveSessionCache();
      const stats = await as('ha').get(`${base}/questions/${index}/results`);
      expect(stats.status).toBe(200);
      expect(stats.data.total).toBe(1);
      if ([2, 3, 4].includes(index))
        expect(stats.data.distribution).toEqual([
          expect.objectContaining({ count: 1 }),
        ]);
      if (index === 5) expect(stats.data.counts).toEqual([0, 1]);
      if (index === 6) {
        expect(stats.data.responses[0].text).toBe('Cần thêm ví dụ CSC10004');
        expect(
          (await as('minh').get(`${base}/questions/${index}/results`)).status,
        ).toBe(403);
        expect(
          (
            await as('ha').patch(
              `${base}/questions/${index}/answers/${joined.data.participant.id}`,
              { hidden: true },
            )
          ).status,
        ).toBe(204);
        const hidden = await as('ha').get(`${base}/questions/${index}/results`);
        expect(hidden.data.responses[0].hidden).toBe(true);
      }
      if (index < rows.length - 1)
        expect(
          (await as('ha').post(`${base}/next-question`, { fromIndex: index }))
            .status,
        ).toBe(200);
    }
    expect((await as('ha').post(`${base}/end`)).status).toBe(200);
    const board = await as('ha').get(`${base}/leaderboard`);
    expect(board.status).toBe(200);
    expect(board.data.rows[0].score).toBe(500);
    const report = await as('ha').get(`${base}/report`);
    expect(report.status).toBe(200);
    expect(report.data.participants[0].score).toBe(500);
    expect(report.data.participants[0].accuracy).toBe(100);
  });

  it('khách ghép MSSV, chặn trùng, host cho vào lại và ghép tay sau phiên', async () => {
    await withDb(async (db) => {
      await db.query(
        `UPDATE org_members SET student_id = CASE account_id WHEN $1::uuid THEN '00123456' WHEN $2::uuid THEN '00123457' END
        WHERE org_id = (SELECT org_id FROM classes WHERE id = $3::uuid) AND account_id = ANY($4::uuid[])`,
        [
          ACCOUNTS.chi,
          ACCOUNTS.minh,
          CLASSES.haClass,
          [ACCOUNTS.chi, ACCOUNTS.minh],
        ],
      );
    });
    const created = await as('ha').post('/live-sessions', {
      quizId: QUIZZES.cppPrivate,
      kind: 'CLASS',
      classId: CLASSES.haClass,
      advanceMode: 'TEACHER',
      questionDuration: 120,
    });
    expect(created.status).toBe(201);
    const url = `/live-sessions/${created.data.id}`;
    const answers = {
      'student-code': '00123456',
      'full-name': 'Hoàng Lan Chi',
    };
    const results = await Promise.all([
      anon().post(`${url}/participants`, { formAnswers: answers }),
      anon().post(`${url}/participants`, { formAnswers: answers }),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
    const joined = results.find((result) => result.status === 201);
    const duplicate = results.find((result) => result.status === 409);
    if (!joined || !duplicate)
      throw new Error(
        'Cần đúng một lượt vào thành công và một lượt trùng MSSV.',
      );
    expect(duplicate.data.code).toBe('STUDENT_ALREADY_JOINED');
    const wrong = await anon().post(`${url}/participants`, {
      formAnswers: { 'student-code': '99999999', 'full-name': 'Trần Minh' },
    });
    expect(wrong.status).toBe(201);
    const guests = await Promise.all(
      Array.from({ length: 28 }, (_, index) =>
        anon().post(`${url}/participants`, {
          formAnswers: {
            'student-code': String(90000000 + index),
            'full-name': `Sinh viên ${String.fromCharCode(65 + Math.floor(index / 26))}${String.fromCharCode(65 + (index % 26))}`,
          },
        }),
      ),
    );
    expect(guests.every((result) => result.status === 201)).toBe(true);
    let people = await as('ha').get(`${url}/participants`);
    expect(
      people.data.find(
        (person: { id: string }) => person.id === joined.data.participant.id,
      ).studentLink,
    ).toMatchObject({
      accountId: ACCOUNTS.chi,
      studentId: '00123456',
      status: 'MATCHED',
    });
    expect(
      people.data.find(
        (person: { id: string }) => person.id === wrong.data.participant.id,
      ).studentLink.status,
    ).toBe('UNMATCHED');
    expect(joined.data.participant).not.toHaveProperty('studentLink');
    const profile = await as('chi').get(`${url}/join-profile`);
    expect(profile.status).toBe(200);
    expect(profile.data.studentId).toBe('00123456');
    const roster = await as('ha').get(`${url}/roster`);
    expect(roster.status).toBe(200);
    expect(
      roster.data.linked.some(
        (person: { linkedStudent: { accountId: string } }) =>
          person.linkedStudent.accountId === ACCOUNTS.chi,
      ),
    ).toBe(true);
    expect(
      roster.data.outsideRoster.some(
        (person: { id: string }) => person.id === wrong.data.participant.id,
      ),
    ).toBe(true);
    expect(
      roster.data.absent.some(
        (student: { accountId: string }) => student.accountId === ACCOUNTS.minh,
      ),
    ).toBe(true);
    expect((await as('huy').get(`${url}/roster`)).status).toBe(403);

    expect((await as('ha').post(`${url}/start`)).status).toBe(200);
    expect(
      (
        await participant(joined.data.participantToken).put(
          `${url}/participants/me/answers/0`,
          { choice: 0 },
        )
      ).status,
    ).toBe(200);
    const restored = await anon().post(`${url}/participants`, {
      participantToken: joined.data.participantToken,
    });
    expect(restored.status).toBe(201);
    expect(restored.data.participant.id).toBe(joined.data.participant.id);
    expect(restored.data.participantToken).toBe(joined.data.participantToken);
    expect(
      (
        await as('huy').post(
          `${url}/participants/${joined.data.participant.id}/allow-rejoin`,
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await as('ha').post(
          `${url}/participants/${joined.data.participant.id}/allow-rejoin`,
        )
      ).status,
    ).toBe(204);
    const resumed = await anon().post(`${url}/participants`, {
      formAnswers: answers,
    });
    expect(resumed.status).toBe(201);
    expect(resumed.data.participant.id).toBe(joined.data.participant.id);
    expect(resumed.data.participantToken).not.toBe(
      joined.data.participantToken,
    );
    expect(
      (
        await participant(joined.data.participantToken).get(
          `${url}/participants/me`,
        )
      ).status,
    ).toBe(404);
    const state = await participant(resumed.data.participantToken).get(
      `${url}/participants/me`,
    );
    expect(state.status).toBe(200);
    expect(state.data.myChoice).toBe(0);
    expect(
      (await anon().post(`${url}/participants`, { formAnswers: answers }))
        .status,
    ).toBe(409);
    expect(
      (
        await as('ha').patch(
          `${url}/participants/${wrong.data.participant.id}/link`,
          { accountId: ACCOUNTS.minh },
        )
      ).status,
    ).toBe(409);
    expect((await as('ha').post(`${url}/end`)).status).toBe(200);
    expect(
      (
        await as('huy').patch(
          `${url}/participants/${wrong.data.participant.id}/link`,
          { accountId: ACCOUNTS.minh },
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await as('ha').patch(
          `${url}/participants/${wrong.data.participant.id}/link`,
          { accountId: ACCOUNTS.dat },
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await as('ha').patch(
          `${url}/participants/${wrong.data.participant.id}/link`,
          { accountId: ACCOUNTS.chi },
        )
      ).status,
    ).toBe(409);
    expect(
      (
        await as('ha').patch(
          `${url}/participants/${wrong.data.participant.id}/link`,
          { accountId: ACCOUNTS.minh },
        )
      ).status,
    ).toBe(200);
    const report = await as('ha').get(`${url}/report`);
    expect(report.status).toBe(200);
    expect(report.data.denominator).toBe(30);
    expect(
      report.data.participants.find(
        (person: { id: string }) => person.id === wrong.data.participant.id,
      ).studentLink,
    ).toMatchObject({
      accountId: ACCOUNTS.minh,
      studentId: '00123457',
      status: 'MATCHED',
    });
    expect(
      (
        await as('ha').patch(
          `${url}/participants/${wrong.data.participant.id}/link`,
          { accountId: null },
        )
      ).status,
    ).toBe(200);
    people = await as('ha').get(`${url}/participants`);
    expect(
      people.data.find(
        (person: { id: string }) => person.id === wrong.data.participant.id,
      ).studentLink.status,
    ).toBe('IGNORED');
    expect(people.data).toHaveLength(30);
  });

  it('F34: socket nối lại sau mất mạng 30 giây đồng bộ bằng REST và không tạo người mới', async () => {
    const created = await as('ha').post('/live-sessions', {
      quizId: QUIZZES.cppPrivate,
      kind: 'OPEN',
      questionDuration: 120,
    });
    expect(created.status).toBe(201);
    const base = `/live-sessions/${created.data.id}`;
    const joined = await anon().post(`${base}/participants`, {
      name: 'Trần Minh',
    });
    expect(joined.status).toBe(201);
    const socket = io(
      `http://localhost:${process.env['PORT'] ?? '3333'}/live`,
      {
        path: '/api/socket.io',
        auth: {
          sessionId: created.data.id,
          participantToken: joined.data.participantToken,
        },
        autoConnect: false,
      },
    );
    const connected = () =>
      new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(
          () => reject(new Error('Socket không kết nối trong 10 giây')),
          10000,
        );
        socket.once('connect', () => {
          clearTimeout(timeout);
          resolve();
        });
        socket.connect();
      });
    try {
      await connected();
      socket.disconnect();
      expect((await as('ha').post(`${base}/start`)).status).toBe(200);
      await new Promise((resolve) => setTimeout(resolve, 30000));
      const start = performance.now();
      await connected();
      const restored = await participant(joined.data.participantToken).get(
        `${base}/participants/me`,
      );
      expect(restored.status).toBe(200);
      expect(restored.data.question.index).toBe(0);
      expect(restored.data.participant.id).toBe(joined.data.participant.id);
      expect(performance.now() - start).toBeLessThan(15000);
      const seen = new Promise<number>((resolve, reject) => {
        const timeout = setTimeout(
          () => reject(new Error('Không nhận câu tiếp theo')),
          5000,
        );
        socket.on('live.changed', (signal) => {
          if (signal.reason === 'question.opened') {
            // Đo tới lúc REST có câu mới, gồm cửa sổ gộp tín hiệu của web.
            setTimeout(() => {
              void participant(joined.data.participantToken)
                .get(`${base}/participants/me`)
                .then((state) => {
                  expect(state.status).toBe(200);
                  expect(state.data.question.index).toBe(1);
                  clearTimeout(timeout);
                  resolve(performance.now());
                })
                .catch(reject);
            }, 200);
          }
        });
      });
      const nextAt = performance.now();
      expect(
        (await as('ha').post(`${base}/next-question`, { fromIndex: 0 })).status,
      ).toBe(200);
      expect((await seen) - nextAt).toBeLessThan(1000);
      const people = await as('ha').get(`${base}/participants`);
      expect(people.data).toHaveLength(1);
      await as('ha').post(`${base}/end`);
    } finally {
      socket.disconnect();
    }
  }, 60000);
});
