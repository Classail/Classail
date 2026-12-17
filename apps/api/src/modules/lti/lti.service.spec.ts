import { generateKeyPairSync } from 'node:crypto';
import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  jwtVerify,
  SignJWT,
  type CryptoKey,
  type JWTVerifyGetKey,
} from 'jose';
import type { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.validation';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import type { ClockService } from '../../infrastructure/clock/clock.service';
import type { SupabaseAdminService } from '../../infrastructure/supabase/supabase-admin.service';
import type { PlansService } from '../platform-system/plans.service';
import { LtiToolKeys } from './lti-tool';
import type {
  FeatureFlagRow,
  LtiAccountRow,
  LtiAssignmentRow,
  LtiGradedAttempts,
  LtiPlatformAdminRow,
  LtiPlatformData,
  LtiPlatformRow,
  LtiRepository,
  LtiScoreTarget,
  LtiSessionKind,
  LtiSessionRow,
} from './lti.repository';
import {
  LTI_AGS_CLAIM,
  LTI_CLAIM,
  LTI_DL_CLAIM,
  emailInDomains,
  LtiService,
} from './lti.service';

// Tích hợp LTI (F95): bảng kiểm id_token (docs/research/lti-moodle.md mục 2.4), công tắc, nhiều LMS, ghép tài khoản,
// chọn nội dung, gửi điểm. Token giả ký bằng khoá sinh trong test; LMS giả là JWKS cục bộ; database là kho trong bộ nhớ.

const MOODLE = 'http://localhost:8000';
const CANVAS = 'https://canvas.instructure.com';
const TOOL_URL = 'http://localhost:3333/api/v1/lti/launch';
const NOW = new Date('2026-12-15T02:00:00.000Z');
const NOW_S = Math.floor(NOW.getTime() / 1000);
const MINH = '0b000000-0000-4000-8000-000000000003';
const HA = '0b000000-0000-4000-8000-000000000001';
const ORG = '0a000000-0000-4000-8000-000000000001';
const ASSIGNMENT = '0d000000-0000-4000-8000-0000000000aa';
const RETURN_URL = `${MOODLE}/mod/lti/contentitem_return.php?course=2&id=1`;
const LEARNER = 'http://purl.imsglobal.org/vocab/lis/v2/membership#Learner';
const INSTRUCTOR =
  'http://purl.imsglobal.org/vocab/lis/v2/membership#Instructor';
const LINEITEM = `${MOODLE}/mod/lti/services.php/2/lineitems/7/lineitem?type_id=1`;

const toolPem = generateKeyPairSync('rsa', { modulusLength: 2048 })
  .privateKey.export({ format: 'pem', type: 'pkcs8' })
  .toString();

const ENV: Partial<Record<keyof Env, string>> = {
  LTI_TOOL_URL: TOOL_URL,
  LTI_PRIVATE_KEY: toolPem.replace(/\n/g, '\\n'),
  LTI_KEY_ID: 'classail-test-1',
  WEB_ORIGIN: 'http://localhost:3000',
  AUTH_DEV_BYPASS: 'true',
};

let moodleKey: CryptoKey;
let canvasKey: CryptoKey;
let otherKey: CryptoKey;
let moodleJwks: JWTVerifyGetKey;
let canvasJwks: JWTVerifyGetKey;

beforeAll(async () => {
  const m = await generateKeyPair('RS256');
  const c = await generateKeyPair('RS256');
  moodleKey = m.privateKey;
  canvasKey = c.privateKey;
  otherKey = (await generateKeyPair('RS256')).privateKey;
  moodleJwks = createLocalJWKSet({
    keys: [{ ...(await exportJWK(m.publicKey)), kid: 'm1', alg: 'RS256' }],
  });
  canvasJwks = createLocalJWKSet({
    keys: [{ ...(await exportJWK(c.publicKey)), kid: 'c1', alg: 'RS256' }],
  });
});

function platform(over: Partial<LtiPlatformRow> = {}): LtiPlatformRow {
  return {
    id: 'p-moodle',
    name: 'Moodle HCMUS',
    vendor: 'MOODLE',
    issuer: MOODLE,
    clientId: 'moodle-client',
    deploymentIds: ['1'],
    authUrl: `${MOODLE}/mod/lti/auth.php`,
    tokenUrl: `${MOODLE}/mod/lti/token.php`,
    jwksUrl: `${MOODLE}/mod/lti/certs.php`,
    emailDomains: ['hcmus.edu.vn'],
    orgId: ORG,
    enabled: true,
    lastLaunchAt: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...over,
  };
}

const CANVAS_PLATFORM = platform({
  id: 'p-canvas',
  name: 'Canvas thử',
  vendor: 'CANVAS',
  issuer: CANVAS,
  clientId: '10000000000001',
  deploymentIds: ['12:abc', '13:def'],
  authUrl: 'https://sso.canvaslms.com/api/lti/authorize_redirect',
  tokenUrl: 'https://sso.canvaslms.com/login/oauth2/token',
  jwksUrl: 'https://sso.canvaslms.com/api/lti/security/jwks',
  orgId: null,
});

/** Kho trong bộ nhớ thay cho Prisma. */
class FakeRepo implements LtiRepository {
  flag: FeatureFlagRow | null = { enabled: true, updatedAt: NOW };
  platforms: LtiPlatformRow[] = [platform(), CANVAS_PLATFORM];
  sessions = new Map<string, LtiSessionRow & { kind: LtiSessionKind }>();
  accounts: LtiAccountRow[] = [
    {
      id: MINH,
      email: 'minh.tran@hcmus.edu.vn',
      name: 'Trần Minh',
      deletedAt: null,
    },
    {
      id: HA,
      email: 'ha.nt@hcmus.edu.vn',
      name: 'Nguyễn Thu Hà',
      deletedAt: null,
    },
  ];
  userLinks = new Map<string, string>();
  orgMembers: { orgId: string; email: string; accountId: string }[] = [];
  recipients: { assignmentId: string; accountId: string }[] = [];
  assignment: LtiAssignmentRow | null = {
    id: ASSIGNMENT,
    ownerId: HA,
    title: 'Ngăn xếp và hàng đợi',
    status: 'OPEN',
    classId: '0c000000-0000-4000-8000-000000000001',
    classOrgId: ORG,
  };
  links: {
    id: string;
    platformId: string;
    resourceLinkId: string;
    assignmentId: string;
    lineitemUrl: string | null;
  }[] = [];
  members: {
    linkId: string;
    accountId: string;
    sub: string;
    status?: number | null;
  }[] = [];
  graded: LtiGradedAttempts | null = null;

  async getFlag() {
    return this.flag;
  }
  async setFlag(_k: string, enabled: boolean) {
    this.flag = { enabled, updatedAt: NOW };
    return this.flag;
  }
  async listPlatforms() {
    return this.platforms.map(admin);
  }
  async findPlatform(id: string) {
    const p = this.platforms.find((x) => x.id === id);
    return p ? admin(p) : null;
  }
  async findPlatformsByIssuer(issuer: string) {
    return this.platforms.filter((p) => p.issuer === issuer);
  }
  async findPlatformByIssuerClient(issuer: string, clientId: string) {
    return (
      this.platforms.find(
        (p) => p.issuer === issuer && p.clientId === clientId,
      ) ?? null
    );
  }
  async createPlatform(data: LtiPlatformData) {
    const row = platform({ ...data, id: `p-${this.platforms.length + 1}` });
    this.platforms.push(row);
    return admin(row);
  }
  async updatePlatform(id: string, data: LtiPlatformData) {
    const i = this.platforms.findIndex((p) => p.id === id);
    this.platforms[i] = { ...this.platforms[i], ...data };
    return admin(this.platforms[i]);
  }
  async deletePlatform(id: string) {
    this.platforms = this.platforms.filter((p) => p.id !== id);
  }
  async touchPlatform() {
    /* không cần */
  }
  async orgExists(orgId: string) {
    return orgId === ORG;
  }
  async createSession(input: {
    id: string;
    kind: LtiSessionKind;
    platformId: string;
    data: unknown;
    expiresAt: Date;
  }) {
    this.sessions.set(input.id, input);
  }
  async takeSession(kind: LtiSessionKind, id: string) {
    const s = await this.peekSession(kind, id);
    if (s) this.sessions.delete(id);
    return s;
  }
  async peekSession(kind: LtiSessionKind, id: string) {
    const s = this.sessions.get(id);
    return s && s.kind === kind ? s : null;
  }
  async deleteExpiredSessions(now: Date) {
    for (const [k, v] of this.sessions)
      if (v.expiresAt < now) this.sessions.delete(k);
  }
  async findLinkedAccount(platformId: string, sub: string) {
    const id = this.userLinks.get(`${platformId} ${sub}`);
    return this.accounts.find((a) => a.id === id) ?? null;
  }
  async findAccountByEmail(email: string) {
    return this.accounts.find((a) => a.email === email) ?? null;
  }
  async linkUser(platformId: string, sub: string, accountId: string) {
    this.userLinks.set(`${platformId} ${sub}`, accountId);
  }
  async isOrgMember(orgId: string, email: string) {
    return this.orgMembers.some((m) => m.orgId === orgId && m.email === email);
  }
  async admitLearnerToOrg(i: {
    orgId: string;
    accountId: string;
    email: string;
  }) {
    if (await this.isOrgMember(i.orgId, i.email)) return false;
    this.orgMembers.push(i);
    return true;
  }
  async findAssignment(id: string) {
    return this.assignment?.id === id ? this.assignment : null;
  }
  async addRecipient(assignmentId: string, accountId: string) {
    if (
      !this.recipients.some(
        (r) => r.assignmentId === assignmentId && r.accountId === accountId,
      )
    )
      this.recipients.push({ assignmentId, accountId });
  }
  async upsertResourceLink(i: {
    platformId: string;
    resourceLinkId: string;
    assignmentId: string;
    lineitemUrl: string | null;
  }) {
    let link = this.links.find(
      (l) =>
        l.platformId === i.platformId && l.resourceLinkId === i.resourceLinkId,
    );
    if (!link) {
      link = { id: `l${this.links.length + 1}`, ...i };
      this.links.push(link);
    } else if (i.lineitemUrl) link.lineitemUrl = i.lineitemUrl;
    return { id: link.id };
  }
  async addLinkMember(linkId: string, accountId: string, sub: string) {
    if (
      !this.members.some(
        (m) => m.linkId === linkId && m.accountId === accountId,
      )
    )
      this.members.push({ linkId, accountId, sub });
  }
  async findScoreTargets(assignmentId: string): Promise<LtiScoreTarget[]> {
    return this.links
      .filter((l) => l.assignmentId === assignmentId && l.lineitemUrl)
      .map((l) => ({
        linkId: l.id,
        lineitemUrl: l.lineitemUrl as string,
        platform: this.platforms.find((p) => p.id === l.platformId)!,
        members: this.members
          .filter((m) => m.linkId === l.id)
          .map(({ accountId, sub }) => ({ accountId, sub })),
      }));
  }
  async findGradedAttempts(_id: string, accountIds: string[]) {
    if (!this.graded) return null;
    return {
      ...this.graded,
      attempts: this.graded.attempts.filter((a) =>
        accountIds.includes(a.accountId),
      ),
    };
  }
  async recordScore(linkId: string, accountId: string, status: number | null) {
    const m = this.members.find(
      (x) => x.linkId === linkId && x.accountId === accountId,
    );
    if (m) m.status = status;
  }
}

function admin(p: LtiPlatformRow): LtiPlatformAdminRow {
  return { ...p, orgName: null, linkedUsers: 0, resourceLinks: 0 };
}

function makeService(
  opts: {
    env?: Partial<Record<keyof Env, string>>;
    supabase?: boolean;
    fetchFn?: jest.Mock;
  } = {},
) {
  let now = NOW;
  const clock = { now: () => now } as ClockService;
  const env = { ...ENV, ...opts.env };
  const config = {
    get: (k: keyof Env) => env[k],
  } as unknown as ConfigService<Env, true>;
  const repo = new FakeRepo();
  const supabase = {
    isConfigured: Boolean(opts.supabase),
    createUser: jest.fn(async (input: { email: string; name: string }) => {
      const id = '0b000000-0000-4000-8000-0000000000ff';
      repo.accounts.push({
        id,
        email: input.email,
        name: input.name,
        deletedAt: null,
      });
      return id;
    }),
    magicLinkTokenHash: jest.fn().mockResolvedValue('hash-1'),
  };
  const fetchFn = opts.fetchFn ?? jest.fn();
  const keys = new LtiToolKeys(config);
  const plans = { assertCanCreate: jest.fn().mockResolvedValue(undefined) };
  const service = new LtiService(
    repo,
    keys,
    config,
    clock,
    supabase as unknown as SupabaseAdminService,
    (url: string) =>
      url === CANVAS_PLATFORM.jwksUrl ? canvasJwks : moodleJwks,
    fetchFn,
    plans as unknown as PlansService,
  );
  return {
    service,
    repo,
    keys,
    supabase,
    fetchFn,
    plans,
    setNow: (d: Date) => {
      now = d;
    },
  };
}

/** Bước login như LMS; lấy state, nonce từ URL chuyển hướng. */
async function login(service: LtiService, over: Record<string, unknown> = {}) {
  const url = new URL(
    await service.buildAuthRedirect({
      iss: MOODLE,
      client_id: 'moodle-client',
      lti_deployment_id: '1',
      login_hint: '5',
      target_link_uri: TOOL_URL,
      lti_message_hint: '{"cmid":2}',
      ...over,
    }),
  );
  return {
    url,
    state: url.searchParams.get('state')!,
    nonce: url.searchParams.get('nonce')!,
  };
}

type Claims = Record<string, unknown>;

function claims(nonce: string, over: Claims = {}): Claims {
  return {
    nonce,
    sub: '5',
    email: 'minh.tran@hcmus.edu.vn',
    name: 'Trần Minh',
    [`${LTI_CLAIM}message_type`]: 'LtiResourceLinkRequest',
    [`${LTI_CLAIM}version`]: '1.3.0',
    [`${LTI_CLAIM}deployment_id`]: '1',
    [`${LTI_CLAIM}target_link_uri`]: TOOL_URL,
    [`${LTI_CLAIM}resource_link`]: { id: '2' },
    [`${LTI_CLAIM}context`]: {
      id: '2',
      title: 'Cấu trúc dữ liệu và giải thuật',
    },
    [`${LTI_CLAIM}roles`]: [LEARNER],
    [`${LTI_CLAIM}custom`]: { classail_assignment: ASSIGNMENT },
    [LTI_AGS_CLAIM]: { lineitem: LINEITEM },
    ...over,
  };
}

async function sign(
  body: Claims,
  o: {
    iss?: string;
    aud?: string | string[];
    iat?: number;
    exp?: number;
    key?: CryptoKey;
    kid?: string;
  } = {},
) {
  const iat = o.iat ?? NOW_S;
  return new SignJWT(
    Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined)),
  )
    .setProtectedHeader({ alg: 'RS256', kid: o.kid ?? 'm1' })
    .setIssuer(o.iss ?? MOODLE)
    .setAudience(o.aud ?? 'moodle-client')
    .setIssuedAt(iat)
    .setExpirationTime(o.exp ?? iat + 60)
    .sign(o.key ?? moodleKey);
}

