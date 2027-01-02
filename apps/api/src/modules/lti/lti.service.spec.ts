import { generateKeyPairSync } from 'node:crypto';
import {
  createLocalJWKSet,
  decodeJwt,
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
  LtiToolKeyRow,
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
const SPACE = '0a000000-0000-4000-8000-000000000001';
const CLASS = '0c000000-0000-4000-8000-000000000001';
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
    ownerId: null,
    status: 'VERIFIED',
    verifiedAt: NOW,
    enabled: true,
    lockedAt: null,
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
      admin: false,
    },
    {
      id: HA,
      email: 'ha.nt@hcmus.edu.vn',
      name: 'Nguyễn Thu Hà',
      deletedAt: null,
      admin: false,
    },
  ];
  userLinks = new Map<string, string>();
  classMembers: { classId: string; accountId: string }[] = [];
  recipients: { assignmentId: string; accountId: string }[] = [];
  assignment: LtiAssignmentRow | null = {
    id: ASSIGNMENT,
    ownerId: HA,
    title: 'Ngăn xếp và hàng đợi',
    status: 'OPEN',
    classId: CLASS,
    classroom: {
      orgId: SPACE,
      orgSuspended: false,
      archived: false,
      managerIds: [HA],
    },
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
  async listOwnedPlatforms(ownerId: string) {
    return this.platforms.filter((p) => p.ownerId === ownerId).map(admin);
  }
  async createOwnedPlatform(data: LtiPlatformData & { ownerId: string }) {
    return this.createPlatform(data);
  }
  async createPlatform(data: LtiPlatformData) {
    const row = platform({ ...data, id: `p-${this.platforms.length + 1}` });
    this.platforms.push(row);
    return admin(row);
  }
  async updatePlatform(id: string, data: Partial<LtiPlatformData>) {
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
  toolKeys = new Map<string, LtiToolKeyRow>();
  async findToolKey(ownerId: string) {
    return this.toolKeys.get(ownerId) ?? null;
  }
  async findPublicJwk(id: string) {
    return (
      [...this.toolKeys.values()].find((k) => k.id === id)?.publicJwk ?? null
    );
  }
  async createToolKey(ownerId: string, key: LtiToolKeyRow) {
    if (!this.toolKeys.has(ownerId)) this.toolKeys.set(ownerId, key);
  }
  async replaceToolKey(ownerId: string, oldKid: string, key: LtiToolKeyRow) {
    if (this.toolKeys.get(ownerId)?.kid === oldKid)
      this.toolKeys.set(ownerId, key);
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
  async findLinkedSub(platformId: string, accountId: string) {
    for (const [key, id] of this.userLinks)
      if (id === accountId && key.startsWith(`${platformId} `))
        return key.slice(platformId.length + 1);
    return null;
  }
  async linkUserOnce(platformId: string, sub: string, accountId: string) {
    const key = `${platformId} ${sub}`;
    if (!this.userLinks.has(key)) this.userLinks.set(key, accountId);
    return this.userLinks.get(key) === accountId;
  }
  async isClassMember(classId: string, accountId: string) {
    return this.classMembers.some(
      (m) => m.classId === classId && m.accountId === accountId,
    );
  }
  async addClassMember(classId: string, accountId: string) {
    this.classMembers.push({ classId, accountId });
  }
  async findLinkedAssignmentId(platformId: string, resourceLinkId: string) {
    return (
      this.links.find(
        (l) =>
          l.platformId === platformId && l.resourceLinkId === resourceLinkId,
      )?.assignmentId ?? null
    );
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
  return { ...p, ownerName: null, linkedUsers: 0, resourceLinks: 0 };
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
        admin: false,
      });
      return id;
    }),
    magicLinkTokenHash: jest.fn().mockResolvedValue('hash-1'),
  };
  const fetchFn = opts.fetchFn ?? jest.fn();
  const keys = new LtiToolKeys(config);
  const plans = {
    assertCanAddLearners: jest.fn().mockResolvedValue(undefined),
    requireAccountFeature: jest.fn().mockResolvedValue(undefined),
  };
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
const user = (id: string) =>
  ({
    id,
    email: id === HA ? 'ha.nt@hcmus.edu.vn' : 'minh.tran@hcmus.edu.vn',
  }) as AuthUser;

