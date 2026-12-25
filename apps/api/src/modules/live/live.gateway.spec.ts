import {
  Logger,
  NotImplementedException,
  type ExecutionContext,
  type INestApplication,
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
  type LiveSignalAnswered,
  type LiveSignalReason,
  type LiveSignalState,
} from '@classail/contracts';
import type { AddressInfo } from 'node:net';
import { io, type Socket as ClientSocket } from 'socket.io-client';
import type { AuthUser } from '../../common/auth/auth-user';
import { hashToken } from '../../common/auth/participant-token.decorator';
import { SupabaseJwtGuard } from '../../common/auth/supabase-jwt.guard';
import { AppError } from '../../common/errors/app-error';
import {
  EVENTS,
  type LiveChangedEvent,
  type LiveParticipantTokenEvent,
} from '../../common/events';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { AccountsController } from '../accounts/accounts.controller';
import { LiveController } from './live.controller';
import {
  LiveGateway,
  liveRooms,
  signalExtras,
  signalRooms,
} from './live.gateway';
import { LivePolicy } from './live.policy';
import { LIVE_REPOSITORY, type LiveRepository } from './live.repository';

// Gateway chạy trên Socket.IO thật (cổng ngẫu nhiên), máy khách là socket.io-client như frontend.
// Repository và guard JWT là đối tượng giả: không cần database hay Supabase (ADR-0003 mục 7, phần Unit).

// Guard import jose (gói ESM, Jest không đọc được). Test dùng guard giả nên không cần jose thật.
jest.mock('jose', () => ({}));

const NOW = new Date('2026-11-07T08:00:00.000Z');
const SESSION = '44444444-4444-4444-8444-444444444444';
const OTHER_SESSION = '55555555-5555-4555-8555-555555555555';

// Dữ liệu kèm tín hiệu (ADR-0016). `state`: trạng thái chung của cả phòng, câu hỏi dạng người chơi không có đáp án
// (RB-16). `answered`: số người đã trả lời, chỉ chủ phiên được nhận.
const OPENED: LiveSignalState = {
  status: 'RUNNING',
  question: {
    index: 0,
    text: 'Chiều cao của cây AVL có n nút là?',
    options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
  },
  questionEndsAt: new Date(NOW.getTime() + 30000).toISOString(),
};
const ENDED: LiveSignalState = {
  status: 'ENDED',
  question: null,
  questionEndsAt: null,
};
const ANSWERED: LiveSignalAnswered = { questionIndex: 0, count: 2 };
/** Lý do có tín hiệu cả phòng kèm `state`; mọi lý do còn lại không bao giờ kèm `state`. */
const WITH_STATE: LiveSignalReason[] = [
  'session.started',
  'question.opened',
  'session.ended',
];
const WITHOUT_STATE: LiveSignalReason[] = [
  'participant.joined',
  'participant.updated',
  'participant.left',
  'answer.received',
  'session.updated',
  'session.theme_changed',
];
const SIGNAL_KEYS = ['reason', 'serverTime', 'sessionId'];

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
  // Lượt kiểm lại sau khi vào phòng (recheckParticipant): dòng của người tham gia kèm bản băm vé đang có hiệu lực.
  findParticipant: jest.fn(async (sessionId: string, id: string) => {
    for (const [tokenHash, p] of BY_HASH)
      if (p.id === id && p.sessionId === sessionId) return { ...p, tokenHash };
    return null;
  }),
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