async function expectCode(p: Promise<unknown>, code = 'UNAUTHENTICATED') {
  await expect(p).rejects.toBeInstanceOf(AppError);
  await expect(p).rejects.toMatchObject({ code });
}

const ticketOf = (url: string) => new URL(url).hash.replace('#t=', '');
const user = (id: string) => ({ id }) as AuthUser;

describe('Công tắc và khoá', () => {
  it('công tắc chung tắt (chưa có dòng): login trả 503 LTI_DISABLED', async () => {
    const { service, repo } = makeService();
    repo.flag = null;
    await expectCode(login(service), 'LTI_DISABLED');
  });

  it('bật lại có hiệu lực ngay ở request kế tiếp', async () => {
    const { service, repo } = makeService();
    repo.flag = { enabled: false, updatedAt: NOW };
    await expectCode(login(service), 'LTI_DISABLED');
    repo.flag = { enabled: true, updatedAt: NOW };
    await expect(login(service)).resolves.toBeTruthy();
  });

  it('nền tảng bị tắt: chỉ nền tảng đó bị chặn, kèm tên LMS', async () => {
    const { service, repo } = makeService();
    repo.platforms[0].enabled = false;
    await expect(login(service)).rejects.toMatchObject({
      code: 'LTI_DISABLED',
      detail: expect.stringContaining('Moodle HCMUS'),
    });
    await expect(
      login(service, {
        iss: CANVAS,
        client_id: CANVAS_PLATFORM.clientId,
        lti_deployment_id: '13:def',
      }),
    ).resolves.toBeTruthy();
  });

  it('thiếu khoá: login 503 AUTH_NOT_CONFIGURED, JWKS rỗng, trang quản trị báo chưa cấu hình', async () => {
    const { service, keys } = makeService({
      env: { LTI_PRIVATE_KEY: undefined },
    });
    await expectCode(login(service), 'AUTH_NOT_CONFIGURED');
    expect(service.jwks()).toEqual({ keys: [] });
    expect(keys.info()).toEqual({
      launchUrl: TOOL_URL,
      loginUrl: 'http://localhost:3333/api/v1/lti/login',
      jwksUrl: 'http://localhost:3333/api/v1/lti/jwks',
      keyConfigured: false,
    });
  });

  it('JWKS của Classail chỉ có khoá công khai, đúng kid', () => {
    const { service } = makeService();
    const [key] = service.jwks().keys;
    expect(key).toMatchObject({
      kty: 'RSA',
      kid: 'classail-test-1',
      alg: 'RS256',
      use: 'sig',
    });
    expect(key).not.toHaveProperty('d');
  });
});

