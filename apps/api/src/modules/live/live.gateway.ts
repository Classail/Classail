import { Inject, Logger, NotImplementedException } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  type OnGatewayConnection,
  type OnGatewayInit,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import {
  LIVE_SOCKET,
  type ErrorCode,
  type LiveSignal,
} from '@classail/contracts';
import type {
  DefaultEventsMap,
  ExtendedError,
  Namespace,
  Socket,
} from 'socket.io';
import { hashToken } from '../../common/auth/participant-token.decorator';
import { SupabaseJwtGuard } from '../../common/auth/supabase-jwt.guard';
import { AppError } from '../../common/errors/app-error';
import {
  EVENTS,
  type LiveChangedEvent,
  type LiveParticipantTokenEvent,
} from '../../common/events';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { LivePolicy } from './live.policy';
import { LIVE_REPOSITORY, type LiveRepository } from './live.repository';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEV_HEADER = 'x-dev-account-id';

/** Kết nối đã qua bắt tay, lưu ở socket.data.live. */
export type LiveConnection =
  | { sessionId: string; role: 'host'; accountId: string }
  | {
      sessionId: string;
      role: 'participant';
      participantId: string;
      /** Bản băm của vé đã bắt tay (không phải vé, NFR-06): vé bị thay thì kết nối này phải rời phòng. */
      tokenHash: string;
    };

type ServerEvents = Record<
  typeof LIVE_SOCKET.event,
  (signal: LiveSignal) => void
>;
type SocketData = { live?: LiveConnection };
type LiveSocket = Socket<
  DefaultEventsMap,
  ServerEvents,
  DefaultEventsMap,
  SocketData
>;
type LiveNamespace = Namespace<
  DefaultEventsMap,
  ServerEvents,
  DefaultEventsMap,
  SocketData
>;

/** Tên phòng Socket.IO của một phiên (ADR-0003 mục 4). Máy chủ gán phòng, máy khách không tự chọn (RB-19). */
export const liveRooms = {
  /** Mọi kết nối của phiên. */
  all: (sessionId: string) => `live:${sessionId}`,
  /** Chủ phiên, mọi tab. */
  host: (sessionId: string) => `live:${sessionId}:host`,
  /** Riêng một người tham gia. */
  participant: (sessionId: string, participantId: string) =>
    `live:${sessionId}:p:${participantId}`,
};

/** Phòng một kết nối được vào sau khi bắt tay. */
export function connectionRooms(conn: LiveConnection): string[] {
  return conn.role === 'host'
    ? [liveRooms.all(conn.sessionId), liveRooms.host(conn.sessionId)]
    : [
        liveRooms.all(conn.sessionId),
        liveRooms.participant(conn.sessionId, conn.participantId),
      ];
}

/**
 * Người nhận tín hiệu theo bảng ADR-0003 mục 4. Thêm lý do mới vào LIVE_SIGNAL_REASONS mà quên sửa ở đây thì
 * TypeScript báo lỗi vì switch không còn phủ hết các trường hợp.
 */
export function signalRooms(event: LiveChangedEvent): string[] {
  const { sessionId, reason, participantId } = event;
  switch (reason) {
    case 'participant.joined':
    case 'participant.updated':
    case 'answer.received':
    case 'session.updated':
      return [liveRooms.host(sessionId)];
    case 'participant.left':
      return participantId
        ? [
            liveRooms.host(sessionId),
            liveRooms.participant(sessionId, participantId),
          ]
        : [liveRooms.host(sessionId)];
    case 'session.theme_changed':
    case 'session.started':
    case 'question.opened':
    case 'session.ended':
      return [liveRooms.all(sessionId)];
  }
}

/**
 * Phần dữ liệu đi kèm tín hiệu (ADR-0016), lọc lại theo lý do để một chỗ gọi nhầm ở service cũng không đưa được dữ
 * liệu sai phòng (RISK-04):
 * - `state` (trạng thái chung, câu hỏi dạng người chơi không có đáp án) chỉ đi với tín hiệu cả phòng.
 * - `answered` (số người đã trả lời) chỉ đi với answer.received, lý do mà signalRooms chỉ gửi cho chủ phiên.
 */
export function signalExtras(
  event: LiveChangedEvent,
): Pick<LiveSignal, 'state' | 'answered'> {
  switch (event.reason) {
    case 'session.started':
    case 'question.opened':
    case 'session.ended':
      return event.state ? { state: event.state } : {};
    case 'answer.received':
      return event.answered ? { answered: event.answered } : {};
    default:
      return {};
  }
}

