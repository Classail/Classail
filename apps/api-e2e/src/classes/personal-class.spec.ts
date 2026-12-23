// SCRUM-323: lớp không phụ thuộc tổ chức (BRD mục 7.9, ADR-0015; AC-11, AC-59, AC-73, RB-46, RB-122, RB-123, RB-135).
// Khoa chưa thuộc tổ chức nào: tạo lớp, giao bài, xem bảng điểm. Yến (tổ chức khác), Minh vào lớp bằng mã. Hà mất vai
// trò Giảng viên vẫn dùng lớp cũ của tổ chức. fixtures.ts xoá dữ liệu của Khoa ở mỗi lần chạy.
import { ACCOUNTS, CLASSES, EMAILS, ORGS, QUIZZES } from '../support/data';
import { count, hasDatabase, withDb } from '../support/db';
import { as, expectStatus } from '../support/http';

const describeDb = hasDatabase() ? describe : describe.skip;

const personalSpaces = () =>
  count(`organizations where owner_id = $1 and kind = 'PERSONAL'`, [
    ACCOUNTS.khoa,
  ]);

describeDb('Lớp của người ngoài tổ chức (SCRUM-323)', () => {
  let classId = '';
  let code = '';

  it('người ngoài tổ chức tạo lớp đầu tiên: tự có đúng một không gian cá nhân, kể cả khi tạo hai lớp cùng lúc (AC-59, RB-122)', async () => {
    const [a, b] = await Promise.all([
      as('khoa').post('/classes', { name: 'Nhóm ôn CSC10004' }),
      as('khoa').post('/classes', {
        name: 'CSC10004 · 24CLC03',
        kind: 'CLASS',
      }),
    ]);
    expectStatus(a, [201], 'Khoa tạo nhóm');
    expectStatus(b, [201], 'Khoa tạo lớp cùng lúc');
    expect(a.data).toMatchObject({ kind: 'GROUP', orgName: null });
    expect(b.data).toMatchObject({ kind: 'CLASS', orgName: null });
    classId = a.data.id;
    code = a.data.code;
    expect(await personalSpaces()).toBe(1);
  });

  it('không gian cá nhân không hiện ở hồ sơ; đổi loại lớp không đổi quyền (RB-122, RB-127)', async () => {
    const me = await as('khoa').get('/me');
    expectStatus(me, [200], 'Khoa xem hồ sơ');
    expect(me.data).toMatchObject({
      activeOrgId: null,
      memberships: [],
      canTeachClasses: true,
      modes: ['teacher', 'learner'],
    });
    const renamed = await as('khoa').patch(`/classes/${classId}`, {
      name: 'Nhóm ôn CSC10004',
      kind: 'CLASS',
    });
    expectStatus(renamed, [200], 'Khoa đổi nhóm thành lớp');
    expect(renamed.data).toMatchObject({
      name: 'Nhóm ôn CSC10004',
      kind: 'CLASS',
    });
  });

  it('nhập danh sách bổ sung MSSV cho người đã vào bằng mã; chủ lớp không nhập được chính mình (RB-46, RB-123)', async () => {
    for (const who of ['minh', 'yen'] as const)
      expectStatus(
        await as(who).post('/class-enrollments', { code }),
        [200],
        `${who} vào lớp của Khoa`,
      );
    expectStatus(
      await as('khoa').post('/class-enrollments', { code }),
      [400],
      'Khoa vào lớp của mình',
    );
    const res = await as('khoa').post(`/classes/${classId}/members/import`, {
      students: [
        { studentId: '20129001', name: 'Trần Minh', email: EMAILS.minh },
        { studentId: '20129002', name: 'Nguyễn Khoa', email: EMAILS.khoa },
      ],
    });
    expectStatus(res, [200, 201], 'Khoa nhập danh sách');
    expect(res.data.items.map((i: { outcome: string }) => i.outcome)).toEqual([
      'EXISTING_ACCOUNT',
      'INVALID_EMAIL',
    ]);

    const members = await as('khoa').get(`/classes/${classId}/members`);
    expectStatus(members, [200], 'Khoa xem danh sách lớp');
    const byId = new Map(
      members.data.map((m: { accountId: string; studentId: string | null }) => [
        m.accountId,
        m.studentId,
      ]),
    );
    expect(byId.size).toBe(2);
    expect(byId.get(ACCOUNTS.minh)).toBe('20129001');
    expect(byId.get(ACCOUNTS.yen)).toBeNull();
    // Dòng danh bạ của Khoa không thành tổ chức của Minh.
    const minh = await as('minh').get('/me');
    expect(
      minh.data.memberships.map((m: { orgId: string }) => m.orgId),
    ).toEqual([ORGS.hcmus]);
  });

  it('giao bài, làm bài, đóng bài, xem bảng điểm không cần tổ chức (RB-22, RB-60)', async () => {
    const copy = await as('khoa').post(
      `/quizzes/${QUIZZES.avlPublic}/duplicate`,
      {},
    );
    expectStatus(copy, [201], 'Khoa nhân bản quiz công khai');
    expectStatus(
      await as('khoa').post(`/quizzes/${copy.data.id}/publish`, {
        visibility: 'PRIVATE',
      }),
      [200],
      'Khoa xuất bản quiz',
    );
    const assignment = await as('khoa').post('/assignments', {
      quizId: copy.data.id,
      classId,
    });
    expectStatus(assignment, [201], 'Khoa giao bài cho lớp');
    expect(assignment.data.recipientCount).toBe(2);
    const id = assignment.data.id;

    const mine = await as('yen').get('/me/assignments');
    expect(mine.data.map((x: { id: string }) => x.id)).toContain(id);
    const attempt = await as('yen').post(`/assignments/${id}/attempts`);
    expectStatus(attempt, [200, 201], 'Yến bắt đầu bài');
    expectStatus(
      await as('yen').post(`/attempts/${attempt.data.id}/submit`),
      [200, 201],
      'Yến nộp bài',
    );
    const stranger = await as('dat').post(`/assignments/${id}/attempts`);
    expectStatus(stranger, [403], 'Đạt ngoài lớp bắt đầu bài');
    expect(stranger.data.code).toBe('NOT_A_RECIPIENT');

    expectStatus(
      await as('khoa').post(`/assignments/${id}/close`),
      [200],
      'Khoa đóng bài',
    );
    const book = await as('khoa').get(`/classes/${classId}/gradebook`);
    expectStatus(book, [200], 'Khoa xem bảng điểm');
    expect(book.data.columns).toHaveLength(1);
    const row = (accountId: string) =>
      book.data.rows.find(
        (r: { accountId: string }) => r.accountId === accountId,
      );
    expect(row(ACCOUNTS.yen)).toMatchObject({ studentId: null, average10: 0 });
    expect(row(ACCOUNTS.minh)).toMatchObject({
      studentId: '20129001',
      average10: null,
    });
    const grades = await as('yen').get('/me/grades');
    expect(
      grades.data.classes.map((c: { classId: string }) => c.classId),
    ).toContain(classId);
  });

  it('mở live lớp; người vào lớp bằng mã chưa có MSSV ghép được kết quả sau phiên (RB-25, RB-58)', async () => {
    const quizzes = await as('khoa').get('/quizzes');
    const res = await as('khoa').post('/live-sessions', {
      quizId: quizzes.data.data[0].id,
      kind: 'CLASS',
      classId,
      form: {
        fields: [
          {
            id: 'mssv',
            type: 'NUMBER',
            label: 'MSSV',
            required: true,
            identifier: true,
          },
          {
            id: 'ten',
            type: 'TEXT',
            label: 'Tên',
            required: true,
            displayName: true,
          },
        ],
      },
    });
    expectStatus(res, [201], 'Khoa mở live lớp');
    const url = `/live-sessions/${res.data.id}`;
    const joined = await as('yen').post(`${url}/participants`, {
      formAnswers: { mssv: '20129003', ten: 'Yến' },
    });
    expectStatus(joined, [201], 'Yến vào phòng');
    expectStatus(await as('khoa').post(`${url}/start`), [200], 'Khoa bắt đầu');
    expectStatus(await as('khoa').post(`${url}/end`), [200], 'Khoa kết thúc');

    const before = await as('khoa').get(`${url}/roster`);
    expectStatus(before, [200], 'Khoa đối chiếu danh sách');
    expect(before.data.outsideRoster).toHaveLength(1);
    expect(
      before.data.absent.map((x: { accountId: string }) => x.accountId),
    ).toContain(ACCOUNTS.yen);
    const linked = await as('khoa').patch(
      `${url}/participants/${joined.data.participant.id}/link`,
      { accountId: ACCOUNTS.yen },
    );
    expectStatus(linked, [200], 'Khoa ghép kết quả cho Yến');
    expect(linked.data.linkedStudent).toMatchObject({
      accountId: ACCOUNTS.yen,
      studentId: null,
    });
    const outsider = await as('khoa').patch(
      `${url}/participants/${joined.data.participant.id}/link`,
      { accountId: ACCOUNTS.dat },
    );
    expectStatus(outsider, [403], 'ghép sang người ngoài lớp');
    expect(outsider.data.code).toBe('NOT_IN_CLASS_ROSTER');

    const book = await as('khoa').get(`/classes/${classId}/gradebook`);
    expect(book.data.columns).toHaveLength(2);
  });
});

describeDb('Lớp cũ của tổ chức (AC-73, RB-135)', () => {
  const setRole = (role: 'TEACHER' | 'LEARNER') =>
    withDb((db) =>
      db.query(
        `update org_members set role = $3::"OrgRole" where org_id = $1 and account_id = $2`,
        [ORGS.hcmus, ACCOUNTS.ha, role],
      ),
    );
  afterAll(() => setRole('TEACHER'));

  it('chủ lớp mất vai trò Giảng viên vẫn thấy và dùng được lớp cũ', async () => {
    await setRole('LEARNER');
    const list = await as('ha').get('/classes', { params: { pageSize: 100 } });
    expectStatus(list, [200], 'Hà xem danh sách lớp');
    expect(list.data.data.map((c: { id: string }) => c.id)).toContain(
      CLASSES.haClass,
    );
    for (const path of ['', '/members', '/gradebook'])
      expectStatus(
        await as('ha').get(`/classes/${CLASSES.haClass}${path}`),
        [200],
        `Hà mở lớp cũ${path}`,
      );
  });
});
