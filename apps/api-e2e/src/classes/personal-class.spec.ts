// SCRUM-323, SCRUM-324: lớp không phụ thuộc tổ chức, tính năng theo gói của chủ lớp (BRD mục 7.9, ADR-0015; AC-11,
// AC-59, AC-60, AC-61, AC-73, RB-46, RB-122, RB-123, RB-125, RB-126, RB-134, RB-135).
// Khoa chưa thuộc tổ chức nào: bắt đầu ở gói Miễn phí, được gán Cá nhân Pro, rồi Pro hết hạn. Yến (tổ chức khác), Minh vào lớp bằng mã. Hà mất vai
// trò Giảng viên vẫn dùng lớp cũ của tổ chức. fixtures.ts xoá dữ liệu của Khoa ở mỗi lần chạy.
import { ACCOUNTS, CLASSES, EMAILS, ORGS, QUIZZES } from '../support/data';
import { count, hasDatabase, withDb } from '../support/db';
import { as, expectStatus } from '../support/http';

const describeDb = hasDatabase() ? describe : describe.skip;

const personalSpaces = () =>
  count(`organizations where owner_id = $1 and kind = 'PERSONAL'`, [
    ACCOUNTS.khoa,
  ]);

const daysAgo = (days: number) =>
  new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

/** Quản trị nền tảng gán gói cho Khoa. Gói đang dùng là dòng có startsAt muộn nhất. */
async function assignToKhoa(
  planId: string,
  startsAt: string,
  expiresAt: string | null,
) {
  const res = await as('vanhanh').post(
    `/platform-admin/accounts/${ACCOUNTS.khoa}/subscriptions`,
    { planId, startsAt, expiresAt },
  );
  expectStatus(res, [201], 'gán gói cho Khoa');
}

const planId = async (code: string): Promise<string> => {
  const res = await as('vanhanh').get('/platform-admin/plans');
  expectStatus(res, [200], 'xem danh mục gói');
  return res.data.find((p: { code: string }) => p.code === code).id;
};