/**
 * Gateway Socket.IO của phiên live (SCRUM-99, ADR-0003). Phát `live.changed` kèm `{ sessionId, reason, serverTime }`;
 * tín hiệu cả phòng kèm thêm trạng thái chung và answer.received kèm số đã trả lời (signalExtras, ADR-0016). REST vẫn
 * là nguồn sự thật: máy khách đối chiếu lại qua REST. Máy khách không emit gì.
 *
 * - Bắt tay (middleware của namespace `/live`, path `/api/socket.io`), trường `auth` theo `LiveSocketAuth`:
 *   - `{ sessionId, participantToken }`: token phải thuộc đúng phiên và chưa bị loại
 *     (PARTICIPANT_NOT_FOUND, PARTICIPANT_KICKED). Quy tắc dùng chung với REST qua LivePolicy.
 *   - `{ sessionId, token }`: JWT Supabase, xác thực bằng SupabaseJwtGuard như REST; phải là chủ phiên
 *     (UNAUTHENTICATED, LIVE_NOT_FOUND, NOT_OWNER). Khi bật AUTH_DEV_BYPASS, header X-Dev-Account-Id
 *     trong yêu cầu bắt tay thay được token (chỉ dùng khi phát triển).
 *   - Lỗi thì từ chối kết nối: máy khách nhận `connect_error` có `message` tiếng Việt và `data.code`
 *     theo ERROR_CODES.
 * - Gateway nghe EVENTS.liveChanged do LiveService phát (emitChanged) và gửi đúng phòng theo signalRooms.
 *   Người bị loại hoặc tự rời (participant.left kèm participantId) nhận tín hiệu rồi bị ngắt kết nối.
 * - Quyền kiểm lúc bắt tay, kiểm lại ngay sau khi vào phòng (recheckParticipant), và kết nối dùng vé đã bị thay bị
 *   ngắt theo EVENTS.liveParticipantToken: không kết nối hết quyền nào ở lại phòng để nhận nội dung câu hỏi.
 * - Không phát tín hiệu theo connect hoặc disconnect: đóng tab hay mất mạng không phải rời phòng (NFR-04).
 * - Không log token (NFR-06). Tín hiệu không chứa tên, email, đáp án hay điểm (RISK-04).
 */
@WebSocketGateway({ namespace: LIVE_SOCKET.namespace, path: LIVE_SOCKET.path })
export class LiveGateway implements OnGatewayInit, OnGatewayConnection {
  private readonly logger = new Logger(LiveGateway.name);

  @WebSocketServer()
  private server!: LiveNamespace;

  constructor(
    @Inject(LIVE_REPOSITORY) private readonly repo: LiveRepository,
    private readonly policy: LivePolicy,
    private readonly auth: SupabaseJwtGuard,
    private readonly clock: ClockService,
  ) {}

  afterInit(nsp: LiveNamespace): void {
    nsp.use((socket, next) => {
      this.authenticate(socket).then(
        (conn) => {
          socket.data.live = conn;
          next();
        },
        (e: unknown) => next(this.toConnectError(e)),
      );
    });
  }

  handleConnection(socket: LiveSocket): void {
    const conn = socket.data.live;
    // Không xảy ra: middleware đã từ chối kết nối chưa xác thực.
    if (!conn) {
      socket.disconnect(true);
      return;
    }
    void socket.join(connectionRooms(conn));
    if (conn.role === 'participant') void this.recheckParticipant(socket, conn);
  }

  /**
   * Kiểm lại quyền sau khi kết nối đã vào phòng. Bắt tay kiểm quyền trước khi vào phòng, nên một lượt bắt tay đang
   * dở đúng lúc người đó bị loại hay bị thay vé có thể vào phòng sau khi lệnh ngắt đã chạy xong. Vào phòng rồi mới
   * kiểm thì hoặc lệnh ngắt thấy kết nối này, hoặc lượt kiểm này thấy thay đổi: không còn khe nào để một kết nối hết
   * quyền ở lại phòng và nhận nội dung câu hỏi kèm tín hiệu (ADR-0016, RB-19, RB-41).
   */
  private async recheckParticipant(
    socket: LiveSocket,
    conn: Extract<LiveConnection, { role: 'participant' }>,
  ): Promise<void> {
    try {
      const me = await this.repo.findParticipant(
        conn.sessionId,
        conn.participantId,
      );
      if (!me || me.kickedAt || me.tokenHash !== conn.tokenHash)
        socket.disconnect(true);
    } catch (e) {
      // Vừa bắt tay xong nên lỗi đọc ở đây là lỗi tạm thời của database: giữ kết nối, lần ngắt theo sự kiện vẫn chạy.
      this.logger.warn(
        `Không kiểm lại được người tham gia sau khi vào phòng: ${e instanceof Error ? e.name : typeof e}`,
      );
    }
  }