/** Trần Minh (sub 5) và Nguyễn Thu Hà (sub 3) đã nối tài khoản với Moodle từ trước. */
function remember({ repo }: { repo: FakeRepo }) {
  repo.userLinks.set('p-moodle 5', MINH);
  repo.userLinks.set('p-moodle 3', HA);
}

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

describe('Khoá riêng của người khai báo (DR-37)', () => {
  it('mỗi tài khoản một khoá, dùng lại lần sau; database không có khoá riêng dạng đọc được', async () => {
    const { keys, repo, service } = makeService();
    const [a, again] = [
      await keys.ownerKey(HA, repo),
      await keys.ownerKey(HA, repo),
    ];
    const b = await keys.ownerKey(MINH, repo);
    expect(again.row).toEqual(a.row);
    expect(b.row.id).not.toBe(a.row.id);
    expect(b.row.publicJwk.n).not.toBe(a.row.publicJwk.n);
    const der = a.signer.privateKey.export({ format: 'der', type: 'pkcs8' });
    expect(a.row.sealedPrivateKey).not.toContain(der.toString('base64url'));
    const { keys: published } = await service.ownerJwks(a.row.id);
    expect(published).toEqual([
      expect.objectContaining({ kid: a.row.kid, alg: 'RS256', use: 'sig' }),
    ]);
    expect(Object.keys(published[0]).sort()).toEqual(
      ['alg', 'e', 'kid', 'kty', 'n', 'use'].sort(),
    );
    expect(keys.infoFor(a.row).jwksUrl).toBe(
      `http://localhost:3333/api/v1/lti/jwks/${a.row.id}`,
    );
    expect(keys.infoFor(null).jwksUrl).toBeNull();
  });

  it('id không có hay sai dạng: danh sách rỗng', async () => {
    const { service } = makeService();
    for (const id of ['x', ASSIGNMENT])
      await expect(service.ownerJwks(id)).resolves.toEqual({ keys: [] });
  });

  it('hai request cùng lúc: cùng dùng khoá đã lưu', async () => {
    const { keys, repo } = makeService();
    const [a, b] = await Promise.all([
      keys.ownerKey(HA, repo),
      keys.ownerKey(HA, repo),
    ]);
    expect(a.signer.keyId).toBe(b.signer.keyId);
  });

  it('LTI_PRIVATE_KEY đổi: sinh khoá mới, giữ địa chỉ JWKS; đổi chỗ khoá giữa hai dòng không giải mã được', async () => {
    const { keys, repo } = makeService();
    const old = (await keys.ownerKey(HA, repo)).row;
    const other = makeService({
      env: {
        LTI_PRIVATE_KEY: generateKeyPairSync('rsa', { modulusLength: 2048 })
          .privateKey.export({ format: 'pem', type: 'pkcs8' })
          .toString(),
      },
    }).keys;
    const rotated = (await other.ownerKey(HA, repo)).row;
    expect(rotated.id).toBe(old.id);
    expect(rotated.kid).not.toBe(old.kid);

    const minh = (await other.ownerKey(MINH, repo)).row;
    repo.toolKeys.set(MINH, {
      ...minh,
      sealedPrivateKey: rotated.sealedPrivateKey,
    });
    expect((await other.ownerKey(MINH, repo)).row.kid).not.toBe(minh.kid);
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

  it('người học đã nối: vào lớp, danh sách được giao, nhớ sub; vé mở trang làm bài một lần', async () => {
    const ctx = makeService();
    remember(ctx);
    const url = await launch(ctx);
    expect(url).toMatch(/^http:\/\/localhost:3000\/lti\/launch#t=/);
    expect(ctx.repo.userLinks.get('p-moodle 5')).toBe(MINH);
    expect(ctx.repo.classMembers).toEqual([
      { classId: CLASS, accountId: MINH },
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

  it('người học mới tính vào hạn mức người học của chủ lớp (RB-125, RB-138); đang học lớp thì không kiểm', async () => {
    const ctx = makeService();
    remember(ctx);
    await launch(ctx);
    expect(ctx.plans.assertCanAddLearners).toHaveBeenCalledWith(
      SPACE,
      { accountIds: [MINH] },
      'learner',
    );

    ctx.plans.assertCanAddLearners.mockClear();
    await launch(ctx);
    expect(ctx.plans.assertCanAddLearners).not.toHaveBeenCalled();
    expect(ctx.repo.classMembers).toHaveLength(1);
  });

  it.each([
    ['CLASS_FULL', { full: true }],
    ['ORG_SUSPENDED', { orgSuspended: true }],
    ['CLASS_ARCHIVED', { archived: true }],
  ])(
    'không vào được lớp (%s): từ chối, không thêm vào lớp hay danh sách được giao',
    async (code, why: Record<string, boolean>) => {
      const ctx = makeService();
      remember(ctx);
      if (why['full'])
        ctx.plans.assertCanAddLearners.mockRejectedValueOnce(
          new AppError('CLASS_FULL', 'Lớp đã đủ người học'),
        );
      else
        ctx.repo.assignment = {
          ...ctx.repo.assignment!,
          classroom: {
            orgId: SPACE,
            orgSuspended: false,
            archived: false,
            managerIds: [HA],
            ...why,
          },
        };
      await expectCode(launch(ctx), code);
      expect(ctx.repo.classMembers).toEqual([]);
      expect(ctx.repo.recipients).toEqual([]);
      expect(ctx.repo.members).toEqual([]);
    },
  );

  it('Admin của nhóm mở bài từ LMS: không thành người học (RB-142)', async () => {
    const ctx = makeService();
    remember(ctx);
    ctx.repo.assignment!.classroom!.managerIds.push(MINH);
    await launch(ctx);
    expect(ctx.repo.classMembers).toEqual([]);
    expect(ctx.repo.recipients).toEqual([]);
    expect(ctx.repo.members).toEqual([]);
  });

  it('bài giao bằng link hay bài đã đóng: không thêm vào lớp hay danh sách được giao', async () => {
    const ctx = makeService();
    remember(ctx);
    ctx.repo.assignment = {
      ...ctx.repo.assignment!,
      classId: null,
      classroom: null,
    };
    await launch(ctx);
    const closed = makeService();
    remember(closed);
    closed.repo.assignment = { ...closed.repo.assignment!, status: 'CLOSED' };
    await launch(closed);
    for (const { repo } of [ctx, closed]) {
      expect(repo.classMembers).toEqual([]);
      expect(repo.recipients).toEqual([]);
      expect(repo.members).toHaveLength(1);
    }
  });

  it('hoạt động mở lần đầu cần chủ bài có tính năng LMS; hoạt động đã mở vẫn chạy khi hết gói (RB-138)', async () => {
    const ctx = makeService();
    remember(ctx);
    const expired = new AppError('PLAN_FEATURE_REQUIRED', 'x');
    ctx.plans.requireAccountFeature.mockRejectedValueOnce(expired);
    await expectCode(launch(ctx), 'PLAN_FEATURE_REQUIRED');
    expect(ctx.repo.links).toEqual([]);

    await launch(ctx);
    expect(ctx.plans.requireAccountFeature).toHaveBeenLastCalledWith(
      HA,
      'LMS',
      false,
    );
    ctx.plans.requireAccountFeature.mockRejectedValue(expired);
    await expect(launch(ctx)).resolves.toBeTruthy();
  });

  it('chủ bài mở với vai trò người học: vào màn theo dõi, không thành người học của lớp mình', async () => {
    const ctx = makeService();
    remember(ctx);
    const url = await launch(ctx, { sub: '3', email: 'ha.nt@hcmus.edu.vn' });
    await expect(ctx.service.redeem(ticketOf(url))).resolves.toMatchObject({
      mode: 'teacher',
    });
    expect(ctx.repo.classMembers).toEqual([]);
    expect(ctx.repo.recipients).toEqual([]);
  });

  it('giảng viên: mở màn theo dõi, không tự thêm vào lớp hay danh sách', async () => {
    const ctx = makeService();
    remember(ctx);
    const url = await launch(ctx, {
      sub: '3',
      email: 'ha.nt@hcmus.edu.vn',
      [`${LTI_CLAIM}roles`]: [INSTRUCTOR],
    });
    expect(ctx.repo.classMembers).toEqual([]);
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
    remember(ctx);
    await expectCode(
      launch(ctx, { [`${LTI_CLAIM}custom`]: {} }),
      'VALIDATION_FAILED',
    );
    ctx.repo.assignment = null;
    await expectCode(launch(ctx), 'ASSIGNMENT_NOT_FOUND');
  });

  it('hoạt động thêm trước khi đổi tên (tham số aquora_assignment) vẫn mở được bài', async () => {
    const ctx = makeService();
    remember(ctx);
    await expect(
      launch(ctx, {
        [`${LTI_CLAIM}custom`]: { aquora_assignment: ASSIGNMENT },
      }),
    ).resolves.toBeTruthy();
  });

  it('vé quá 60 giây bị từ chối; tắt công tắc thì không đổi vé được', async () => {
    const ctx = makeService();
    remember(ctx);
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
    remember(ctx);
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
    remember(ctx);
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
    remember(ctx);
    await expectCode(deepLinkLaunch(ctx, [LEARNER]), 'NOT_OWNER');
  });

  it('tài khoản khác, bài không phải của mình, bài đã đóng: từ chối và giữ phiên', async () => {
    const ctx = makeService();
    remember(ctx);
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
    remember(ctx);
    const id = await deepLinkLaunch(ctx);
    ctx.setNow(new Date(NOW.getTime() + 31 * 60_000));
    await expectCode(ctx.service.getDeepLink(id, user(HA)));
  });
});

describe('LMS Đã xác minh, tài khoản có sẵn (SCRUM-396, SCRUM-397)', () => {
  async function launch(
    ctx: ReturnType<typeof makeService>,
    over: Claims = {},
  ) {
    const { state, nonce } = await login(ctx.service);
    return ctx.service.handleLaunch(await sign(claims(nonce, over)), state);
  }
  const codeOf = (url: string) => {
    expect(url).toMatch(/^http:\/\/localhost:3000\/lti\/launch#l=/);
    return new URL(url).hash.replace('#l=', '');
  };

  it('email trùng tài khoản có sẵn: không cấp phiên, không nối; chủ tài khoản đăng nhập và xác nhận một lần', async () => {
    const ctx = makeService({ supabase: true });
    const code = codeOf(await launch(ctx));
    expect(ctx.repo.userLinks.size).toBe(0);
    expect(ctx.repo.classMembers).toEqual([]);
    expect(ctx.supabase.magicLinkTokenHash).not.toHaveBeenCalled();
    await expectCode(ctx.service.redeem(code));

    await expect(
      ctx.service.previewLaunch(user(MINH), code),
    ).resolves.toMatchObject({ needsConfirm: true });
    await expectCode(
      ctx.service.openLaunch(user(MINH), { launch: code }),
      'VALIDATION_FAILED',
    );
    await expect(
      ctx.service.openLaunch(user(MINH), { launch: code, confirm: true }),
    ).resolves.toMatchObject({ path: `/learn/assignments/${ASSIGNMENT}` });
    expect(ctx.repo.userLinks.get('p-moodle 5')).toBe(MINH);

    // Đã nối: lần sau vào thẳng bằng vé.
    expect(await launch(ctx)).toContain('/lti/launch#t=');
  });

  it('chỉ tài khoản trùng email LMS gửi mới nối được: mã mở đưa cho người khác không dùng được', async () => {
    const ctx = makeService();
    const code = codeOf(await launch(ctx));
    for (const run of [
      () => ctx.service.previewLaunch(user(HA), code),
      () => ctx.service.openLaunch(user(HA), { launch: code, confirm: true }),
    ])
      await expectCode(run(), 'LTI_ACCOUNT_MISMATCH');
    expect(ctx.repo.userLinks.size).toBe(0);
  });

  it('LMS được xác minh giữa lúc mở và lúc xác nhận: mã cũ không nối được', async () => {
    const ctx = makeService();
    ctx.repo.platforms[0] = platform({ ownerId: HA, status: 'SELF_DECLARED' });
    const code = codeOf(await launch(ctx));
    ctx.repo.platforms[0] = platform({ ownerId: HA });
    await expectCode(
      ctx.service.openLaunch(user(MINH), { launch: code, confirm: true }),
      'LTI_ACCOUNT_MISMATCH',
    );
  });

  it('LMS tạo lại người dùng (sub mới, cùng email): xác nhận lại rồi nối thêm', async () => {
    const ctx = makeService();
    ctx.repo.userLinks.set('p-moodle 4', MINH);
    const code = codeOf(await launch(ctx));
    await ctx.service.openLaunch(user(MINH), { launch: code, confirm: true });
    expect(ctx.repo.userLinks.get('p-moodle 5')).toBe(MINH);
  });

  it('tài khoản quản trị: không nối được, đã nối từ trước cũng không được cấp phiên', async () => {
    const ctx = makeService();
    ctx.repo.accounts[0].admin = true;
    const code = codeOf(await launch(ctx));
    await expectCode(
      ctx.service.openLaunch(
        { ...user(MINH), isPlatformAdmin: true },
        { launch: code, confirm: true },
      ),
      'REGULAR_ACCOUNT_ONLY',
    );
    ctx.repo.userLinks.set('p-moodle 5', MINH);
    await expectCode(launch(ctx), 'REGULAR_ACCOUNT_ONLY');
  });

  it('tên miền đã bỏ khỏi LMS: tài khoản đã nối không được cấp phiên (SCRUM-405)', async () => {
    const ctx = makeService({ supabase: true });
    ctx.repo.accounts[0].email = 'minh.tran@student.hcmus.edu.vn';
    ctx.repo.userLinks.set('p-moodle 5', MINH);
    expect(await launch(ctx)).toContain('/lti/launch#t=');

    // Kiểm theo email của tài khoản Classail, không theo email LMS gửi.
    ctx.repo.platforms[0] = platform({ emailDomains: ['fit.hcmus.edu.vn'] });
    for (const email of [undefined, 'minh.tran@fit.hcmus.edu.vn'])
      await expect(launch(ctx, { email })).rejects.toMatchObject({
        code: 'NOT_FOUND',
        detail: expect.stringContaining('fit.hcmus.edu.vn'),
      });

    // Thêm lại tên miền thì dùng tiếp được, không phải nối lại.
    ctx.repo.platforms[0] = platform();
    expect(await launch(ctx)).toContain('/lti/launch#t=');
  });

  it('tên miền bị bỏ giữa lúc mở và lúc xác nhận: không nối được (SCRUM-405)', async () => {
    const ctx = makeService();
    const code = codeOf(await launch(ctx));
    ctx.repo.platforms[0] = platform({ emailDomains: ['fit.hcmus.edu.vn'] });
    await expectCode(
      ctx.service.openLaunch(user(MINH), { launch: code, confirm: true }),
      'NOT_FOUND',
    );
    expect(ctx.repo.userLinks.size).toBe(0);
  });

  it('không tạo được tài khoản mới vì email vừa có người đăng ký: không nối vào tài khoản đó', async () => {
    const ctx = makeService({ supabase: true });
    ctx.supabase.createUser.mockImplementationOnce(async (input) => {
      ctx.repo.accounts.push({
        id: '0b000000-0000-4000-8000-0000000000ee',
        email: input.email,
        name: 'Người đăng ký trước',
        deletedAt: null,
        admin: false,
      });
      throw new Error('đã có email');
    });
    codeOf(await launch(ctx, { sub: '9', email: 'moi@hcmus.edu.vn' }));
    expect(ctx.repo.userLinks.size).toBe(0);
  });
});

describe('LMS tự khai báo (F96, RB-137, RB-138)', () => {
  /** LMS của Hà: cùng khoá, cùng Platform ID như Moodle ở trên, nhưng chưa xác minh. */
  function selfDeclared(opts: Parameters<typeof makeService>[0] = {}) {
    const ctx = makeService(opts);
    ctx.repo.platforms = [
      platform({
        name: 'Moodle của Hà',
        ownerId: HA,
        status: 'SELF_DECLARED',
        verifiedAt: null,
        emailDomains: [],
      }),
    ];
    return ctx;
  }
  async function launch(
    ctx: ReturnType<typeof makeService>,
    over: Claims = {},
  ) {
    const { state, nonce } = await login(ctx.service);
    const url = await ctx.service.handleLaunch(
      await sign(claims(nonce, over)),
      state,
    );
    expect(url).toMatch(/^http:\/\/localhost:3000\/lti\/launch#l=/);
    return new URL(url).hash.replace('#l=', '');
  }
  const deepLink = {
    sub: '3',
    [`${LTI_CLAIM}message_type`]: 'LtiDeepLinkingRequest',
    [`${LTI_CLAIM}resource_link`]: undefined,
    [`${LTI_CLAIM}roles`]: [INSTRUCTOR],
    [`${LTI_DL_CLAIM}deep_linking_settings`]: {
      deep_link_return_url: RETURN_URL,
      accept_types: ['ltiResourceLink'],
    },
  };

  it('giả danh email (AC-71): không cấp phiên, không ghép hay tạo tài khoản; mã không đổi được thành vé', async () => {
    const ctx = selfDeclared({ supabase: true });
    const code = await launch(ctx, { email: 'ha.nt@hcmus.edu.vn' });
    await launch(ctx, { sub: '9', email: 'nguoi.moi@hcmus.edu.vn' });
    expect(ctx.repo.userLinks.size).toBe(0);
    expect(ctx.repo.classMembers).toEqual([]);
    expect(ctx.repo.links).toEqual([]);
    expect(ctx.supabase.createUser).not.toHaveBeenCalled();
    expect(ctx.supabase.magicLinkTokenHash).not.toHaveBeenCalled();
    await expectCode(ctx.service.redeem(code));
  });

  it('không lưu email LMS gửi trong dữ liệu tạm', async () => {
    const ctx = selfDeclared();
    await launch(ctx);
    expect(JSON.stringify([...ctx.repo.sessions.values()])).not.toContain('@');
  });

  it('lần đầu phải xác nhận rồi mới nối và vào lớp; lần sau vào thẳng (AC-69)', async () => {
    const ctx = selfDeclared();
    const code = await launch(ctx);
    await expect(ctx.service.previewLaunch(user(MINH), code)).resolves.toEqual({
      platformName: 'Moodle của Hà',
      vendor: 'MOODLE',
      lmsUserName: 'Trần Minh',
      contextTitle: 'Cấu trúc dữ liệu và giải thuật',
      mode: 'learner',
      needsConfirm: true,
    });
    await expectCode(
      ctx.service.openLaunch(user(MINH), { launch: code }),
      'VALIDATION_FAILED',
    );
    expect(ctx.repo.userLinks.size).toBe(0);

    await expect(
      ctx.service.openLaunch(user(MINH), { launch: code, confirm: true }),
    ).resolves.toEqual({
      path: `/learn/assignments/${ASSIGNMENT}`,
      mode: 'learner',
      platformName: 'Moodle của Hà',
    });
    expect(ctx.repo.userLinks.get('p-moodle 5')).toBe(MINH);
    expect(ctx.repo.classMembers).toEqual([
      { classId: CLASS, accountId: MINH },
    ]);
    expect(ctx.repo.recipients).toHaveLength(1);
    expect(ctx.repo.members).toEqual([
      { linkId: 'l1', accountId: MINH, sub: '5' },
    ]);
    await expectCode(
      ctx.service.openLaunch(user(MINH), { launch: code, confirm: true }),
      'NOT_FOUND',
    );

    const again = await launch(ctx);
    await expect(
      ctx.service.previewLaunch(user(MINH), again),
    ).resolves.toMatchObject({ needsConfirm: false });
    await expect(
      ctx.service.openLaunch(user(MINH), { launch: again }),
    ).resolves.toMatchObject({ mode: 'learner' });
  });

  it('giả danh sub (AC-71): sub đã nối tài khoản khác bị từ chối, ghép cũ giữ nguyên', async () => {
    const ctx = selfDeclared();
    ctx.repo.userLinks.set('p-moodle 5', HA);
    const code = await launch(ctx);
    await expectCode(
      ctx.service.previewLaunch(user(MINH), code),
      'LTI_ACCOUNT_MISMATCH',
    );
    await expectCode(
      ctx.service.openLaunch(user(MINH), { launch: code, confirm: true }),
      'LTI_ACCOUNT_MISMATCH',
    );
    expect(ctx.repo.userLinks.get('p-moodle 5')).toBe(HA);
    expect(ctx.repo.classMembers).toEqual([]);
  });

  it('máy dùng chung: tài khoản đang đăng nhập đã nối với người dùng LMS khác thì không nối thêm', async () => {
    const ctx = selfDeclared();
    ctx.repo.userLinks.set('p-moodle 7', MINH);
    await expectCode(
      ctx.service.openLaunch(user(MINH), {
        launch: await launch(ctx),
        confirm: true,
      }),
      'LTI_ACCOUNT_MISMATCH',
    );
  });

  it('hai tài khoản cùng xác nhận một sub: chỉ một bên nối được', async () => {
    const ctx = selfDeclared();
    const code = await launch(ctx);
    jest.spyOn(ctx.repo, 'linkUserOnce').mockResolvedValueOnce(false);
    await expectCode(
      ctx.service.openLaunch(user(MINH), { launch: code, confirm: true }),
      'LTI_ACCOUNT_MISMATCH',
    );
    expect(ctx.repo.classMembers).toEqual([]);
  });

  it('chỉ mở được bài của người khai báo, không tin tham số classail_assignment; không để lại ghép', async () => {
    const ctx = selfDeclared();
    ctx.repo.assignment = { ...ctx.repo.assignment!, ownerId: MINH };
    await expectCode(
      ctx.service.openLaunch(user(MINH), {
        launch: await launch(ctx),
        confirm: true,
      }),
      'ASSIGNMENT_NOT_FOUND',
    );
    expect(ctx.repo.userLinks.size).toBe(0);
    expect(ctx.repo.links).toEqual([]);
  });

  it('mã quá 30 phút, tài khoản quản trị tổ chức, LMS bị đội vận hành tắt: từ chối', async () => {
    const ctx = selfDeclared();
    const code = await launch(ctx);
    await expectCode(
      ctx.service.previewLaunch(
        { id: MINH, kind: 'ORG_ADMIN' } as AuthUser,
        code,
      ),
      'REGULAR_ACCOUNT_ONLY',
    );
    ctx.repo.platforms[0].lockedAt = NOW;
    await expectCode(
      ctx.service.previewLaunch(user(MINH), code),
      'LTI_DISABLED',
    );
    ctx.repo.platforms[0].lockedAt = null;
    ctx.setNow(new Date(NOW.getTime() + 31 * 60_000));
    await expectCode(ctx.service.previewLaunch(user(MINH), code), 'NOT_FOUND');
  });

  it('chọn nội dung: chỉ người khai báo có gói; hết gói giữa chừng thì không gửi được', async () => {
    const ctx = selfDeclared();
    await expectCode(
      ctx.service.openLaunch(user(MINH), {
        launch: await launch(ctx, deepLink),
        confirm: true,
      }),
      'NOT_OWNER',
    );
    expect(ctx.repo.userLinks.size).toBe(0);

    const { path } = await ctx.service.openLaunch(user(HA), {
      launch: await launch(ctx, deepLink),
      confirm: true,
    });
    const id = new URL(path, 'http://x').searchParams.get('c')!;
    expect(ctx.plans.requireAccountFeature).toHaveBeenCalledWith(
      HA,
      'LMS',
      true,
    );
    ctx.plans.requireAccountFeature.mockRejectedValueOnce(
      new AppError('PLAN_FEATURE_REQUIRED', 'x'),
    );
    await expectCode(
      ctx.service.respondDeepLink(id, user(HA), ASSIGNMENT),
      'PLAN_FEATURE_REQUIRED',
    );
    await expect(
      ctx.service.respondDeepLink(id, user(HA), ASSIGNMENT),
    ).resolves.toMatchObject({ returnUrl: RETURN_URL });
  });

  it('phản hồi chọn nội dung ký bằng khoá riêng của người khai báo, không bằng khoá chung', async () => {
    const ctx = selfDeclared();
    const { path } = await ctx.service.openLaunch(user(HA), {
      launch: await launch(ctx, deepLink),
      confirm: true,
    });
    const { jwt } = await ctx.service.respondDeepLink(
      new URL(path, 'http://x').searchParams.get('c')!,
      user(HA),
      ASSIGNMENT,
    );
    await expect(
      jwtVerify(jwt, createLocalJWKSet(ctx.service.jwks() as never), {
        currentDate: NOW,
      }),
    ).rejects.toThrow();
    const { id } = (await ctx.repo.findToolKey(HA))!;
    await expect(
      jwtVerify(
        jwt,
        createLocalJWKSet((await ctx.service.ownerJwks(id)) as never),
        { currentDate: NOW },
      ),
    ).resolves.toBeDefined();
  });

  it('LMS không gửi client_id: LMS đã xác minh cùng Platform ID được chọn trước', async () => {
    const ctx = selfDeclared();
    ctx.repo.platforms.push(
      platform({ id: 'p-school', clientId: 'truong', name: 'Moodle trường' }),
    );
    const { url } = await login(ctx.service, { client_id: undefined });
    expect(url.searchParams.get('client_id')).toBe('truong');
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

  /** client_assertion của lần xin token đầu tiên. */
  const assertionOf = (fetchFn: jest.Mock) =>
    new URLSearchParams(String(fetchFn.mock.calls[0][1].body)).get(
      'client_assertion',
    ) as string;

  it('LMS tự khai báo mượn Client ID của trường khác: chữ ký không dùng được ở LMS của trường đó', async () => {
    // Moodle cấp token theo `sub` và chữ ký, không kiểm `aud`: khoá phải khác nhau thì người nhận được yêu cầu ký cho LMS
    // của mình mới không chuyển tiếp nó sang Moodle của trường để ghi điểm.
    const fetchFn = okFetch();
    const ctx = makeService({ fetchFn });
    withLink(ctx);
    Object.assign(ctx.repo.platforms[0], {
      ownerId: HA,
      status: 'SELF_DECLARED',
      emailDomains: [],
    });
    await ctx.service.pushScores(ASSIGNMENT);
    const assertion = assertionOf(fetchFn);
    expect(decodeJwt(assertion).sub).toBe('moodle-client');
    const shared = createLocalJWKSet(ctx.service.jwks() as never);
    await expect(
      jwtVerify(assertion, shared, { currentDate: NOW }),
    ).rejects.toThrow();

    const { id } = (await ctx.repo.findToolKey(HA))!;
    const own = createLocalJWKSet((await ctx.service.ownerJwks(id)) as never);
    await expect(
      jwtVerify(assertion, own, { currentDate: NOW }),
    ).resolves.toBeDefined();
  });

  it('LMS đội vận hành khai báo vẫn ký bằng khoá chung', async () => {
    const fetchFn = okFetch();
    const ctx = makeService({ fetchFn });
    withLink(ctx);
    await ctx.service.pushScores(ASSIGNMENT);
    await expect(
      jwtVerify(
        assertionOf(fetchFn),
        createLocalJWKSet(ctx.service.jwks() as never),
        { currentDate: NOW },
      ),
    ).resolves.toBeDefined();
    expect(ctx.repo.toolKeys.size).toBe(0);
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

  it('LMS tự khai báo: mọi lần gọi chỉ tới địa chỉ công khai; LMS đội vận hành khai báo gọi như cũ', async () => {
    const fetchFn = okFetch();
    const ctx = makeService({ fetchFn });
    withLink(ctx);
    await ctx.service.pushScores(ASSIGNMENT);
    ctx.repo.platforms[0].ownerId = HA;
    ctx.repo.platforms[0].tokenUrl = `${MOODLE}/mod/lti/token.php?2`;
    fetchFn.mockImplementation(
      async () => new Response(JSON.stringify({ access_token: 'tok' })),
    );
    await ctx.service.pushScores(ASSIGNMENT);
    expect(
      (fetchFn.mock.calls as unknown as unknown[][]).map((c) => c[2]),
    ).toEqual([false, false, true, true]);
  });

  it('một LMS không cấp token: các LMS khác của bài vẫn nhận điểm', async () => {
    const fetchFn = jest.fn(async (url: string) =>
      url.startsWith(MOODLE)
        ? new Response('', { status: 500 })
        : new Response(JSON.stringify({ access_token: 'tok' })),
    );
    const ctx = makeService({ fetchFn });
    withLink(ctx);
    ctx.repo.links.push({
      id: 'l2',
      platformId: 'p-canvas',
      resourceLinkId: '9',
      assignmentId: ASSIGNMENT,
      lineitemUrl: 'https://canvas.instructure.com/api/lti/line_items/1',
    });
    ctx.repo.members.push({ linkId: 'l2', accountId: MINH, sub: 'c5' });
    await expect(ctx.service.pushScores(ASSIGNMENT)).resolves.toHaveLength(1);
    expect(ctx.repo.members[1].status).toBe(200);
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
