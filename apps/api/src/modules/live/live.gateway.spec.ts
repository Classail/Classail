import {
  type ExecutionContext,
  type INestApplication,
  NotImplementedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { EventEmitter2, EventEmitterModule } from '@nestjs/event-emitter';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { Test } from '@nestjs/testing';
import {
  LIVE_SIGNAL_REASONS,
  LIVE_SOCKET,
  LEGAL_TERMS_VERSION,
  type LiveSignal,
  type LiveSignalReason,
} from '@classail/contracts';
import type { AddressInfo } from 'node:net';
import { io, type Socket as ClientSocket } from 'socket.io-client';
import type { AuthUser } from '../../common/auth/auth-user';
import { hashToken } from '../../common/auth/participant-token.decorator';
import { SupabaseJwtGuard } from '../../common/auth/supabase-jwt.guard';
import { AppError } from '../../common/errors/app-error';
import { EVENTS, type LiveChangedEvent } from '../../common/events';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { AccountsController } from '../accounts/accounts.controller';
import { LiveController } from './live.controller';
import { LiveGateway, liveRooms, signalRooms } from './live.gateway';
import { LivePolicy } from './live.policy';
import { LIVE_REPOSITORY, type LiveRepository } from './live.repository';

// Gateway chạy trên Socket.IO thật (cổng ngẫu nhiên), máy khách là socket.io-client như frontend.
// Repository và guard JWT là đối tượng giả: không cần database hay Supabase (ADR-0003 mục 7, phần Unit).

// Guard import jose (gói ESM, Jest không đọc được). Test dùng guard giả nên không cần jose thật.
jest.mock('jose', () => ({}));

const NOW = new Date('2026-11-07T08:00:00.000Z');
const SESSION = '44444444-4444-4444-8444-444444444444';
const OTHER_SESSION = '55555555-5555-4555-8555-555555555555';

describe('SupabaseJwtGuard: chặn API khi chưa đồng ý điều khoản (RB-62)', () => {
  // Reflector thật đọc metadata do @AllowWithoutTerms() và @Public() gắn lên controller thật, nên test chứng minh
  // đúng các route được miễn, không phải chỉ cách guard đọc một cờ giả.
  function setupGuard(
    termsVersion: string | null,
    route: { handler: object; controller: object },
  ) {
    const request: { headers: Record<string, string | undefined> } = {
      headers: { 'x-dev-account-id': HA.id },
    };
    const prisma = {
      db: {
        account: {
          findUnique: jest.fn().mockResolvedValue({
            id: HA.id,
            email: HA.email,
            name: HA.name,
            termsVersion,
            deletedAt: null,
            activeOrgId: null,
            isPlatformAdmin: false,
            suspendedAt: null,
            memberships: [],
          }),
        },
        organization: { findMany: jest.fn().mockResolvedValue([]) },
      },
    };
    const config = {
      get: jest.fn((key: string) =>
        key === 'AUTH_DEV_BYPASS' ? 'true' : undefined,
      ),
    };
    const guard = new SupabaseJwtGuard(
      new Reflector(),
      config as unknown as ConfigService<never, true>,
      prisma as never,
      {} as never,
    );
    const context = {
      getHandler: () => route.handler,
      getClass: () => route.controller,
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
    return { guard, context, request, prisma };
  }

  const me = (handler: object) => ({
    handler,
    controller: AccountsController,
  });
  const allowedWithoutTerms: [string, object][] = [
    ['GET /me', AccountsController.prototype.getMe],
    ['POST /me/terms-acceptance', AccountsController.prototype.acceptTerms],
    ['GET /me/deletion-check', AccountsController.prototype.checkDeletion],
    ['DELETE /me', AccountsController.prototype.deleteMe],
    ['GET /me/export', AccountsController.prototype.exportMyData],
  ];
  const blockedWithoutTerms: [string, object][] = [
    ['PATCH /me', AccountsController.prototype.updateMe],
    ['GET /me/invitations', AccountsController.prototype.listInvitations],
  ];

  it.each(blockedWithoutTerms)(
    'từ chối %s khi termsVersion chưa đồng ý',
    async (_route, handler) => {
      const { guard, context } = setupGuard(null, me(handler));
      await expect(guard.canActivate(context)).rejects.toMatchObject({
        status: 403,
        code: 'TERMS_NOT_ACCEPTED',
      });
    },
  );

  it.each(allowedWithoutTerms)(
    'cho phép %s khi tài khoản chưa đồng ý (@AllowWithoutTerms)',
    async (_route, handler) => {
      const { guard, context, request } = setupGuard(null, me(handler));
      await expect(guard.canActivate(context)).resolves.toBe(true);
      expect(request).toHaveProperty('user.mustAcceptTerms', true);
    },
  );

  it('phiên bản điều khoản cũ cũng bị chặn, không chỉ chưa từng đồng ý', async () => {
    const { guard, context } = setupGuard(
      '2000-01-01',
      me(AccountsController.prototype.updateMe),
    );
    await expect(guard.canActivate(context)).rejects.toMatchObject({
      code: 'TERMS_NOT_ACCEPTED',
    });
  });

  it('tài khoản đã đồng ý vẫn gọi được API bình thường', async () => {
    const { guard, context, request } = setupGuard(
      LEGAL_TERMS_VERSION,
      me(AccountsController.prototype.updateMe),
    );
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request).toHaveProperty('user.mustAcceptTerms', false);
  });

  it('route @Public vẫn mở cho khách live không gửi token', async () => {
    const { guard, context, request, prisma } = setupGuard(null, {
      handler: LiveController.prototype.getAvatarCatalog,
      controller: LiveController,
    });
    request.headers = {};
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(prisma.db.account.findUnique).not.toHaveBeenCalled();
  });

  it('route @Public vẫn chặn tài khoản đăng nhập mà chưa đồng ý (vào live bằng tài khoản)', async () => {
    const { guard, context } = setupGuard(null, {
      handler: LiveController.prototype.getAvatarCatalog,
      controller: LiveController,
    });
    await expect(guard.canActivate(context)).rejects.toMatchObject({
      code: 'TERMS_NOT_ACCEPTED',
    });
  });

  it('chặn bắt tay Socket.IO của tài khoản chưa đồng ý', async () => {
    const { guard } = setupGuard(null, me(AccountsController.prototype.getMe));
    await expect(
      guard.authenticate({ 'x-dev-account-id': HA.id }),
    ).rejects.toMatchObject({ code: 'TERMS_NOT_ACCEPTED' });
  });
});

const HA: AuthUser = {
  kind: 'REGULAR',
  id: '11111111-1111-4111-8111-111111111111',
  email: 'ha.nt@hcmus.edu.vn',
  name: 'Nguyễn Thu Hà',
  activeOrgId: null,
  memberships: [],
};
const OTHER: AuthUser = {
  ...HA,
  kind: 'REGULAR',
  id: '22222222-2222-4222-8222-222222222222',
  email: 'minh.lq@hcmus.edu.vn',
  name: 'Lê Quang Minh',
};

type FakeParticipant = { id: string; sessionId: string; kickedAt: Date | null };
const P = {
  an: {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    sessionId: SESSION,
    kickedAt: null,
  },
  binh: {
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    sessionId: SESSION,
    kickedAt: null,
  },
  kicked: {
    id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    sessionId: SESSION,
    kickedAt: NOW,
  },
  stranger: {
    id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    sessionId: OTHER_SESSION,
    kickedAt: null,
  },
} satisfies Record<string, FakeParticipant>;
const BY_HASH = new Map<string, FakeParticipant>(
  Object.entries(P).map(([name, p]) => [hashToken(`token-${name}`), p]),
);

const repo = {
  findParticipantByTokenHash: jest.fn(
    async (hash: string) => BY_HASH.get(hash) ?? null,
  ),
  findSessionById: jest.fn(async (id: string) =>
    id === SESSION || id === OTHER_SESSION ? { id, ownerId: HA.id } : null,
  ),
};

const JWT: Record<string, AuthUser> = { 'jwt-ha': HA, 'jwt-other': OTHER };
const guard = {
  authenticate: jest.fn(async (headers: Record<string, string | undefined>) => {
    if (headers['x-dev-account-id'] === HA.id) return HA;
    const header = headers['authorization'];
    if (!header) return null;
    const user = JWT[header.replace('Bearer ', '')];
    if (!user)
      throw new AppError(
        'UNAUTHENTICATED',
        'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Đăng nhập lại.',
      );
    return user;
  }),
};

const policy = new LivePolicy();

describe('signalRooms: người nhận theo bảng ADR-0003 mục 4', () => {
  const host = liveRooms.host(SESSION);
  const all = liveRooms.all(SESSION);

  it.each<LiveSignalReason>([
    'participant.joined',
    'participant.updated',
    'answer.received',
    'session.updated',
  ])('%s: chỉ chủ phiên', (reason) => {
    expect(signalRooms({ sessionId: SESSION, reason })).toEqual([host]);
  });

  it.each<LiveSignalReason>([
    'session.theme_changed',
    'session.started',
    'question.opened',
    'session.ended',
  ])('%s: cả phòng', (reason) => {
    expect(signalRooms({ sessionId: SESSION, reason })).toEqual([all]);
  });

  it('participant.left: chủ phiên và riêng người bị loại (RB-41)', () => {
    expect(
      signalRooms({
        sessionId: SESSION,
        reason: 'participant.left',
        participantId: P.an.id,
      }),
    ).toEqual([host, liveRooms.participant(SESSION, P.an.id)]);
  });

  it('mọi lý do trong hợp đồng đều có người nhận', () => {
    for (const reason of LIVE_SIGNAL_REASONS)
      expect(
        signalRooms({ sessionId: SESSION, reason }).length,
      ).toBeGreaterThan(0);
  });
});

describe('LiveGateway (Socket.IO thật)', () => {
  let app: INestApplication;
  let url: string;
  let events: EventEmitter2;
  const open: ClientSocket[] = [];
  const inbox = new Map<ClientSocket, LiveSignal[]>();
  const sessionOf = new Map<ClientSocket, string>();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [EventEmitterModule.forRoot()],
      providers: [
        LiveGateway,
        { provide: LIVE_REPOSITORY, useValue: repo as Partial<LiveRepository> },
        { provide: LivePolicy, useValue: policy },
        { provide: SupabaseJwtGuard, useValue: guard },
        { provide: ClockService, useValue: { now: () => NOW } },
      ],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    app.useWebSocketAdapter(new IoAdapter(app));
    await app.listen(0, '127.0.0.1');
    const { port } = app.getHttpServer().address() as AddressInfo;
    url = `http://127.0.0.1:${port}${LIVE_SOCKET.namespace}`;
    events = app.get(EventEmitter2);
  });

  afterEach(() => {
    for (const c of open.splice(0)) c.disconnect();
    inbox.clear();
    sessionOf.clear();
    jest.clearAllMocks();
  });

  afterAll(() => app.close());

  function connect(
    auth: Record<string, string>,
    headers?: Record<string, string>,
  ): ClientSocket {
    const c = io(url, {
      path: LIVE_SOCKET.path,
      auth,
      extraHeaders: headers,
      transports: ['websocket'],
      reconnection: false,
      forceNew: true,
    });
    open.push(c);
    inbox.set(c, []);
    sessionOf.set(c, auth['sessionId'] ?? '');
    c.on(LIVE_SOCKET.event, (s: LiveSignal) => inbox.get(c)?.push(s));
    return c;
  }

  function connected(c: ClientSocket): Promise<ClientSocket> {
    return new Promise((resolve, reject) => {
      c.once('connect', () => resolve(c));
      c.once('connect_error', reject);
    });
  }

  function rejected(
    c: ClientSocket,
  ): Promise<{ message: string; code: string | undefined }> {
    return new Promise((resolve, reject) => {
      c.once('connect', () => reject(new Error('Kết nối không bị từ chối')));
      c.once('connect_error', (e: Error & { data?: { code?: string } }) =>
        resolve({ message: e.message, code: e.data?.code }),
      );
    });
  }

  const host = () =>
    connected(connect({ sessionId: SESSION, token: 'jwt-ha' }));
  const player = (name: keyof typeof P, sessionId = SESSION) =>
    connected(connect({ sessionId, participantToken: `token-${name}` }));

  function emit(event: LiveChangedEvent): void {
    events.emit(EVENTS.liveChanged, event);
  }

  /**
   * Đồng bộ trước khi đọc hộp thư: phát session.ended cho phiên của từng máy khách rồi chờ nó tới.
   * Socket.IO giữ đúng thứ tự trên một kết nối, nên tín hiệu nào chưa tới trước mốc này là không được gửi.
   * Trả lý do đã nhận trước mốc, theo thứ tự.
   */
  async function settle(...cs: ClientSocket[]): Promise<LiveSignalReason[][]> {
    const waits = cs.map(
      (c) =>
        new Promise<void>((resolve) => {
          const on = (s: LiveSignal) => {
            if (s.reason !== 'session.ended') return;
            c.off(LIVE_SOCKET.event, on);
            resolve();
          };
          c.on(LIVE_SOCKET.event, on);
        }),
    );
    for (const sessionId of new Set(cs.map((c) => sessionOf.get(c) ?? '')))
      emit({ sessionId, reason: 'session.ended' });
    await Promise.all(waits);
    return cs.map((c) =>
      (inbox.get(c) ?? []).slice(0, -1).map((s) => s.reason),
    );
  }

  describe('bắt tay', () => {
    it('người tham gia vào bằng participantToken của đúng phiên', async () => {
      await expect(player('an')).resolves.toBeTruthy();
      expect(repo.findParticipantByTokenHash).toHaveBeenCalledWith(
        hashToken('token-an'),
      );
    });

    it('chủ phiên vào bằng JWT Supabase, xác thực như REST', async () => {
      await expect(host()).resolves.toBeTruthy();
      expect(guard.authenticate).toHaveBeenCalledWith(
        expect.objectContaining({ authorization: 'Bearer jwt-ha' }),
      );
    });

    it('khi phát triển, header X-Dev-Account-Id thay được token (AUTH_DEV_BYPASS)', async () => {
      const c = connect({ sessionId: SESSION }, { 'X-Dev-Account-Id': HA.id });
      await expect(connected(c)).resolves.toBeTruthy();
    });

    it.each<[string, Record<string, string>, string]>([
      [
        'participantToken sai',
        { sessionId: SESSION, participantToken: 'token-gia' },
        'PARTICIPANT_NOT_FOUND',
      ],
      [
        'participantToken của phiên khác (không tiết lộ phiên đó, AC-08)',
        { sessionId: SESSION, participantToken: 'token-stranger' },
        'PARTICIPANT_NOT_FOUND',
      ],
      [
        'người đã bị loại (RB-41)',
        { sessionId: SESSION, participantToken: 'token-kicked' },
        'PARTICIPANT_KICKED',
      ],
      ['không gửi token nào', { sessionId: SESSION }, 'UNAUTHENTICATED'],
      [
        'JWT sai hoặc hết hạn',
        { sessionId: SESSION, token: 'jwt-het-han' },
        'UNAUTHENTICATED',
      ],
      [
        'tài khoản không phải chủ phiên (RB-19)',
        { sessionId: SESSION, token: 'jwt-other' },
        'NOT_OWNER',
      ],
      [
        'phiên không tồn tại',
        {
          sessionId: '66666666-6666-4666-8666-666666666666',
          token: 'jwt-ha',
        },
        'LIVE_NOT_FOUND',
      ],
      [
        'sessionId không phải UUID',
        { sessionId: '482913', token: 'jwt-ha' },
        'LIVE_NOT_FOUND',
      ],
    ])('từ chối khi %s', async (_, auth, code) => {
      await expect(rejected(connect(auth))).resolves.toMatchObject({ code });
    });

    it('lý do từ chối viết tiếng Việt để giao diện hiện được', async () => {
      const { message } = await rejected(
        connect({ sessionId: SESSION, participantToken: 'token-kicked' }),
      );
      expect(message).toBe('Bạn đã bị loại khỏi phòng.');
    });

    it('lỗi chưa triển khai thì báo NOT_IMPLEMENTED thay vì lỗi chung', async () => {
      repo.findParticipantByTokenHash.mockRejectedValueOnce(
        new NotImplementedException('Chức năng chưa được triển khai.'),
      );
      await expect(
        rejected(connect({ sessionId: SESSION, participantToken: 'token-an' })),
      ).resolves.toMatchObject({ code: 'NOT_IMPLEMENTED' });
    });
  });

  describe('tín hiệu', () => {
    it('payload chỉ có sessionId, reason và serverTime theo giờ máy chủ (RISK-04, NFR-09)', async () => {
      const h = await host();
      const received = new Promise<LiveSignal>((resolve) =>
        h.once(LIVE_SOCKET.event, resolve),
      );
      emit({ sessionId: SESSION, reason: 'participant.joined' });

      expect(await received).toEqual({
        sessionId: SESSION,
        reason: 'participant.joined',
        serverTime: NOW.toISOString(),
      });
    });

    it('participant.joined, participant.updated, answer.received, session.updated chỉ tới chủ phiên (mọi tab)', async () => {
      const [tab1, tab2, an, binh] = await Promise.all([
        host(),
        host(),
        player('an'),
        player('binh'),
      ]);
      const hostOnly: LiveSignalReason[] = [
        'participant.joined',
        'participant.updated',
        'answer.received',
        'session.updated',
      ];
      for (const reason of hostOnly) emit({ sessionId: SESSION, reason });

      expect(await settle(tab1, tab2, an, binh)).toEqual([
        hostOnly,
        hostOnly,
        [],
        [],
      ]);
    });

    it('session.started, question.opened tới cả phòng; người ở phiên khác không nhận (RB-19)', async () => {
      const [h, an, stranger] = await Promise.all([
        host(),
        player('an'),
        player('stranger', OTHER_SESSION),
      ]);
      emit({ sessionId: SESSION, reason: 'session.started' });
      emit({ sessionId: SESSION, reason: 'question.opened' });

      const both = ['session.started', 'question.opened'];
      expect(await settle(h, an, stranger)).toEqual([both, both, []]);
    });

    it('participant.left: chủ phiên và người bị loại nhận tín hiệu, rồi người bị loại bị ngắt kết nối', async () => {
      const [h, an, binh] = await Promise.all([
        host(),
        player('an'),
        player('binh'),
      ]);
      const anDisconnected = new Promise<string>((resolve) =>
        an.once('disconnect', resolve),
      );

      emit({
        sessionId: SESSION,
        reason: 'participant.left',
        participantId: P.an.id,
      });

      expect(await anDisconnected).toBe('io server disconnect');
      expect(inbox.get(an)?.map((s) => s.reason)).toEqual(['participant.left']);
      expect(await settle(h, binh)).toEqual([['participant.left'], []]);
    });

    it('không phát gì khi có người kết nối hay ngắt kết nối (NFR-04)', async () => {
      const h = await host();
      const an = await player('an');
      an.disconnect();
      await player('binh');

      expect(await settle(h)).toEqual([[]]);
    });
  });
});
