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
import { EVENTS, type LiveChangedEvent } from '../../common/events';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { LivePolicy } from './live.policy';
import { LIVE_REPOSITORY, type LiveRepository } from './live.repository';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEV_HEADER = 'x-dev-account-id';

/** Kết nối đã qua bắt tay, lưu ở socket.data.live. */
export type LiveConnection =
  | { sessionId: string; role: 'host'; accountId: string }
  | { sessionId: string; role: 'participant'; participantId: string };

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
 * Gateway Socket.IO của phiên live (SCRUM-99, ADR-0003). Chỉ báo hiệu: phát `live.changed` kèm
 * `{ sessionId, reason, serverTime }`, máy khách nhận xong thì gọi lại REST. Máy khách không emit gì.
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
  }

  @OnEvent(EVENTS.liveChanged)
  handleLiveChanged(event: LiveChangedEvent): void {
    const signal: LiveSignal = {
      sessionId: event.sessionId,
      reason: event.reason,
      serverTime: this.clock.now().toISOString(),
    };
    this.server.to(signalRooms(event)).emit(LIVE_SOCKET.event, signal);

    // RB-41: tín hiệu đi trước gói ngắt kết nối trên cùng đường truyền nên người bị loại vẫn nhận được.
    if (event.reason === 'participant.left' && event.participantId)
      this.server
        .in(liveRooms.participant(event.sessionId, event.participantId))
        .disconnectSockets();
  }

  private async authenticate(socket: LiveSocket): Promise<LiveConnection> {
    const auth = (socket.handshake.auth ?? {}) as Record<string, unknown>;
    const sessionId = text(auth['sessionId']);

    const participantToken = text(auth['participantToken']);
    if (participantToken) {
      // Không tra phiên trước: token sai hay của phiên khác đều là PARTICIPANT_NOT_FOUND (AC-08).
      const me = await this.repo.findParticipantByTokenHash(
        hashToken(participantToken),
      );
      this.policy.assertParticipantOf(me, sessionId);
      this.policy.assertNotKicked(me);
      return { sessionId, role: 'participant', participantId: me.id };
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