describeDb('Lớp của người ngoài tổ chức (SCRUM-323)', () => {
  let classId = '';
  let code = '';
  let secondCode = '';
  let quizId = '';

  it('người ngoài tổ chức tạo lớp đầu tiên: tự có đúng một không gian cá nhân, kể cả khi tạo hai lớp cùng lúc (AC-59, RB-122)', async () => {
    const [a, b] = await Promise.all([
      as('khoa').post('/classes', { name: 'Nhóm ôn CSC10004', kind: 'CLASS' }),
      as('khoa').post('/classes', {
        name: 'CSC10004 · 24CLC03',
        kind: 'CLASS',
      }),
    ]);
    expectStatus(a, [201], 'Khoa tạo nhóm');
    expectStatus(b, [201], 'Khoa tạo lớp cùng lúc');
    expect(a.data).toMatchObject({ kind: 'CLASS', orgName: null });
    expect(b.data).toMatchObject({ kind: 'CLASS', orgName: null });
    classId = a.data.id;
    code = a.data.code;
    secondCode = b.data.code;
    expect(await personalSpaces()).toBe(1);
  });

  it('không gian cá nhân không hiện ở hồ sơ; không tạo được loại chưa mở, không đổi được loại (RB-122, RB-127, AC-62)', async () => {
    const me = await as('khoa').get('/me');
    expectStatus(me, [200], 'Khoa xem hồ sơ');
    expect(me.data).toMatchObject({
      activeOrgId: null,
      memberships: [],
      canTeachClasses: true,
      modes: ['teacher', 'learner'],
    });
    for (const body of [{}, { kind: 'GROUP' }, { kind: 'CLUB' }])
      expectStatus(
        await as('khoa').post('/classes', { name: 'Nhóm loại khác', ...body }),
        [400],
        'Khoa tạo nhóm loại chưa mở',
      );
    expectStatus(
      await as('khoa').patch(`/classes/${classId}`, {
        name: 'Nhóm ôn CSC10004',
        kind: 'CLASS',
      }),
      [400],
      'Khoa đổi loại nhóm',
    );
    const renamed = await as('khoa').patch(`/classes/${classId}`, {
      name: 'Nhóm ôn CSC10004',
    });
    expectStatus(renamed, [200], 'Khoa đổi tên nhóm');
    expect(renamed.data).toMatchObject({
      name: 'Nhóm ôn CSC10004',
      kind: 'CLASS',
    });
  });

  it('gói Miễn phí: tính năng Pro bị chặn, lớp thứ 4 bị chặn kèm hạn mức 3 lớp (AC-60, AC-61, RB-125, RB-134)', async () => {
    const me = await as('khoa').get('/me');
    expect(me.data.plan).toMatchObject({
      code: 'personal-free',
      state: 'NONE',
      features: [],
      limits: { maxClasses: 3, maxLearners: 50 },
      used: { classes: 2, learners: 0 },
    });
    const student = {
      studentId: '20129001',
      name: 'Trần Minh',
      email: EMAILS.minh,
    };
    const blocked = await Promise.all([
      as('khoa').get(`/classes/${classId}/gradebook`),
      as('khoa').get(`/classes/${classId}/gradebook.xlsx`),
      as('khoa').post(`/classes/${classId}/members/import/preview`, {
        students: [student],
      }),
      as('khoa').post(`/classes/${classId}/members/import`, {
        students: [student],
      }),
      as('khoa').post(`/classes/${classId}/members`, student),
      as('khoa').post('/subjects', {
        code: 'CSC10004',
        name: 'Cấu trúc dữ liệu',
      }),
      as('khoa').post('/games', { title: 'Ô chữ CSC10004', kind: 'KEYWORD' }),
      as('khoa').post('/assignments', {
        quizId: QUIZZES.avlPublic,
        classId,
        antiCheat: {
          detectLeavePage: true,
          requireFullscreen: false,
          blockCopy: false,
          blurOnLeave: false,
          watermark: false,
          maxViolations: null,
        },
      }),
    ]);
    blocked.forEach((res, i) => {
      expectStatus(res, [403], `Khoa dùng tính năng Pro (${i})`);
      expect(res.data.code).toBe('PLAN_FEATURE_REQUIRED');
    });

    expectStatus(
      await as('khoa').post('/classes', { name: 'Nhóm thứ ba', kind: 'CLASS' }),
      [201],
      'Khoa tạo lớp thứ ba',
    );
    const fourth = await as('khoa').post('/classes', {
      name: 'Nhóm thứ tư',
      kind: 'CLASS',
    });
    expectStatus(fourth, [422], 'Khoa tạo lớp thứ tư');
    expect(fourth.data).toMatchObject({
      code: 'PLAN_LIMIT_REACHED',
      detail: expect.stringContaining('tối đa 3 lớp'),
    });
  });

  it('người khác không gán được gói; gán gói tổ chức cho tài khoản bị từ chối (RB-111, DR-36)', async () => {
    const pro = await planId('personal-pro');
    const url = `/platform-admin/accounts/${ACCOUNTS.khoa}/subscriptions`;
    const body = { startsAt: daysAgo(60), expiresAt: null };
    const self = await as('khoa').post(url, { ...body, planId: pro });
    expectStatus(self, [403], 'Khoa tự gán gói');
    expect(self.data.code).toBe('PLATFORM_ADMIN_ONLY');
    const wrong = await as('vanhanh').post(url, {
      ...body,
      planId: await planId('standard'),
    });
    expectStatus(wrong, [400], 'gán gói tổ chức cho Khoa');
    const org = await as('vanhanh').post(
      `/platform-admin/organizations/${ORGS.csc}/subscriptions`,
      { ...body, planId: pro },
    );
    expectStatus(org, [400], 'gán gói cá nhân cho tổ chức');
  });

  it('được gán Cá nhân Pro thì tạo được lớp thứ 4, lớp cũ có ngay bảng điểm (AC-61)', async () => {
    await assignToKhoa(await planId('personal-pro'), daysAgo(60), null);
    const me = await as('khoa').get('/me');
    expect(me.data.plan).toMatchObject({
      code: 'personal-pro',
      state: 'ACTIVE',
      expiresAt: null,
      limits: { maxClasses: 30, maxLearners: 500, maxLms: 3 },
    });
    expect(me.data.plan.features).toContain('GRADEBOOK');
    const fourth = await as('khoa').post('/classes', {
      name: 'CSC10004 · 4',
      kind: 'CLASS',
    });
    expectStatus(fourth, [201], 'Khoa tạo lớp thứ tư');
    expect(fourth.data.kind).toBe('CLASS');
    expectStatus(
      await as('khoa').get(`/classes/${classId}/gradebook`),
      [200],
      'Khoa mở bảng điểm lớp cũ',
    );
  });

  it('đội vận hành khoá các lớp của Khoa: lớp bị chặn, soạn quiz vẫn được; mở khoá thì dùng lại (RB-124)', async () => {
    const url = `/platform-admin/accounts/${ACCOUNTS.khoa}/classes`;
    expectStatus(
      await as('khoa').post(`${url}/suspend`, { reason: 'Tự khoá' }),
      [403],
      'Khoa tự khoá lớp',
    );
    const locked = await as('vanhanh').post(`${url}/suspend`, {
      reason: 'Thử khoá lớp',
    });
    expectStatus(locked, [200], 'khoá lớp của Khoa');
    expect(locked.data).toMatchObject({
      status: 'ACTIVE',
      personal: {
        plan: { code: 'personal-pro' },
        space: { suspendReason: 'Thử khoá lớp' },
      },
    });
    expect(locked.data.auditLogs).toEqual(expect.any(Array));
    try {
      for (const res of [
        await as('khoa').get(`/classes/${classId}`),
        await as('khoa').post('/classes', {
          name: 'CSC10004 · khoá',
          kind: 'CLASS',
        }),
      ]) {
        expectStatus(res, [403], 'Khoa dùng lớp khi bị khoá');
        expect(res.data).toMatchObject({
          code: 'ORG_SUSPENDED',
          detail: expect.stringContaining('Lớp học đang bị tạm khoá'),
        });
      }
      expectStatus(await as('khoa').get('/quizzes'), [200], 'Khoa xem quiz');
    } finally {
      expectStatus(
        await as('vanhanh').post(`${url}/unsuspend`),
        [200],
        'mở khoá lớp của Khoa',
      );
    }
    expectStatus(
      await as('khoa').get(`/classes/${classId}`),
      [200],
      'Khoa mở lại lớp',
    );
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
    quizId = copy.data.id;
    const assignment = await as('khoa').post('/assignments', {
      quizId,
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

  it('đủ người học theo gói thì người mới nhận CLASS_FULL; người đã học lớp khác của Khoa vẫn vào được (RB-125)', async () => {
    const plan = await as('vanhanh').post('/platform-admin/plans', {
      code: `e2e-${Date.now()}`,
      name: 'Thử hai người',
      kind: 'PERSONAL',
      limits: {
        maxMembers: 2,
        maxClasses: 30,
        maxConcurrentLive: 0,
        aiCallsPerMonth: 0,
      },
    });
    expectStatus(plan, [201], 'tạo gói cá nhân');
    expect(plan.data).toMatchObject({ kind: 'PERSONAL', features: [] });
    await assignToKhoa(plan.data.id, daysAgo(50), null);

    const full = await as('dat').post('/class-enrollments', {
      code: secondCode,
    });
    expectStatus(full, [422], 'Đạt vào lớp khi đã đủ người');
    expect(full.data.code).toBe('CLASS_FULL');
    expectStatus(
      await as('yen').post('/class-enrollments', { code: secondCode }),
      [200],
      'Yến vào lớp thứ hai của Khoa',
    );
    const me = await as('khoa').get('/me');
    expect(me.data.plan.used.learners).toBe(2);
  });

  it('Pro hết hạn quá 7 ngày: về Miễn phí, bảng điểm chỉ xem và xuất, lớp cũ giao bài bình thường (AC-61, RB-126)', async () => {
    await assignToKhoa(await planId('personal-pro'), daysAgo(40), daysAgo(8));
    const me = await as('khoa').get('/me');
    expect(me.data.plan).toMatchObject({
      code: 'personal-free',
      state: 'READ_ONLY',
      assignedPlanName: 'Cá nhân Pro',
      features: [],
      readOnlyFeatures: ['GRADEBOOK'],
    });
    for (const path of ['gradebook', 'gradebook.xlsx'])
      expectStatus(
        await as('khoa').get(`/classes/${classId}/${path}`),
        [200],
        `Khoa xem ${path} sau khi Pro hết hạn`,
      );
    const fifth = await as('khoa').post('/classes', {
      name: 'Nhóm thứ năm',
      kind: 'CLASS',
    });
    expectStatus(fifth, [422], 'Khoa tạo lớp thứ năm');
    expect(fifth.data.code).toBe('PLAN_LIMIT_REACHED');
    const live = await as('khoa').post('/live-sessions', {
      quizId,
      kind: 'CLASS',
      classId,
    });
    expectStatus(live, [403], 'Khoa mở live lớp sau khi Pro hết hạn');
    expect(live.data.code).toBe('PLAN_FEATURE_REQUIRED');
    expectStatus(
      await as('khoa').post('/assignments', { quizId, classId }),
      [201],
      'Khoa giao bài cho lớp cũ',
    );
  });

  /** Giao quiz cho lớp của Khoa, trả id bài. */
  const assign = async (who: 'khoa' | 'yen', ownQuizId: string) => {
    const res = await as(who).post('/assignments', {
      quizId: ownQuizId,
      classId,
    });
    expectStatus(res, [201], `${who} giao bài cho lớp của Khoa`);
    return res.data.id as string;
  };
  const setRole = (accountId: string, role: 'ADMIN' | 'MEMBER') =>
    as('khoa').put(`/classes/${classId}/members/${accountId}/role`, { role });

  it('Admin không làm được việc của Chủ nhóm; gói Miễn phí chỉ có một Admin (AC-77, RB-125, RB-142)', async () => {
    const ownerWork = await assign('khoa', quizId);
    const set = await setRole(ACCOUNTS.yen, 'ADMIN');
    expectStatus(set, [200], 'Khoa đặt Yến làm Admin');
    expect(set.data.role).toBe('ADMIN');
    const second = await setRole(ACCOUNTS.minh, 'ADMIN');
    expectStatus(second, [422], 'Khoa đặt Admin thứ hai ở gói Miễn phí');
    expect(second.data.code).toBe('PLAN_LIMIT_REACHED');

    await assignToKhoa(await planId('personal-pro'), daysAgo(30), null);
    expectStatus(
      await setRole(ACCOUNTS.minh, 'ADMIN'),
      [200],
      'Khoa đặt Admin thứ hai ở gói Pro',
    );
    const url = `/classes/${classId}`;
    const denied = [
      await as('yen').patch(url, { name: 'Tên khác' }),
      await as('yen').post(`${url}/archive`),
      await as('yen').put(`${url}/members/${ACCOUNTS.minh}/role`, {
        role: 'MEMBER',
      }),
      await as('yen').delete(`${url}/members/${ACCOUNTS.minh}`),
      await as('yen').post(`/assignments/${ownerWork}/close`),
    ];
    denied.forEach((res, i) => {
      expectStatus(res, [403], `Yến làm việc của Chủ nhóm (${i})`);
      expect(res.data.code).toBe('NOT_OWNER');
    });
    expectStatus(
      await as('yen').get(`${url}/members`),
      [200],
      'Yến xem danh sách lớp',
    );
    expectStatus(
      await setRole(ACCOUNTS.minh, 'MEMBER'),
      [200],
      'Khoa thôi vai trò Admin của Minh',
    );
    // Trả Khoa về gói Miễn phí: lti/self-declared-lms.spec.ts cần trạng thái này.
    await assignToKhoa(await planId('personal-pro'), daysAgo(20), daysAgo(8));
  });

  it('Admin bị loại: không mở được nhóm, bài đã giao ở lại và Chủ nhóm đóng được (AC-78, RB-143)', async () => {
    const copy = await as('yen').post(
      `/quizzes/${QUIZZES.avlPublic}/duplicate`,
      {},
    );
    expectStatus(copy, [201], 'Yến nhân bản quiz');
    expectStatus(
      await as('yen').post(`/quizzes/${copy.data.id}/publish`, {
        visibility: 'PRIVATE',
      }),
      [200],
      'Yến xuất bản quiz',
    );
    const work = await assign('yen', copy.data.id);
    expectStatus(
      await as('khoa').delete(`/classes/${classId}/members/${ACCOUNTS.yen}`),
      [204],
      'Khoa loại Yến',
    );
    expectStatus(
      await as('yen').get(`/classes/${classId}`),
      [403],
      'Yến mở nhóm sau khi bị loại',
    );

    const attempt = await as('minh').post(`/assignments/${work}/attempts`);
    expectStatus(attempt, [200, 201], 'Minh làm bài Yến đã giao');
    expectStatus(
      await as('minh').post(`/attempts/${attempt.data.id}/submit`),
      [200, 201],
      'Minh nộp bài',
    );
    expectStatus(
      await as('khoa').post(`/assignments/${work}/close`),
      [200],
      'Khoa đóng bài Yến đã giao',
    );
    const book = await as('khoa').get(`/classes/${classId}/gradebook`);
    expectStatus(book, [200], 'Khoa xem bảng điểm');
    expect(
      book.data.columns.map((c: { activityId: string }) => c.activityId),
    ).toContain(work);
  });

  it('lên Admin: chốt lượt dở, xem báo cáo, không làm bài; thôi Admin chỉ làm bài giao sau (AC-79, RB-142)', async () => {
    const started = await assign('khoa', quizId);
    const untouched = await assign('khoa', quizId);
    const attempt = await as('minh').post(`/assignments/${started}/attempts`);
    expectStatus(attempt, [200, 201], 'Minh bắt đầu bài');
    expectStatus(
      await setRole(ACCOUNTS.minh, 'ADMIN'),
      [200],
      'Khoa đặt Minh làm Admin',
    );
    expect(
      await count(`attempts where id = $1 and status = 'AUTO_CLOSED'`, [
        attempt.data.id,
      ]),
    ).toBe(1);
    expectStatus(
      await as('khoa').post(`/assignments/${started}/close`),
      [200],
      'Khoa đóng bài',
    );
    expectStatus(
      await as('minh').get(`/assignments/${started}/report`),
      [200],
      'Minh xem báo cáo bài của Khoa',
    );
    const blocked = async (what: string) => {
      const res = await as('minh').post(`/assignments/${untouched}/attempts`);
      expectStatus(res, [403], what);
      expect(res.data.code).toBe('NOT_A_RECIPIENT');
    };
    await blocked('Minh làm bài khi là Admin');
    expectStatus(
      await setRole(ACCOUNTS.minh, 'MEMBER'),
      [200],
      'Khoa thôi vai trò Admin của Minh',
    );
    await blocked('Minh làm bài mở từ trước khi thôi Admin');
    const later = await assign('khoa', quizId);
    expectStatus(
      await as('minh').post(`/assignments/${later}/attempts`),
      [200, 201],
      'Minh làm bài giao sau khi thôi Admin',
    );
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
    // Lớp cũ theo gói của tổ chức: web nhận ra nhờ orgName. Lớp mới trong không gian cá nhân thì là null.
    const own = await as('khoa').get('/classes', { params: { pageSize: 100 } });
    const orgNames = (r: typeof own) =>
      new Set(r.data.data.map((c: { orgName: string | null }) => c.orgName));
    expect([...orgNames(own)]).toEqual([null]);
    expect([...orgNames(list)]).not.toContain(null);
    for (const path of ['', '/members', '/gradebook'])
      expectStatus(
        await as('ha').get(`/classes/${CLASSES.haClass}${path}`),
        [200],
        `Hà mở lớp cũ${path}`,
      );
  });
});
