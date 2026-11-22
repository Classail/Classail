import { ACCOUNTS, CLASSES, QUIZZES } from '../support/data';
import { hasDatabase, withDb } from '../support/db';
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
});