describe('Login (OIDC)', () => {
  it('chuyển tới Authentication request URL của đúng LMS với state, nonce', async () => {
    const { service, repo } = makeService();
    const { url, state, nonce } = await login(service);
    expect(`${url.origin}${url.pathname}`).toBe(`${MOODLE}/mod/lti/auth.php`);
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: 'moodle-client',
      redirect_uri: TOOL_URL,
      response_mode: 'form_post',
      login_hint: '5',
      lti_message_hint: '{"cmid":2}',
    });
    expect(repo.sessions.get(state)).toMatchObject({
      kind: 'STATE',
      platformId: 'p-moodle',
      data: { nonce },
    });
  });

  it('LMS thứ hai (Canvas) có nhiều Deployment ID: nhận deployment nào trong danh sách', async () => {
    const { service } = makeService();
    const { url } = await login(service, {
      iss: CANVAS,
      client_id: CANVAS_PLATFORM.clientId,
      lti_deployment_id: '13:def',
    });
    expect(url.origin).toBe('https://sso.canvaslms.com');
  });

  it.each([
    ['iss lạ', { iss: 'http://moodle.khac' }],
    ['client_id lạ', { client_id: 'khac' }],
    ['deployment lạ', { lti_deployment_id: '99' }],
    [
      'target_link_uri ngoài Classail',
      { target_link_uri: 'http://evil/launch' },
    ],
  ])('từ chối %s', async (_, over) => {
    const { service } = makeService();
    await expectCode(login(service, over));
  });

  it('thiếu login_hint thì VALIDATION_FAILED', async () => {
    const { service } = makeService();
    await expectCode(
      login(service, { login_hint: undefined }),
      'VALIDATION_FAILED',
    );
  });
});

