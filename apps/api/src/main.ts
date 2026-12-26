import { type INestApplication, Logger, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { ServerOptions } from 'socket.io';
import { AppModule } from './app.module';
import type { Env } from './config/env.validation';
import { createValidationPipe } from './common/http/validation-pipe';
import {
  CORS_EXPOSED_HEADERS,
  CORS_MAX_AGE_SECONDS,
  noStore,
} from './common/http/paginated';
import {
  type TrustedEdgeOptions,
  edgeAllowRequest,
  trustedEdgeMiddleware,
} from './common/http/rate-limit';
import { initErrorTracking } from './common/errors/error-tracking';
import { RedisService } from './infrastructure/redis/redis.service';

/** Nhịp heartbeat của Engine.IO cho kết nối live; máy khách nhận hai giá trị này qua gói mở kết nối. */
const LIVE_PING_INTERVAL_MS = 10_000;
const LIVE_PING_TIMEOUT_MS = 10_000;

/**
 * Socket.IO (live.gateway.ts, ADR-0003) dùng cùng danh sách origin với REST. Có Redis thì dùng Redis adapter
 * (ADR-0008): tín hiệu phát ở instance này tới được kết nối đang nằm ở instance khác. Có EDGE_SECRET thì handshake
 * cũng phải đi qua Cloudflare như REST (F82).
 */
class CorsIoAdapter extends IoAdapter {
  constructor(
    app: INestApplication,
    private readonly origins: string[],
    private readonly redis: RedisService,
    private readonly edge: TrustedEdgeOptions,
  ) {
    super(app);
  }

  override createIOServer(port: number, options?: ServerOptions) {
    const allowRequest = edgeAllowRequest(this.edge);
    const server = super.createIOServer(port, {
      ...options,
      cors: { origin: this.origins, maxAge: CORS_MAX_AGE_SECONDS },
      // Mặc định 25 giây + 20 giây: kết nối chết ngầm (đổi Wi-Fi sang 4G, NAT hết hạn) tới 45 giây mới bị phát hiện,
      // dài hơn một câu 30 giây, trong lúc đó máy khách tưởng còn nối nên không chạy vòng REST dự phòng. 10 + 10 giây
      // phát hiện trong tối đa 20 giây, dưới kịch bản mất mạng 30 giây của NFR-04 (ADR-0003 mục 5).
      pingInterval: LIVE_PING_INTERVAL_MS,
      pingTimeout: LIVE_PING_TIMEOUT_MS,
      ...(allowRequest ? { allowRequest } : {}),
    });
    if (this.redis.isConfigured)
      server.adapter(
        createAdapter(this.redis.duplicate(), this.redis.duplicate()),
      );
    return server;
  }
}

async function bootstrap() {
  initErrorTracking();
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(ConfigService<Env, true>);
  const origins = config
    .get('WEB_ORIGIN', { infer: true })
    .split(',')
    .map((o) => o.trim());

  // Mọi route nằm dưới /api/v1 (docs/backend/rest-api.md).
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  // Sau proxy của Render: lấy IP thật của người gọi từ X-Forwarded-For để giới hạn tần suất theo IP (F37).
  const trustProxy = config.get('TRUST_PROXY', { infer: true });
  if (trustProxy) app.set('trust proxy', trustProxy);
  // Sau Cloudflare (F82): chặn request không đi qua Cloudflare và lấy IP từ CF-Connecting-IP. Gắn trước mọi
  // middleware khác; không đặt TRUSTED_EDGE, EDGE_SECRET (máy dev, e2e) thì không gắn gì.
  const edge: TrustedEdgeOptions = {
    edge: config.get('TRUSTED_EDGE', { infer: true }),
    secret: config.get('EDGE_SECRET', { infer: true }),
  };
  const edgeMiddleware = trustedEdgeMiddleware(edge);
  if (edgeMiddleware) app.use(edgeMiddleware);
  // Retry-After (429) và Location (POST 201) phải đọc được từ web/admin (khác origin). maxAge: trình duyệt giữ kết quả
  // preflight, không hỏi OPTIONS lại trước mỗi request (CORS_MAX_AGE_SECONDS).
  app.enableCors({
    origin: origins,
    exposedHeaders: CORS_EXPOSED_HEADERS,
    maxAge: CORS_MAX_AGE_SECONDS,
  });
  // Không cho lưu response của API ở trình duyệt hay proxy; nhờ vậy web bỏ được `cache: 'no-store'` ở fetch, thứ làm
  // Chromium hỏi preflight lại ở mọi request (noStore).
  app.use(noStore);
  // Gắn sau chặn Cloudflare và CORS: body chỉ được đọc khi request hợp lệ, và lỗi 413 hay JSON hỏng vẫn có header CORS
  // để web đọc được. 2 MiB đủ cho quiz 100 câu ở trần giới hạn DTO (chữ tiếng Việt có dấu tới 3 byte UTF-8), khớp
  // QUESTION_IMPORT_LIMITS.maxBytes.
  app.useBodyParser('json', { limit: '2mb' });
  app.useWebSocketAdapter(
    new CorsIoAdapter(app, origins, app.get(RedisService), edge),
  );
  app.useGlobalPipes(createValidationPipe());

  const devBypass = config.get('AUTH_DEV_BYPASS', { infer: true }) === 'true';
  const swaggerBuilder = new DocumentBuilder()
    .setTitle('Classail API')
    .setDescription(
      'REST API v1. Quy ước và danh sách endpoint: docs/backend/rest-api.md. ' +
        'Route trả 501 NOT_IMPLEMENTED là phần còn TODO.',
    )
    .setVersion('1')
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      'supabase',
    )
    .addApiKey(
      { type: 'apiKey', in: 'header', name: 'X-Participant-Token' },
      'participant',
    )
    .addSecurityRequirements('supabase');
  // Header X-Dev-Account-Id chỉ có tác dụng khi AUTH_DEV_BYPASS=true (SCRUM-21); không bật thì không đưa lên Swagger
  // để tài liệu public không gợi ý một cách xác thực không tồn tại.
  if (devBypass)
    swaggerBuilder
      .addApiKey(
        { type: 'apiKey', in: 'header', name: 'X-Dev-Account-Id' },
        'dev-account',
      )
      .addSecurityRequirements('dev-account');
  const swagger = swaggerBuilder.build();
  SwaggerModule.setup(
    'api/docs',
    app,
    SwaggerModule.createDocument(app, swagger),
    { jsonDocumentUrl: 'api/docs-json' },
  );

  const port = config.get('PORT', { infer: true });
  await app.listen(port);
  // Báo cho Nx biết server đã sẵn sàng (nx serve).
  if (process.env['NX_READY_SIGNAL_SOCKET']) {
    try {
      const load = new Function('s', 'return import(s)') as (
        s: string,
      ) => Promise<{ emitReadySignal(server: unknown): boolean }>;
      (await load('@nx/js/ready-signal')).emitReadySignal(app.getHttpServer());
    } catch {
      // @nx/js chưa cài
    }
  }
  Logger.log(
    `API chạy tại http://localhost:${port}/api/v1, Swagger tại http://localhost:${port}/api/docs`,
  );
}

bootstrap();