describe('signalExtras: dữ liệu kèm theo từng lý do (ADR-0016, RISK-04)', () => {
  /** Sự kiện mà service lỡ gắn cả hai phần dữ liệu: Gateway phải tự lọc theo lý do. */
  const withBoth = (reason: LiveSignalReason): LiveChangedEvent => ({
    sessionId: SESSION,
    reason,
    participantId: P.an.id,
    state: OPENED,
    answered: ANSWERED,
  });

  it('hai danh sách lý do trong test phủ hết hợp đồng, không trùng nhau', () => {
    expect([...WITH_STATE, ...WITHOUT_STATE].sort()).toEqual(
      [...LIVE_SIGNAL_REASONS].sort(),
    );
  });

  it.each(WITH_STATE)('%s: chuyển tiếp state, bỏ answered', (reason) => {
    expect(signalExtras(withBoth(reason))).toStrictEqual({ state: OPENED });
  });

  it('answer.received: chuyển tiếp answered, bỏ state', () => {
    expect(signalExtras(withBoth('answer.received'))).toStrictEqual({
      answered: ANSWERED,
    });
  });

  it.each(WITHOUT_STATE)(
    '%s: bỏ state dù sự kiện có gắn (đáp án, câu hỏi không tới nhầm phòng)',
    (reason) => {
      expect(signalExtras(withBoth(reason))).not.toHaveProperty('state');
    },
  );

  it.each(LIVE_SIGNAL_REASONS.filter((r) => r !== 'answer.received'))(
    '%s: bỏ answered dù sự kiện có gắn',
    (reason) => {
      expect(signalExtras(withBoth(reason))).not.toHaveProperty('answered');
    },
  );

  it.each(WITHOUT_STATE.filter((r) => r !== 'answer.received'))(
    '%s: không kèm gì',
    (reason) => {
      expect(signalExtras(withBoth(reason))).toStrictEqual({});
    },
  );

  it.each([...LIVE_SIGNAL_REASONS])(
    '%s: sự kiện không có dữ liệu kèm thì trả {} (không sinh khoá undefined)',
    (reason) => {
      expect(signalExtras({ sessionId: SESSION, reason })).toStrictEqual({});
      expect(
        signalExtras({
          sessionId: SESSION,
          reason,
          state: undefined,
          answered: undefined,
        }),
      ).toStrictEqual({});
    },
  );

  it('bất biến người nhận: answered chỉ tới phòng chủ phiên, state chỉ tới phòng chung của phiên', () => {
    for (const reason of LIVE_SIGNAL_REASONS) {
      const event = withBoth(reason);
      const extras = signalExtras(event);
      if ('answered' in extras)
        expect(signalRooms(event)).toEqual([liveRooms.host(SESSION)]);
      if ('state' in extras)
        expect(signalRooms(event)).toEqual([liveRooms.all(SESSION)]);
    }
  });
});