describe('verifyLaunch (bảng kiểm id_token, mục 2.4)', () => {
  it('token đúng: trả nền tảng, deployment, sub, email, custom, lineitem', async () => {
    const { service } = makeService();
    const { state, nonce } = await login(service);
    const launch = await service.verifyLaunch(await sign(claims(nonce)), state);
    expect(launch).toMatchObject({
      platform: { id: 'p-moodle' },
      deploymentId: '1',
      sub: '5',
      email: 'minh.tran@hcmus.edu.vn',
      isInstructor: false,
      resourceLinkId: '2',
      custom: { classail_assignment: ASSIGNMENT },
      lineitem: LINEITEM,
    });
  });

  it.each<[string, (n: string) => Promise<string>]>([
    ['ký bằng khoá khác', (n) => sign(claims(n), { key: otherKey })],
    ['sai iss', (n) => sign(claims(n), { iss: 'http://khac' })],
    ['sai aud', (n) => sign(claims(n), { aud: 'khac' })],
    [
      'nhiều aud thiếu azp',
      (n) => sign(claims(n), { aud: ['moodle-client', 'x'] }),
    ],
    ['azp khác client_id', (n) => sign(claims(n, { azp: 'khac' }))],
    [
      'hết hạn quá 60 giây lệch',
      (n) => sign(claims(n), { iat: NOW_S - 200, exp: NOW_S - 61 }),
    ],
    ['nonce sai', () => sign(claims('khac'))],
    [
      'deployment_id ngoài danh sách',
      (n) => sign(claims(n, { [`${LTI_CLAIM}deployment_id`]: '9' })),
    ],
    [
      'version khác 1.3.0',
      (n) => sign(claims(n, { [`${LTI_CLAIM}version`]: '1.1' })),
    ],
    [
      'message_type lạ',
      (n) => sign(claims(n, { [`${LTI_CLAIM}message_type`]: 'X' })),
    ],
    [
      'target_link_uri lạ',
      (n) =>
        sign(claims(n, { [`${LTI_CLAIM}target_link_uri`]: 'http://evil' })),
    ],
    [
      'thiếu roles',
      (n) => sign(claims(n, { [`${LTI_CLAIM}roles`]: undefined })),
    ],
    [
      'thiếu resource_link.id',
      (n) => sign(claims(n, { [`${LTI_CLAIM}resource_link`]: {} })),
    ],
    ['ẩn danh (không sub)', (n) => sign(claims(n, { sub: undefined }))],
  ])('từ chối: %s', async (_, make) => {
    const { service } = makeService();
    const { state, nonce } = await login(service);
    await expectCode(service.verifyLaunch(await make(nonce), state));
  });

  it('thiếu state hay id_token: 401 trước khi đọc công tắc (gọi thử khi tích hợp tắt không thành 503)', async () => {
    const { service, repo } = makeService();
    repo.flag = null;
    await expectCode(service.handleLaunch('', ''));
    await expectCode(service.handleLaunch('', 'state-bat-ky'));
  });

  it('state dùng một lần: phát lại bị từ chối', async () => {
    const { service } = makeService();
    const { state, nonce } = await login(service);
    const token = await sign(claims(nonce));
    await service.verifyLaunch(token, state);
    await expectCode(service.verifyLaunch(token, state));
  });

  it('state quá 10 phút bị từ chối', async () => {
    const { service, setNow } = makeService();
    const { state, nonce } = await login(service);
    setNow(new Date(NOW.getTime() + 11 * 60_000));
    await expectCode(service.verifyLaunch(await sign(claims(nonce)), state));
  });

  it('nền tảng bị tắt giữa login và launch thì từ chối', async () => {
    const { service, repo } = makeService();
    const { state, nonce } = await login(service);
    repo.platforms[0].enabled = false;
    await expectCode(
      service.verifyLaunch(await sign(claims(nonce)), state),
      'LTI_DISABLED',
    );
  });

  it('id_token kiểm bằng JWKS của LMS ghi ở state: token Canvas ký khoá Moodle bị từ chối', async () => {
    const { service } = makeService();
    const { state, nonce } = await login(service, {
      iss: CANVAS,
      client_id: CANVAS_PLATFORM.clientId,
      lti_deployment_id: '12:abc',
    });
    const body = claims(nonce, { [`${LTI_CLAIM}deployment_id`]: '12:abc' });
    const opts = { iss: CANVAS, aud: CANVAS_PLATFORM.clientId, kid: 'c1' };
    await expectCode(service.verifyLaunch(await sign(body, opts), state));
    const again = await login(service, {
      iss: CANVAS,
      client_id: CANVAS_PLATFORM.clientId,
      lti_deployment_id: '12:abc',
    });
    const ok = await service.verifyLaunch(
      await sign(
        claims(again.nonce, { [`${LTI_CLAIM}deployment_id`]: '12:abc' }),
        {
          ...opts,
          key: canvasKey,
        },
      ),
      again.state,
    );
    expect(ok.platform.id).toBe('p-canvas');
  });
});

