// SCRUM-392: tự nối LMS theo gói Cá nhân Pro (BRD mục 7.9, ADR-0015; AC-69 đến AC-72, RB-136 đến RB-138), và luồng LMS Đã
// xác minh (ADR-0013) với một LMS giả chạy trong test.
// Huy có gói Pro, Khoa thì không, Vân Anh quản trị nền tảng. Cần LTI_PRIVATE_KEY, LTI_KEY_ID, LTI_TOOL_URL ở API
// (docs/testing/e2e.md mục 2). LMS tự khai báo phải ở địa chỉ công khai nên lần mở được ghi thẳng vào database.
import {
  createSign,
  generateKeyPairSync,
  randomBytes,
  randomUUID,
} from 'node:crypto';
import { once } from 'node:events';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { ACCOUNTS, EMAILS, QUIZZES } from '../support/data';
import { count, hasDatabase, sha256, withDb } from '../support/db';
import { anon, as, expectStatus } from '../support/http';

const describeDb = hasDatabase() ? describe : describe.skip;
const LTI = 'https://purl.imsglobal.org/spec/lti/claim/';
const AGS = 'https://purl.imsglobal.org/spec/lti-ags/claim/endpoint';

/** IP công khai viết thẳng để lưu được mà không tra DNS; test không gọi tới địa chỉ này. */
const lms = (clientId: string, host = 'https://1.1.1.1') => ({
  name: 'Moodle nhóm CSC10004',
  vendor: 'MOODLE',
  issuer: host,
  clientId,
  deploymentIds: ['1'],
  authUrl: `${host}/mod/lti/auth.php`,
  tokenUrl: `${host}/mod/lti/token.php`,
  jwksUrl: `${host}/mod/lti/certs.php`,
});

const setLti = (enabled: boolean) =>
  as('vanhanh').patch('/platform-admin/lti', { enabled });

/** Huy tạo lớp mới và giao bài cho lớp. */
async function newAssignment(): Promise<{ classId: string; id: string }> {
  const klass = await as('huy').post('/classes', {
    name: 'CSC10004 · LMS',
    kind: 'CLASS',
  });
  expectStatus(klass, [201], 'Huy tạo lớp');
  const assignment = await as('huy').post('/assignments', {
    quizId: QUIZZES.huyPublic,
    classId: klass.data.id,
  });
  expectStatus(assignment, [201], 'Huy giao bài');
  return { classId: klass.data.id, id: assignment.data.id };
}

const memberOf = (classId: string, accountId: string) =>
  count(
    'class_members where class_id = $1 and account_id = $2 and removed_at is null',
    [classId, accountId],
  );