describe('LiveGateway.handleLiveChanged (server giả): phòng nhận, payload và thứ tự ngắt kết nối', () => {
  // Server giả ghi lại thứ tự gọi: Socket.IO thật với adapter trong bộ nhớ không phân biệt được ngắt tại instance này
  // (server.local) với ngắt toàn cụm qua Redis adapter (server.in).
  function fakeGateway() {
    const calls: string[] = [];
    const emitted: { rooms: string[]; event: string; signal: LiveSignal }[] =
      [];
    const server = {
      to: jest.fn((rooms: string[]) => ({
        emit: (event: string, signal: LiveSignal) => {
          calls.push('emit');
          emitted.push({ rooms, event, signal });
        },
      })),
      local: {
        in: jest.fn((room: string) => ({
          disconnectSockets: () => {
            calls.push(`local:${room}`);
          },
        })),
      },
      in: jest.fn((room: string) => ({
        disconnectSockets: () => {
          calls.push(`cluster:${room}`);
        },
      })),
    };
    const gateway = new LiveGateway(
      repo as unknown as LiveRepository,
      policy,
      guard as unknown as SupabaseJwtGuard,
      { now: () => NOW } as ClockService,
    );
    (gateway as unknown as { server: typeof server }).server = server;
    return { gateway, server, calls, emitted };
  }
  const room = liveRooms.participant(SESSION, P.an.id);

  it('participant.left kèm participantId: phát tín hiệu trước, rồi ngắt ngay tại instance này, rồi ngắt toàn cụm (RB-41)', () => {
    const { gateway, server, calls, emitted } = fakeGateway();
    gateway.handleLiveChanged({
      sessionId: SESSION,
      reason: 'participant.left',
      participantId: P.an.id,
    });
    // Tín hiệu đi trước cả hai lệnh ngắt nên người bị loại vẫn nhận được lý do; ngắt cục bộ không chờ một vòng Redis.
    expect(calls).toEqual(['emit', `local:${room}`, `cluster:${room}`]);
    expect(server.local.in).toHaveBeenCalledTimes(1);
    expect(server.local.in).toHaveBeenCalledWith(room);
    expect(server.in).toHaveBeenCalledTimes(1);
    expect(server.in).toHaveBeenCalledWith(room);
    expect(emitted).toStrictEqual([
      {
        rooms: [liveRooms.host(SESSION), room],
        event: LIVE_SOCKET.event,
        signal: {
          sessionId: SESSION,
          reason: 'participant.left',
          serverTime: NOW.toISOString(),
        },
      },
    ]);
  });

  it('participant.left không kèm participantId: chỉ báo chủ phiên, không ngắt kết nối nào', () => {
    const { gateway, server, calls, emitted } = fakeGateway();
    gateway.handleLiveChanged({
      sessionId: SESSION,
      reason: 'participant.left',
    });
    expect(calls).toEqual(['emit']);
    expect(emitted[0].rooms).toEqual([liveRooms.host(SESSION)]);
    expect(server.local.in).not.toHaveBeenCalled();
    expect(server.in).not.toHaveBeenCalled();
  });

  it.each(LIVE_SIGNAL_REASONS.filter((r) => r !== 'participant.left'))(
    '%s: không ngắt kết nối của ai, kể cả khi sự kiện có participantId',
    (reason) => {
      const { gateway, server, calls } = fakeGateway();
      gateway.handleLiveChanged({
        sessionId: SESSION,
        reason,
        participantId: P.an.id,
      });
      expect(calls).toEqual(['emit']);
      expect(server.local.in).not.toHaveBeenCalled();
      expect(server.in).not.toHaveBeenCalled();
    },
  );

  it.each(WITH_STATE)(
    '%s: gửi phòng chung của phiên, payload thêm đúng một khoá state (ADR-0016)',
    (reason) => {
      const { gateway, emitted } = fakeGateway();
      const state = reason === 'session.ended' ? ENDED : OPENED;
      gateway.handleLiveChanged({ sessionId: SESSION, reason, state });
      expect(emitted).toStrictEqual([
        {
          rooms: [liveRooms.all(SESSION)],
          event: LIVE_SOCKET.event,
          signal: {
            sessionId: SESSION,
            reason,
            serverTime: NOW.toISOString(),
            state,
          },
        },
      ]);
    },
  );

  it('answer.received: chỉ gửi phòng chủ phiên, payload thêm đúng một khoá answered (ADR-0016)', () => {
    const { gateway, emitted } = fakeGateway();
    gateway.handleLiveChanged({
      sessionId: SESSION,
      reason: 'answer.received',
      answered: ANSWERED,
    });
    expect(emitted).toStrictEqual([
      {
        rooms: [liveRooms.host(SESSION)],
        event: LIVE_SOCKET.event,
        signal: {
          sessionId: SESSION,
          reason: 'answer.received',
          serverTime: NOW.toISOString(),
          answered: ANSWERED,
        },
      },
    ]);
  });

  it.each([...LIVE_SIGNAL_REASONS])(
    '%s không có dữ liệu kèm: payload chỉ có sessionId, reason, serverTime (RISK-04)',
    (reason) => {
      const { gateway, emitted } = fakeGateway();
      gateway.handleLiveChanged({ sessionId: SESSION, reason });
      expect(Object.keys(emitted[0].signal).sort()).toEqual(SIGNAL_KEYS);
    },
  );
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

  /** Như settle nhưng trả nguyên payload đã nhận trước mốc đồng bộ. Không dùng khi test tự phát session.ended. */
  async function settleSignals(...cs: ClientSocket[]): Promise<LiveSignal[][]> {
    await settle(...cs);
    return cs.map((c) => (inbox.get(c) ?? []).slice(0, -1));
  }

  /** Chờ tới khi máy khách nhận đủ `count` tín hiệu, tối đa 2 giây. */
  async function received(c: ClientSocket, count: number): Promise<void> {
    const deadline = Date.now() + 2000;
    while ((inbox.get(c)?.length ?? 0) < count) {
      if (Date.now() > deadline)
        throw new Error(
          `Chỉ nhận ${inbox.get(c)?.length ?? 0}/${count} tín hiệu`,
        );
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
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

  describe('kết nối hết quyền không ở lại phòng (ADR-0016, RB-19, RB-41)', () => {
    /** Chờ máy chủ ngắt kết nối, tối đa 2 giây; quá hạn thì báo còn nối. */
    function disconnected(c: ClientSocket): Promise<'ngắt' | 'còn nối'> {
      return new Promise((resolve) => {
        if (c.disconnected) return resolve('ngắt');
        const timer = setTimeout(() => resolve('còn nối'), 2000);
        c.once('disconnect', () => {
          clearTimeout(timer);
          resolve('ngắt');
        });
      });
    }
    function tokenIssued(event: LiveParticipantTokenEvent): void {
      events.emit(EVENTS.liveParticipantToken, event);
    }
    const opened: LiveChangedEvent = {
      sessionId: SESSION,
      reason: 'question.opened',
      state: {
        status: 'RUNNING',
        question: null,
        questionEndsAt: NOW.toISOString(),
      },
    };

    it('người tham gia: kiểm lại quyền ngay sau khi vào phòng; chủ phiên không cần', async () => {
      await player('an');
      await host();
      expect(repo.findParticipant).toHaveBeenCalledTimes(1);
      expect(repo.findParticipant).toHaveBeenCalledWith(SESSION, P.an.id);
    });

    it('bị loại đúng lúc đang bắt tay (lệnh ngắt chạy trước khi kết nối vào phòng): lượt kiểm lại ngắt kết nối', async () => {
      // Bắt tay đọc thấy chưa bị loại; tới lượt kiểm lại thì dòng đã có kickedAt.
      repo.findParticipant.mockResolvedValueOnce({
        ...P.an,
        kickedAt: NOW,
        tokenHash: hashToken('token-an'),
      });
      const c = connect({ sessionId: SESSION, participantToken: 'token-an' });
      await connected(c);
      await expect(disconnected(c)).resolves.toBe('ngắt');
      // Tín hiệu kèm câu hỏi phát sau đó không tới kết nối này.
      emit(opened);
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(inbox.get(c)).toEqual([]);
    });

    it('vé bị thay đúng lúc đang bắt tay: lượt kiểm lại thấy bản băm khác thì ngắt', async () => {
      repo.findParticipant.mockResolvedValueOnce({
        ...P.an,
        tokenHash: hashToken('token-an-thiet-bi-moi'),
      });
      const c = connect({ sessionId: SESSION, participantToken: 'token-an' });
      await connected(c);
      await expect(disconnected(c)).resolves.toBe('ngắt');
    });

    it('người tham gia không còn trong phiên: lượt kiểm lại ngắt', async () => {
      repo.findParticipant.mockResolvedValueOnce(null);
      const c = connect({ sessionId: SESSION, participantToken: 'token-an' });
      await connected(c);
      await expect(disconnected(c)).resolves.toBe('ngắt');
    });

    it('lượt kiểm lại lỗi database thì giữ kết nối và không ghi vé hay message của lỗi vào log (NFR-06)', async () => {
      const warn = jest
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => undefined);
      try {
        repo.findParticipant.mockRejectedValueOnce(
          new Error(`token_hash = ${hashToken('token-an')}`),
        );
        const c = await player('an');
        emit(opened);
        await received(c, 1);
        expect(c.connected).toBe(true);
        expect(warn).toHaveBeenCalledTimes(1);
        const message = String(warn.mock.calls[0][0]);
        expect(message).not.toContain('token');
        expect(message).not.toContain(hashToken('token-an'));
      } finally {
        warn.mockRestore();
      }
    });

    it('vé được thay (live lớp vào lại từ thiết bị khác): kết nối dùng vé cũ bị ngắt và không nhận câu hỏi nữa, người khác không bị ảnh hưởng', async () => {
      const old = await player('an');
      const other = await player('binh');
      tokenIssued({
        sessionId: SESSION,
        participantId: P.an.id,
        tokenHash: hashToken('token-an-thiet-bi-moi'),
      });
      await expect(disconnected(old)).resolves.toBe('ngắt');
      emit(opened);
      await received(other, 1);
      expect(inbox.get(old)).toEqual([]);
      expect(other.connected).toBe(true);
    });

    it('vé vừa cấp trùng với vé kết nối đang dùng (người mới vào, hoặc thiết bị mới đã nối): giữ kết nối', async () => {
      const c = await player('an');
      tokenIssued({
        sessionId: SESSION,
        participantId: P.an.id,
        tokenHash: hashToken('token-an'),
      });
      emit(opened);
      await received(c, 1);
      expect(c.connected).toBe(true);
    });
  });

  describe('tín hiệu', () => {
    it('tín hiệu không có dữ liệu kèm: payload chỉ có sessionId, reason và serverTime theo giờ máy chủ (RISK-04, NFR-09)', async () => {
      const h = await host();
      const received = new Promise<LiveSignal>((resolve) =>
        h.once(LIVE_SOCKET.event, resolve),
      );
      emit({ sessionId: SESSION, reason: 'participant.joined' });

      const signal = await received;
      expect(signal).toEqual({
        sessionId: SESSION,
        reason: 'participant.joined',
        serverTime: NOW.toISOString(),
      });
      expect(Object.keys(signal).sort()).toEqual(SIGNAL_KEYS);
    });

    it('session.started, question.opened kèm state tới chủ phiên và người tham gia của phiên; phiên khác không nhận (ADR-0016, RB-19)', async () => {
      const [h, an, stranger] = await Promise.all([
        host(),
        player('an'),
        player('stranger', OTHER_SESSION),
      ]);
      emit({ sessionId: SESSION, reason: 'session.started', state: OPENED });
      emit({ sessionId: SESSION, reason: 'question.opened', state: OPENED });

      const expected = (['session.started', 'question.opened'] as const).map(
        (reason) => ({
          sessionId: SESSION,
          reason,
          serverTime: NOW.toISOString(),
          state: OPENED,
        }),
      );
      const [hostGot, anGot, strangerGot] = await settleSignals(
        h,
        an,
        stranger,
      );
      expect(hostGot).toEqual(expected);
      expect(anGot).toEqual(expected);
      expect(strangerGot).toEqual([]);
      for (const signal of [...hostGot, ...anGot]) {
        expect(Object.keys(signal).sort()).toEqual([...SIGNAL_KEYS, 'state']);
        // Câu hỏi trong tín hiệu là dạng người chơi: không có đáp án (RB-16).
        expect(JSON.stringify(signal)).not.toMatch(/correct|explanation/);
      }
    });

    it('session.ended kèm state ENDED tới cả phòng (ADR-0016)', async () => {
      const [h, an] = await Promise.all([host(), player('an')]);
      emit({ sessionId: SESSION, reason: 'session.ended', state: ENDED });

      await Promise.all([received(h, 1), received(an, 1)]);
      for (const c of [h, an])
        expect(inbox.get(c)).toEqual([
          {
            sessionId: SESSION,
            reason: 'session.ended',
            serverTime: NOW.toISOString(),
            state: { status: 'ENDED', question: null, questionEndsAt: null },
          },
        ]);
    });

    it('answer.received kèm answered chỉ tới chủ phiên (mọi tab); người tham gia không nhận gì (ADR-0016, RISK-04)', async () => {
      const [tab1, tab2, an, binh] = await Promise.all([
        host(),
        host(),
        player('an'),
        player('binh'),
      ]);
      emit({
        sessionId: SESSION,
        reason: 'answer.received',
        answered: { questionIndex: 0, count: 1 },
      });
      emit({
        sessionId: SESSION,
        reason: 'answer.received',
        answered: { questionIndex: 0, count: 2 },
      });

      const [got1, got2, anGot, binhGot] = await settleSignals(
        tab1,
        tab2,
        an,
        binh,
      );
      const expected = [1, 2].map((count) => ({
        sessionId: SESSION,
        reason: 'answer.received',
        serverTime: NOW.toISOString(),
        answered: { questionIndex: 0, count },
      }));
      expect(got1).toEqual(expected);
      expect(got2).toEqual(expected);
      expect(anGot).toEqual([]);
      expect(binhGot).toEqual([]);
      // Kể cả tín hiệu đồng bộ cuối: không payload nào tới người tham gia có answered.
      for (const c of [an, binh])
        for (const signal of inbox.get(c) ?? [])
          expect(signal).not.toHaveProperty('answered');
    });

    it('sự kiện gắn nhầm dữ liệu kèm: Gateway lọc theo lý do trước khi gửi, không lọt sang phòng khác (RISK-04)', async () => {
      const [h, an] = await Promise.all([host(), player('an')]);
      const rogue = { state: OPENED, answered: ANSWERED };
      const reasons: LiveSignalReason[] = [
        'participant.joined',
        'participant.updated',
        'session.updated',
        'answer.received',
        'session.theme_changed',
        'session.started',
        'question.opened',
      ];
      for (const reason of reasons)
        emit({ sessionId: SESSION, reason, ...rogue });

      const [hostGot, anGot] = await settleSignals(h, an);
      const keysOf = (signals: LiveSignal[]) =>
        signals.map((s) => [s.reason, Object.keys(s).sort()]);
      expect(keysOf(hostGot)).toEqual([
        ['participant.joined', SIGNAL_KEYS],
        ['participant.updated', SIGNAL_KEYS],
        ['session.updated', SIGNAL_KEYS],
        ['answer.received', ['answered', ...SIGNAL_KEYS]],
        ['session.theme_changed', SIGNAL_KEYS],
        ['session.started', [...SIGNAL_KEYS, 'state']],
        ['question.opened', [...SIGNAL_KEYS, 'state']],
      ]);
      // Người tham gia chỉ nhận tín hiệu cả phòng và không bao giờ thấy answered.
      expect(keysOf(anGot)).toEqual([
        ['session.theme_changed', SIGNAL_KEYS],
        ['session.started', [...SIGNAL_KEYS, 'state']],
        ['question.opened', [...SIGNAL_KEYS, 'state']],
      ]);
    });

    it('người vừa bị loại không nhận tín hiệu kèm câu hỏi phát ngay sau đó (RB-41, ADR-0016)', async () => {
      const [h, an, binh] = await Promise.all([
        host(),
        player('an'),
        player('binh'),
      ]);
      const anDisconnected = new Promise<string>((resolve) =>
        an.once('disconnect', resolve),
      );

      // Hai sự kiện phát liền nhau trong cùng một lượt: an phải rời phòng chung trước khi câu hỏi được gửi.
      emit({
        sessionId: SESSION,
        reason: 'participant.left',
        participantId: P.an.id,
      });
      emit({ sessionId: SESSION, reason: 'question.opened', state: OPENED });

      expect(await anDisconnected).toBe('io server disconnect');
      const [hostGot, binhGot] = await settleSignals(h, binh);
      expect(hostGot.map((s) => s.reason)).toEqual([
        'participant.left',
        'question.opened',
      ]);
      expect(binhGot).toEqual([
        {
          sessionId: SESSION,
          reason: 'question.opened',
          serverTime: NOW.toISOString(),
          state: OPENED,
        },
      ]);
      expect(inbox.get(an)).toEqual([
        {
          sessionId: SESSION,
          reason: 'participant.left',
          serverTime: NOW.toISOString(),
        },
      ]);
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