  @OnEvent(EVENTS.liveChanged)
  handleLiveChanged(event: LiveChangedEvent): void {
    const signal: LiveSignal = {
      sessionId: event.sessionId,
      reason: event.reason,
      serverTime: this.clock.now().toISOString(),
      ...signalExtras(event),
    };
    this.server.to(signalRooms(event)).emit(LIVE_SOCKET.event, signal);

    // RB-41: tín hiệu đi trước gói ngắt kết nối trên cùng đường truyền nên người bị loại vẫn nhận được.
    if (event.reason === 'participant.left' && event.participantId) {
      const room = liveRooms.participant(event.sessionId, event.participantId);
      // Ngắt ngay kết nối nằm ở instance này: lệnh ngắt toàn cụm của Redis adapter chỉ chạy sau khi đi một vòng qua
      // Redis, trong lúc đó người vừa bị loại còn ở phòng chung và có thể nhận tín hiệu kèm câu hỏi (ADR-0016).
      this.server.local.in(room).disconnectSockets();
      this.server.in(room).disconnectSockets();
    }
  }

  /**
   * Vé của một người tham gia vừa được cấp hoặc thay (live lớp vào lại từ thiết bị khác, cùng tài khoản vào lại):
   * ngắt mọi kết nối của người đó đã bắt tay bằng vé khác. Kết nối của thiết bị mới (đúng vé) được giữ. Ngắt ngay
   * các kết nối ở instance này, rồi hỏi các instance khác qua adapter.
   */
  @OnEvent(EVENTS.liveParticipantToken)
  handleParticipantToken(event: LiveParticipantTokenEvent): void {
    const room = liveRooms.participant(event.sessionId, event.participantId);
    const outdated = (data: SocketData) =>
      data.live?.role === 'participant' &&
      data.live.tokenHash !== event.tokenHash;
    for (const id of this.server.adapter.rooms.get(room) ?? []) {
      const socket = this.server.sockets.get(id);
      if (socket && outdated(socket.data)) socket.disconnect(true);
    }
    this.server
      .in(room)
      .fetchSockets()
      .then(
        (sockets) => {
          for (const socket of sockets)
            if (outdated(socket.data)) socket.disconnect(true);
        },
        (e: unknown) =>
          this.logger.warn(
            `Không hỏi được các instance khác để ngắt kết nối dùng vé cũ: ${e instanceof Error ? e.name : typeof e}`,
          ),
      );
  }

  private async authenticate(socket: LiveSocket): Promise<LiveConnection> {
    const auth = (socket.handshake.auth ?? {}) as Record<string, unknown>;
    const sessionId = text(auth['sessionId']);

    const participantToken = text(auth['participantToken']);
    if (participantToken) {
      // Không tra phiên trước: token sai hay của phiên khác đều là PARTICIPANT_NOT_FOUND (AC-08).
      const tokenHash = hashToken(participantToken);
      const me = await this.repo.findParticipantByTokenHash(tokenHash);
      this.policy.assertParticipantOf(me, sessionId);
      this.policy.assertNotKicked(me);
      return {
        sessionId,
        role: 'participant',
        participantId: me.id,
        tokenHash,
      };
    }

    const token = text(auth['token']);
    const devId = socket.handshake.headers[DEV_HEADER];
    const user = await this.auth.authenticate({
      authorization: token ? `Bearer ${token}` : undefined,
      [DEV_HEADER]: typeof devId === 'string' ? devId : undefined,
    });
    if (!user)
      throw new AppError(
        'UNAUTHENTICATED',
        'Cần token đăng nhập (chủ phiên) hoặc participantToken (người tham gia) để kết nối.',
      );

    if (!UUID.test(sessionId))
      throw new AppError('LIVE_NOT_FOUND', 'Không tìm thấy phiên live.');
    const session = await this.repo.findSessionById(sessionId);
    if (!session)
      throw new AppError('LIVE_NOT_FOUND', 'Không tìm thấy phiên live.');
    this.policy.assertHost(user, session);
    return { sessionId, role: 'host', accountId: user.id };
  }

  /** Lỗi gửi cho máy khách qua `connect_error`, cùng mã với REST. */
  private toConnectError(e: unknown): ExtendedError {
    let code: ErrorCode;
    let message: string;
    if (e instanceof AppError) {
      code = e.code;
      message = e.detail ?? e.code;
    } else if (e instanceof NotImplementedException) {
      // Giữ mã lỗi riêng cho phần chưa triển khai ở mô-đun khác.
      code = 'NOT_IMPLEMENTED';
      message = e.message;
    } else {
      this.logger.error(e);
      code = 'INTERNAL_ERROR';
      message = 'Máy chủ gặp lỗi. Thử lại sau.';
    }
    return Object.assign(new Error(message), { data: { code } });
  }
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}