describeDb('Tự nối LMS (SCRUM-392)', () => {
  let platformId = '';

  /** Ghi một lần mở đã qua kiểm chữ ký (như POST /lti/launch) và trả mã ở #l=…. */
  async function launch(sub: string, assignmentId: string, over = {}) {
    const code = randomBytes(32).toString('base64url');
    const data = {
      deploymentId: '1',
      sub,
      name: 'Khổng Tiến Đạt',
      isInstructor: false,
      resourceLinkId: 'hoat-dong-1',
      deepLinking: null,
      contextId: '2',
      contextTitle: 'Cấu trúc dữ liệu và giải thuật',
      lineitem: null,
      assignmentId,
      ...over,
    };
    await withDb((db) =>
      db.query(
        `insert into lti_sessions (id, kind, platform_id, data, expires_at) values ($1, 'LAUNCH', $2, $3, now() + interval '30 minutes')`,
        [sha256(code), platformId, JSON.stringify(data)],
      ),
    );
    return code;
  }

  beforeAll(async () => {
    expectStatus(await setLti(true), [200], 'bật công tắc LMS');
  });
  afterAll(async () => {
    await setLti(false);
  });

  it('gói Miễn phí không khai báo được, không chọn bài được (AC-70)', async () => {
    const state = await as('khoa').get('/lti/platforms');
    expectStatus(state, [200], 'Khoa xem LMS của mình');
    expect(state.data).toMatchObject({
      maxLms: 0,
      tool: { jwksUrl: null },
      platforms: [],
    });
    const res = await as('khoa').post('/lti/platforms', lms('khoa'));
    expectStatus(res, [403], 'Khoa khai báo LMS');
    expect(res.data.code).toBe('PLAN_FEATURE_REQUIRED');
  });

  it('địa chỉ http, máy cục bộ, mạng nội bộ bị từ chối (AC-72, RISK-19)', async () => {
    for (const host of [
      'http://1.1.1.1',
      'https://localhost',
      'https://127.0.0.1',
      'https://10.0.0.5',
      'https://192.168.1.10:8443',
      'https://169.254.169.254',
      'https://[::1]',
    ]) {
      const res = await as('huy').post('/lti/platforms', lms('huy', host));
      expectStatus(res, [400], `Huy khai báo LMS ở ${host}`);
      expect(res.data.code).toBe('VALIDATION_FAILED');
    }
    expect(await count('lti_platforms where owner_id is not null')).toBe(0);
  });

  it('gói Pro khai báo dùng được ngay, tối đa 3, kể cả khi gửi cùng lúc; người khác không thấy (AC-69, RB-136)', async () => {
    const created = await as('huy').post('/lti/platforms', lms('huy-1'));
    expectStatus(created, [201], 'Huy khai báo LMS');
    expect(created.data).toMatchObject({
      status: 'SELF_DECLARED',
      enabled: true,
      locked: false,
    });
    platformId = created.data.id;

    const again = await as('huy').post('/lti/platforms', lms('huy-1'));
    expectStatus(again, [409], 'khai báo trùng');
    const more = await Promise.all(
      [2, 3, 4, 5].map((n) =>
        as('huy').post('/lti/platforms', lms(`huy-${n}`)),
      ),
    );
    expect(more.map((r) => r.status).sort()).toEqual([201, 201, 422, 422]);
    const mine = await as('huy').get('/lti/platforms');
    expect(mine.data).toMatchObject({ enabled: true, maxLms: 3 });
    expect(mine.data.platforms).toHaveLength(3);

    // Khoá riêng của Huy, khác khoá chung: LMS của Huy không dùng được chữ ký của Classail ở LMS trường khác.
    const url = new URL(mine.data.tool.jwksUrl);
    expect(url.pathname).toMatch(/^\/api\/v1\/lti\/jwks\/[0-9a-f-]{36}$/);
    const own = await anon().get(url.pathname.replace('/api/v1', ''));
    expectStatus(own, [200], 'JWKS của Huy');
    const shared = await anon().get('/lti/jwks');
    expect(own.data.keys).toHaveLength(1);
    expect(own.data.keys[0].d).toBeUndefined();
    expect(own.data.keys[0].n).not.toBe(shared.data.keys[0].n);
    const again2 = await as('huy').get('/lti/platforms');
    expect(again2.data.tool.jwksUrl).toBe(mine.data.tool.jwksUrl);

    const other = await as('ha').patch(`/lti/platforms/${platformId}`, {
      ...lms('huy-1'),
      name: 'Đổi trộm',
    });
    expectStatus(other, [404], 'Hà sửa LMS của Huy');
    expectStatus(
      await as('ha').delete(`/lti/platforms/${platformId}`),
      [404],
      'Hà xoá LMS của Huy',
    );
  });

  it('người mở phải đăng nhập, xác nhận nối lần đầu, rồi vào lớp và làm bài; lần sau vào thẳng (AC-69, RB-137, RB-138)', async () => {
    const { classId, id } = await newAssignment();
    const other = await as('huy').post('/assignments', {
      quizId: QUIZZES.huyPublic,
      classId,
    });
    expect(other.status).toBe(201);
    const code = await launch('sv-dat', id);
    expectStatus(
      await anon().post('/lti/launches/preview', { launch: code }),
      [401],
      'chưa đăng nhập',
    );
    // Mã của LMS tự khai báo không đổi được thành phiên đăng nhập.
    expectStatus(
      await anon().post('/lti/tickets/redeem', { ticket: code }),
      [401],
      'đổi mã lấy phiên',
    );

    const preview = await as('dat').post('/lti/launches/preview', {
      launch: code,
    });
    expectStatus(preview, [200], 'Đạt xem trước');
    expect(preview.data).toMatchObject({
      platformName: 'Moodle nhóm CSC10004',
      lmsUserName: 'Khổng Tiến Đạt',
      mode: 'learner',
      needsConfirm: true,
    });
    const unconfirmed = await as('dat').post('/lti/launches/open', {
      launch: code,
    });
    expectStatus(unconfirmed, [400], 'chưa xác nhận');
    expect(await memberOf(classId, ACCOUNTS.dat)).toBe(0);

    const opened = await as('dat').post('/lti/launches/open', {
      launch: code,
      confirm: true,
    });
    expectStatus(opened, [200], 'Đạt mở bài');
    expect(opened.data.path).toBe(`/learn/assignments/${id}`);
    expect(await memberOf(classId, ACCOUNTS.dat)).toBe(1);
    expect(
      (await as('dat').post(`/assignments/${other.data.id}/attempts`)).status,
    ).toBe(200);
    expectStatus(
      await as('dat').post(`/assignments/${id}/attempts`),
      [200, 201],
      'Đạt bắt đầu bài',
    );
    expectStatus(
      await as('dat').post('/lti/launches/open', {
        launch: code,
        confirm: true,
      }),
      [404],
      'mã đã dùng',
    );

    const next = await launch('sv-dat', id);
    expectStatus(
      await as('dat').post('/lti/launches/open', { launch: next }),
      [200],
      'Đạt mở lại, không hỏi nữa',
    );
  });

  it('giả danh: sub đã nối tài khoản khác bị từ chối; bài không phải của Huy cũng vậy (AC-71, RB-138)', async () => {
    const { classId, id } = await newAssignment();
    const forged = await as('khoa').post('/lti/launches/open', {
      launch: await launch('sv-dat', id),
      confirm: true,
    });
    expectStatus(forged, [409], 'Khoa dùng sub của Đạt');
    expect(forged.data.code).toBe('LTI_ACCOUNT_MISMATCH');
    expect(await memberOf(classId, ACCOUNTS.khoa)).toBe(0);

    const notMine = await as('khoa').post('/lti/launches/open', {
      launch: await launch('sv-khoa', randomUUID()),
      confirm: true,
    });
    expectStatus(notMine, [404], 'bài không có');
    const haAssignment = await as('ha').post('/assignments', {
      quizId: QUIZZES.avlPublic,
      classId: null,
    });
    expectStatus(haAssignment, [201], 'Hà giao bài bằng link');
    const foreign = await as('khoa').post('/lti/launches/open', {
      launch: await launch('sv-khoa', haAssignment.data.id),
      confirm: true,
    });
    expectStatus(foreign, [404], 'bài của Hà qua LMS của Huy');
    expect(foreign.data.code).toBe('ASSIGNMENT_NOT_FOUND');
    expect(
      await count('lti_user_links where account_id = $1', [ACCOUNTS.khoa]),
    ).toBe(0);
  });

  it('đội vận hành tắt thì khoá; xác minh thì xoá ghép cũ; sửa kết nối thì về Tự khai báo (RB-136, DR-37)', async () => {
    const admin = (body: object) =>
      as('vanhanh').patch(`/platform-admin/lti/platforms/${platformId}`, {
        ...lms('huy-1'),
        emailDomains: [],
        ...body,
      });
    expectStatus(await admin({ enabled: false }), [200], 'đội vận hành tắt');
    const locked = await as('huy').patch(`/lti/platforms/${platformId}`, {
      ...lms('huy-1'),
      enabled: true,
    });
    expectStatus(locked, [403], 'Huy tự bật lại');
    expect(locked.data.code).toBe('LTI_PLATFORM_LOCKED');

    const links = () =>
      count('lti_user_links where platform_id = $1', [platformId]);
    expect(await links()).toBe(1);
    const verified = await admin({
      enabled: true,
      status: 'VERIFIED',
      emailDomains: ['hcmus.edu.vn'],
    });
    expectStatus(verified, [200], 'xác minh');
    expect(verified.data).toMatchObject({
      status: 'VERIFIED',
      enabled: true,
      ownerId: ACCOUNTS.huy,
    });
    expect(await links()).toBe(0);
    expect(
      await count('lti_sessions where platform_id = $1', [platformId]),
    ).toBe(0);

    const edited = await as('huy').patch(`/lti/platforms/${platformId}`, {
      ...lms('huy-1'),
      deploymentIds: ['2'],
    });
    expectStatus(edited, [200], 'Huy sửa Deployment ID');
    expect(edited.data.status).toBe('SELF_DECLARED');
    expectStatus(
      await as('huy').delete(`/lti/platforms/${platformId}`),
      [204],
      'Huy xoá LMS',
    );
  });
});