describe('handleLaunch và redeem', () => {
  async function launch(
    ctx: ReturnType<typeof makeService>,
    over: Claims = {},
  ) {
    const { state, nonce } = await login(ctx.service);
    return ctx.service.handleLaunch(await sign(claims(nonce, over)), state);
  }

  it('người học: ghép theo email, vào tổ chức của lớp, danh sách được giao, nhớ sub; vé mở trang làm bài một lần', async () => {
    const ctx = makeService();
    const url = await launch(ctx);
    expect(url).toMatch(/^http:\/\/localhost:3000\/lti\/launch#t=/);
    expect(ctx.repo.userLinks.get('p-moodle 5')).toBe(MINH);
    expect(ctx.repo.orgMembers).toEqual([
      expect.objectContaining({ orgId: ORG, accountId: MINH }),
    ]);
    expect(ctx.repo.recipients).toEqual([
      { assignmentId: ASSIGNMENT, accountId: MINH },
    ]);
    expect(ctx.repo.links[0]).toMatchObject({
      resourceLinkId: '2',
      lineitemUrl: LINEITEM,
    });
    expect(ctx.repo.members).toEqual([
      { linkId: 'l1', accountId: MINH, sub: '5' },
    ]);

    const ticket = ticketOf(url);
    await expect(ctx.service.redeem(ticket)).resolves.toEqual({
      path: `/learn/assignments/${ASSIGNMENT}`,
      mode: 'learner',
      platformName: 'Moodle HCMUS',
      accountId: MINH,
    });
    await expectCode(ctx.service.redeem(ticket));
  });

  it('người học mới tính vào hạn mức gói như mời thành viên (RB-117); đã là thành viên thì không kiểm', async () => {
    const ctx = makeService();
    await launch(ctx);
    expect(ctx.plans.assertCanCreate).toHaveBeenCalledWith(ORG, 'member', 1);

    ctx.plans.assertCanCreate.mockClear();
    await launch(ctx);
    expect(ctx.plans.assertCanCreate).not.toHaveBeenCalled();
    expect(ctx.repo.orgMembers).toHaveLength(1);
  });

  it('tổ chức đủ hạn mức hay gói READ_ONLY: từ chối với cùng mã lỗi, không thêm thành viên hay danh sách được giao', async () => {
    const ctx = makeService();
    ctx.plans.assertCanCreate.mockRejectedValueOnce(
      new AppError('ORG_MEMBER_LIMIT', 'Gói Cơ bản cho tối đa 50 thành viên'),
    );
    await expectCode(launch(ctx), 'ORG_MEMBER_LIMIT');
    expect(ctx.repo.orgMembers).toEqual([]);
    expect(ctx.repo.recipients).toEqual([]);
    expect(ctx.repo.members).toEqual([]);

    ctx.plans.assertCanCreate.mockRejectedValueOnce(
      new AppError('PLAN_READ_ONLY', 'Gói dịch vụ của tổ chức đã hết hạn'),
    );
    await expectCode(launch(ctx), 'PLAN_READ_ONLY');
    expect(ctx.repo.orgMembers).toEqual([]);
  });

  it('bài giao bằng link: thêm vào tổ chức của nền tảng, không ghi danh sách được giao', async () => {
    const ctx = makeService();
    ctx.repo.assignment = {
      ...ctx.repo.assignment!,
      classId: null,
      classOrgId: null,
    };
    await launch(ctx);
    expect(ctx.repo.orgMembers[0]).toMatchObject({ orgId: ORG });
    expect(ctx.repo.recipients).toEqual([]);
  });

  it('giảng viên: mở màn theo dõi, không tự thêm vào tổ chức hay danh sách', async () => {
    const ctx = makeService();
    const url = await launch(ctx, {
      sub: '3',
      email: 'ha.nt@hcmus.edu.vn',
      [`${LTI_CLAIM}roles`]: [INSTRUCTOR],
    });
    expect(ctx.repo.orgMembers).toEqual([]);
    expect(ctx.repo.members).toEqual([]);
    await expect(ctx.service.redeem(ticketOf(url))).resolves.toMatchObject({
      path: `/teacher/assignments/${ASSIGNMENT}`,
      mode: 'teacher',
    });
  });

  it('đã ghép (nền tảng, sub): dùng tài khoản đó kể cả khi LMS không gửi email', async () => {
    const ctx = makeService();
    ctx.repo.userLinks.set('p-moodle 5', MINH);
    await launch(ctx, { email: undefined });
    expect(ctx.repo.members[0].accountId).toBe(MINH);
  });

  it('chưa ghép mà LMS không chia sẻ email: từ chối, nêu tên LMS', async () => {
    const ctx = makeService();
    await expect(launch(ctx, { email: undefined })).rejects.toMatchObject({
      detail: expect.stringContaining('Moodle HCMUS chưa chia sẻ email'),
    });
  });

  it('email ngoài tên miền của nền tảng bị từ chối; tên miền con được nhận', async () => {
    expect(emailInDomains('a@fit.hcmus.edu.vn', ['hcmus.edu.vn'])).toBe(true);
    expect(emailInDomains('a@evilhcmus.edu.vn', ['hcmus.edu.vn'])).toBe(false);
    const ctx = makeService();
    await expectCode(launch(ctx, { email: 'x@gmail.com' }), 'NOT_FOUND');
  });

  it('chưa có tài khoản, có Supabase: tạo người dùng đánh dấu created_via lti, đổi vé trả token_hash', async () => {
    const ctx = makeService({ supabase: true });
    const url = await launch(ctx, {
      sub: '9',
      email: 'Lan.Pham@FIT.hcmus.edu.vn',
      name: 'Phạm Lan',
    });
    expect(ctx.supabase.createUser).toHaveBeenCalledWith({
      email: 'lan.pham@fit.hcmus.edu.vn',
      name: 'Phạm Lan',
      emailConfirmed: true,
      metadata: { created_via: 'lti', lti_platform: 'p-moodle' },
    });
    const result = await ctx.service.redeem(ticketOf(url));
    expect(result).toMatchObject({ tokenHash: 'hash-1' });
    expect(result).not.toHaveProperty('accountId');
  });

  it('chưa có tài khoản, không có Supabase: NOT_FOUND', async () => {
    const ctx = makeService();
    await expectCode(
      launch(ctx, { sub: '9', email: 'moi@hcmus.edu.vn' }),
      'NOT_FOUND',
    );
  });

  it('tài khoản đã xoá: từ chối, không tạo lại', async () => {
    const ctx = makeService({ supabase: true });
    ctx.repo.accounts[0].deletedAt = NOW;
    await expectCode(launch(ctx), 'NOT_FOUND');
    expect(ctx.supabase.createUser).not.toHaveBeenCalled();
  });

  it('hoạt động chưa gắn bài hay bài không còn: báo lỗi', async () => {
    const ctx = makeService();
    await expectCode(
      launch(ctx, { [`${LTI_CLAIM}custom`]: {} }),
      'VALIDATION_FAILED',
    );
    ctx.repo.assignment = null;
    await expectCode(launch(ctx), 'ASSIGNMENT_NOT_FOUND');
  });

  it('hoạt động thêm trước khi đổi tên (tham số aquora_assignment) vẫn mở được bài', async () => {
    const ctx = makeService();
    await expect(
      launch(ctx, {
        [`${LTI_CLAIM}custom`]: { aquora_assignment: ASSIGNMENT },
      }),
    ).resolves.toBeTruthy();
  });

  it('vé quá 60 giây bị từ chối; tắt công tắc thì không đổi vé được', async () => {
    const ctx = makeService();
    const url = await launch(ctx);
    ctx.setNow(new Date(NOW.getTime() + 61_000));
    await expectCode(ctx.service.redeem(ticketOf(url)));
    ctx.setNow(NOW);
    const url2 = await launch(ctx);
    ctx.repo.flag = { enabled: false, updatedAt: NOW };
    await expectCode(ctx.service.redeem(ticketOf(url2)), 'LTI_DISABLED');
  });

  it('không Supabase, không AUTH_DEV_BYPASS: không đổi được vé', async () => {
    const ctx = makeService({ env: { AUTH_DEV_BYPASS: undefined } });
    const url = await launch(ctx);
    await expectCode(ctx.service.redeem(ticketOf(url)), 'AUTH_NOT_CONFIGURED');
  });
});

describe('Chọn nội dung (Deep Linking)', () => {
  async function deepLinkLaunch(
    ctx: ReturnType<typeof makeService>,
    roles = [INSTRUCTOR],
  ) {
    const { state, nonce } = await login(ctx.service);
    const url = await ctx.service.handleLaunch(
      await sign(
        claims(nonce, {
          sub: '3',
          email: 'ha.nt@hcmus.edu.vn',
          [`${LTI_CLAIM}message_type`]: 'LtiDeepLinkingRequest',
          [`${LTI_CLAIM}resource_link`]: undefined,
          [`${LTI_CLAIM}roles`]: roles,
          [`${LTI_DL_CLAIM}deep_linking_settings`]: {
            deep_link_return_url: RETURN_URL,
            accept_types: ['ltiResourceLink'],
            data: 'opaque',
          },
        }),
      ),
      state,
    );
    const { path } = await ctx.service.redeem(ticketOf(url));
    return new URL(path, 'http://x').searchParams.get('c')!;
  }

  it('giảng viên chọn bài: phản hồi ký bằng khoá Classail, LMS kiểm được bằng JWKS', async () => {
    const ctx = makeService();
    const id = await deepLinkLaunch(ctx);
    await expect(ctx.service.getDeepLink(id, user(HA))).resolves.toEqual({
      contextTitle: 'Cấu trúc dữ liệu và giải thuật',
      platformName: 'Moodle HCMUS',
    });
    const res = await ctx.service.respondDeepLink(id, user(HA), ASSIGNMENT);
    expect(res.returnUrl).toBe(RETURN_URL);
    const { payload, protectedHeader } = await jwtVerify(
      res.jwt,
      createLocalJWKSet(ctx.service.jwks() as never),
      { issuer: 'moodle-client', audience: MOODLE, currentDate: NOW },
    );
    expect(protectedHeader.kid).toBe('classail-test-1');
    expect(payload).toMatchObject({
      [`${LTI_CLAIM}deployment_id`]: '1',
      [`${LTI_CLAIM}message_type`]: 'LtiDeepLinkingResponse',
      [`${LTI_DL_CLAIM}data`]: 'opaque',
      [`${LTI_DL_CLAIM}content_items`]: [
        expect.objectContaining({
          url: TOOL_URL,
          custom: { classail_assignment: ASSIGNMENT },
          lineItem: expect.objectContaining({ scoreMaximum: 10 }),
        }),
      ],
    });
    await expectCode(ctx.service.respondDeepLink(id, user(HA), ASSIGNMENT));
  });

  it('người học gửi yêu cầu chọn nội dung bị từ chối', async () => {
    const ctx = makeService();
    await expectCode(deepLinkLaunch(ctx, [LEARNER]), 'ORG_ROLE_REQUIRED');
  });

  it('tài khoản khác, bài không phải của mình, bài đã đóng: từ chối và giữ phiên', async () => {
    const ctx = makeService();
    const id = await deepLinkLaunch(ctx);
    await expectCode(ctx.service.getDeepLink(id, user(MINH)));
    ctx.repo.assignment = { ...ctx.repo.assignment!, ownerId: MINH };
    await expectCode(
      ctx.service.respondDeepLink(id, user(HA), ASSIGNMENT),
      'NOT_OWNER',
    );
    ctx.repo.assignment = {
      ...ctx.repo.assignment!,
      ownerId: HA,
      status: 'CLOSED',
    };
    await expectCode(
      ctx.service.respondDeepLink(id, user(HA), ASSIGNMENT),
      'ASSIGNMENT_CLOSED',
    );
    await expect(ctx.service.getDeepLink(id, user(HA))).resolves.toBeTruthy();
  });

  it('phiên chọn bài quá 30 phút bị từ chối', async () => {
    const ctx = makeService();
    const id = await deepLinkLaunch(ctx);
    ctx.setNow(new Date(NOW.getTime() + 31 * 60_000));
    await expectCode(ctx.service.getDeepLink(id, user(HA)));
  });
});

describe('Gửi điểm (AGS)', () => {
  const QUESTIONS = [
    {
      type: 'SINGLE_CHOICE',
      prompt: 'a',
      options: ['x', 'y'],
      correctIndex: 0,
    },
    {
      type: 'SINGLE_CHOICE',
      prompt: 'b',
      options: ['x', 'y'],
      correctIndex: 1,
    },
    {
      type: 'SINGLE_CHOICE',
      prompt: 'c',
      options: ['x', 'y'],
      correctIndex: 0,
    },
  ];

  function withLink(ctx: ReturnType<typeof makeService>) {
    ctx.repo.links.push({
      id: 'l1',
      platformId: 'p-moodle',
      resourceLinkId: '2',
      assignmentId: ASSIGNMENT,
      lineitemUrl: LINEITEM,
    });
    ctx.repo.members.push({ linkId: 'l1', accountId: MINH, sub: '5' });
    ctx.repo.graded = {
      questions: QUESTIONS,
      attempts: [
        {
          accountId: MINH,
          answers: [
            { questionIndex: 0, response: null, choice: 0 },
            { questionIndex: 1, response: null, choice: 1 },
            { questionIndex: 2, response: null, choice: 1 },
          ],
        },
      ],
    };
  }

  const okFetch = () =>
    jest.fn(async (url: string) =>
      url.endsWith('/token.php')
        ? new Response(
            JSON.stringify({ access_token: 'tok', expires_in: 3600 }),
          )
        : new Response('', { status: 200 }),
    );

  it('đóng bài: xin token bằng client_assertion, gửi grade10 về /scores, lưu mã trả về', async () => {
    const fetchFn = okFetch();
    const ctx = makeService({ fetchFn });
    withLink(ctx);
    await ctx.service.onAssignmentClosed({
      assignmentId: ASSIGNMENT,
      title: 't',
      recipientIds: [MINH],
    });
    const [tokenCall, scoreCall] = fetchFn.mock.calls as unknown as [
      string,
      RequestInit,
    ][];
    expect(tokenCall[0]).toBe(`${MOODLE}/mod/lti/token.php`);
    expect(String(tokenCall[1].body)).toContain('client_assertion=');
    expect(scoreCall[0]).toBe(
      `${MOODLE}/mod/lti/services.php/2/lineitems/7/lineitem/scores?type_id=1`,
    );
    expect(JSON.parse(String(scoreCall[1].body))).toMatchObject({
      userId: '5',
      scoreGiven: 6.67,
      scoreMaximum: 10,
      gradingProgress: 'FullyGraded',
      timestamp: NOW.toISOString(),
    });
    expect(ctx.repo.members[0].status).toBe(200);
  });

  it('công tắc tắt hoặc nền tảng tắt: không gọi LMS', async () => {
    const fetchFn = okFetch();
    const ctx = makeService({ fetchFn });
    withLink(ctx);
    ctx.repo.flag = { enabled: false, updatedAt: NOW };
    await expect(ctx.service.pushScores(ASSIGNMENT)).resolves.toEqual([]);
    ctx.repo.flag = { enabled: true, updatedAt: NOW };
    ctx.repo.platforms[0].enabled = false;
    await expect(ctx.service.pushScores(ASSIGNMENT)).resolves.toEqual([]);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('chấm lại sau khi đóng: chỉ gửi lại cho người được tăng điểm', async () => {
    const fetchFn = okFetch();
    const ctx = makeService({ fetchFn });
    withLink(ctx);
    await ctx.service.onActivityRegraded({
      type: 'ASSIGNMENT',
      activityId: ASSIGNMENT,
      title: 't',
      recipientIds: [HA],
    });
    expect(fetchFn).not.toHaveBeenCalled();
    await ctx.service.onActivityRegraded({
      type: 'ASSIGNMENT',
      activityId: ASSIGNMENT,
      title: 't',
      recipientIds: [MINH],
    });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('LMS từ chối điểm: chỉ ghi log và lưu mã, không ném lỗi', async () => {
    const fetchFn = jest.fn(async (url: string) =>
      url.endsWith('/token.php')
        ? new Response(JSON.stringify({ access_token: 'tok' }))
        : new Response('conflict', { status: 409 }),
    );
    const ctx = makeService({ fetchFn });
    withLink(ctx);
    await expect(
      ctx.service.onAssignmentClosed({
        assignmentId: ASSIGNMENT,
        title: 't',
        recipientIds: [],
      }),
    ).resolves.toBeUndefined();
    expect(ctx.repo.members[0].status).toBe(409);
  });

  it('bài chưa có hoạt động LMS: không đọc công tắc, không gọi LMS', async () => {
    const fetchFn = jest.fn();
    const ctx = makeService({ fetchFn });
    const spy = jest.spyOn(ctx.repo, 'getFlag');
    await expect(ctx.service.pushScores(ASSIGNMENT)).resolves.toEqual([]);
    expect(spy).not.toHaveBeenCalled();
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