describeDb('LMS giả gọi Classail thật (SCRUM-392, ADR-0013)', () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
  });
  const hits: { url: string; body: string }[] = [];
  let server: Server;
  let host = '';

  const b64 = (v: object) =>
    Buffer.from(JSON.stringify(v)).toString('base64url');
  function sign(claims: object): string {
    const input = `${b64({ alg: 'RS256', typ: 'JWT', kid: 'k1' })}.${b64(claims)}`;
    const sig = createSign('RSA-SHA256').update(input).sign(privateKey);
    return `${input}.${sig.toString('base64url')}`;
  }

  /** OIDC login rồi launch như trình duyệt; trả phản hồi của POST /lti/launch. */
  async function openFromLms(clientId: string, assignmentId: string) {
    const login = await anon().get('/lti/login', {
      params: {
        iss: host,
        client_id: clientId,
        login_hint: '5',
        target_link_uri: 'http://localhost:3333/api/v1/lti/launch',
      },
      maxRedirects: 0,
    });
    expectStatus(login, [302], 'LMS khởi tạo đăng nhập');
    const auth = new URL(login.headers['location']).searchParams;
    const now = Math.floor(Date.now() / 1000);
    const idToken = sign({
      iss: host,
      aud: clientId,
      sub: '5',
      iat: now,
      exp: now + 600,
      nonce: auth.get('nonce'),
      email: EMAILS.dat,
      name: 'Khổng Tiến Đạt',
      [`${LTI}message_type`]: 'LtiResourceLinkRequest',
      [`${LTI}version`]: '1.3.0',
      [`${LTI}deployment_id`]: '1',
      [`${LTI}target_link_uri`]: 'http://localhost:3333/api/v1/lti/launch',
      [`${LTI}resource_link`]: { id: '9' },
      [`${LTI}roles`]: [
        'http://purl.imsglobal.org/vocab/lis/v2/membership#Learner',
      ],
      [`${LTI}custom`]: { classail_assignment: assignmentId },
      [AGS]: {
        scope: ['https://purl.imsglobal.org/spec/lti-ags/scope/score'],
        lineitem: `${host}/lineitems/1`,
      },
    });
    return anon().post(
      '/lti/launch',
      new URLSearchParams({
        id_token: idToken,
        state: auth.get('state') ?? '',
      }),
      { maxRedirects: 0 },
    );
  }

  beforeAll(async () => {
    server = createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        hits.push({ url: req.url ?? '', body });
        res.setHeader('content-type', 'application/json');
        res.end(
          JSON.stringify(
            req.url === '/certs'
              ? {
                  keys: [
                    {
                      ...publicKey.export({ format: 'jwk' }),
                      kid: 'k1',
                      alg: 'RS256',
                      use: 'sig',
                    },
                  ],
                }
              : { access_token: 'tok', expires_in: 3600 },
          ),
        );
      });
    }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    host = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    expectStatus(await setLti(true), [200], 'bật công tắc LMS');
  });
  afterAll(async () => {
    await setLti(false);
    server.closeAllConnections();
    server.close();
  });

  it('LMS Đã xác minh: tài khoản có sẵn xác nhận một lần, lần sau tự đăng nhập, đóng bài thì điểm về LMS', async () => {
    const created = await as('vanhanh').post('/platform-admin/lti/platforms', {
      ...lms('truong', host),
      jwksUrl: `${host}/certs`,
      tokenUrl: `${host}/token`,
      emailDomains: ['hcmus.edu.vn'],
      // Repo demo LTI còn gửi trường này.
      orgId: null,
      enabled: true,
    });
    expectStatus(created, [201], 'đội vận hành khai báo LMS');
    expect(created.data).toMatchObject({ status: 'VERIFIED', ownerId: null });

    const { classId, id } = await newAssignment();
    // Đạt đã có tài khoản trùng email: không được cấp phiên trước khi chính Đạt đăng nhập và xác nhận.
    const first = await openFromLms('truong', id);
    expectStatus(first, [302], 'mở bài lần đầu');
    const code = /#l=(.+)$/.exec(first.headers['location'])?.[1];
    expect(code).toBeTruthy();
    expectStatus(
      await anon().post('/lti/tickets/redeem', { ticket: code }),
      [401],
      'mã mở không đổi được thành phiên',
    );
    const other = await as('huy').post('/lti/launches/open', {
      launch: code,
      confirm: true,
    });
    expectStatus(other, [409], 'người khác dùng mã mở của Đạt');
    expect(other.data).toMatchObject({ code: 'LTI_ACCOUNT_MISMATCH' });
    expectStatus(
      await as('dat').post('/lti/launches/open', {
        launch: code,
        confirm: true,
      }),
      [200],
      'Đạt xác nhận nối tài khoản',
    );

    const res = await openFromLms('truong', id);
    expectStatus(res, [302], 'mở bài từ LMS');
    const ticket = /#t=(.+)$/.exec(res.headers['location'])?.[1];
    expect(ticket).toBeTruthy();
    const redeemed = await anon().post('/lti/tickets/redeem', { ticket });
    expectStatus(redeemed, [200], 'đổi vé');
    expect(redeemed.data).toMatchObject({
      path: `/learn/assignments/${id}`,
      accountId: ACCOUNTS.dat,
    });
    expect(await memberOf(classId, ACCOUNTS.dat)).toBe(1);

    const attempt = await as('dat').post(`/assignments/${id}/attempts`);
    expectStatus(attempt, [200, 201], 'Đạt bắt đầu bài');
    expectStatus(
      await as('dat').post(`/attempts/${attempt.data.id}/submit`),
      [200, 201],
      'Đạt nộp bài',
    );
    expectStatus(
      await as('huy').post(`/assignments/${id}/close`),
      [200],
      'Huy đóng bài',
    );
    for (let i = 0; i < 50; i++) {
      if (hits.some((h) => h.url === '/lineitems/1/scores')) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    const score = hits.find((h) => h.url === '/lineitems/1/scores');
    expect(JSON.parse(score?.body ?? '{}')).toMatchObject({
      userId: '5',
      scoreGiven: 0,
      scoreMaximum: 10,
    });
  });

  it('LMS tự khai báo trỏ vào máy cục bộ: máy chủ không gọi, dù dòng đã nằm sẵn trong database (AC-72)', async () => {
    await withDb((db) =>
      db.query(
        `insert into lti_platforms (id, name, vendor, issuer, client_id, deployment_ids, auth_url, token_url, jwks_url, email_domains, owner_id, updated_at)
         values ($1, 'LMS nội bộ', 'OTHER', $2, 'noi-bo', '{1}', $2 || '/auth', $2 || '/token', $2 || '/certs', '{}', $3, now())`,
        [randomUUID(), host, ACCOUNTS.huy],
      ),
    );
    const { id } = await newAssignment();
    const before = hits.length;
    const res = await openFromLms('noi-bo', id);
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(hits).toHaveLength(before);
  });
});
