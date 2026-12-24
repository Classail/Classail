import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import {
  createRemoteJWKSet,
  jwtVerify,
  type JWTPayload,
  type JWTVerifyGetKey,
} from 'jose';
import type { Env } from '../../config/env.validation';
import { LEGAL_TERMS_VERSION } from '@classail/contracts';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AppError } from '../errors/app-error';
import type { AuthUser } from './auth-user';
import { ALLOW_WITHOUT_TERMS, IS_PUBLIC } from './public.decorator';

const DEV_HEADER = 'x-dev-account-id';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Req = {
  headers: Record<string, string | undefined>;
  user?: AuthUser;
};

type AuthIdentity = { accountId: string; isOAuth: boolean };

/**
 * Cổng kích hoạt bằng phiên đăng nhập đã xác minh email (F65, RB-57, RB-133): guard chỉ gọi, nghiệp vụ nằm ở
 * OrganizationsService.activateByVerifiedSession. app.module.ts và live.module.ts nối token này với service đó.
 */
export const VERIFIED_SESSION_ACTIVATION = Symbol(
  'VERIFIED_SESSION_ACTIVATION',
);
export interface VerifiedSessionActivation {
  /** Kích hoạt mọi lời mời INACTIVE còn hạn của tài khoản; trả số dòng đã đổi. */
  activateByVerifiedSession(accountId: string): Promise<number>;
}

/**
 * Guard toàn cục (SCRUM-21): xác thực access token Supabase, gắn AuthUser và chặn tài khoản chưa đồng ý điều khoản.
 * - Token ký bằng khoá mới: kiểm tra qua JWKS (SUPABASE_JWKS_URL). Dự án cũ: SUPABASE_JWT_SECRET (HS256).
 * - Route có @Public(): không bắt buộc token.
 * - Phát triển: AUTH_DEV_BYPASS=true cho phép header X-Dev-Account-Id (id trong bảng accounts) thay token.
 * Quyền nghiệp vụ vẫn nằm ở policy từng mô-đun; ngoại lệ điều khoản dùng @AllowWithoutTerms (RB-62).
 */
@Injectable()
export class SupabaseJwtGuard implements CanActivate {
  private readonly logger = new Logger(SupabaseJwtGuard.name);
  private jwks: JWTVerifyGetKey | null = null;

  constructor(
    private readonly reflector: Reflector,
    private readonly config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
    @Inject(VERIFIED_SESSION_ACTIVATION)
    private readonly activation: VerifiedSessionActivation,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    const allowWithoutTerms = this.reflector.getAllAndOverride<boolean>(
      ALLOW_WITHOUT_TERMS,
      [ctx.getHandler(), ctx.getClass()],
    );
    const req = ctx.switchToHttp().getRequest<Req>();
    // HTTP áp dụng ngoại lệ theo route bên dưới; authenticate() của Socket.IO luôn chặn tài khoản chưa đồng ý.
    const user = await this.authenticateWithoutTerms(req.headers);

    if (!user) {
      if (isPublic) return true;
      throw new AppError(
        'UNAUTHENTICATED',
        'Cần đăng nhập để dùng chức năng này.',
      );
    }
    if (user.mustAcceptTerms && !allowWithoutTerms)
      throw new AppError(
        'TERMS_NOT_ACCEPTED',
        'Bạn cần đồng ý Điều khoản sử dụng và Chính sách quyền riêng tư trước khi tiếp tục.',
      );
    req.user = user;
    return true;
  }

  /**
   * Xác thực từ header Authorization (hoặc X-Dev-Account-Id khi bật AUTH_DEV_BYPASS).
   * Không có thông tin đăng nhập thì null; token sai hoặc chưa đồng ý điều khoản thì ném lỗi tương ứng.
   * Gateway Socket.IO gọi hàm này khi bắt tay nên chủ phiên chưa đồng ý bị chặn.
   */
  async authenticate(headers: Req['headers']): Promise<AuthUser | null> {
    const user = await this.authenticateWithoutTerms(headers);
    if (user?.mustAcceptTerms)
      throw new AppError(
        'TERMS_NOT_ACCEPTED',
        'Bạn cần đồng ý Điều khoản sử dụng và Chính sách quyền riêng tư trước khi tiếp tục.',
      );
    return user;
  }

  private async authenticateWithoutTerms(
    headers: Req['headers'],
  ): Promise<AuthUser | null> {
    const identity = await this.resolveAccountId(headers);
    if (!identity) return null;
    const user = await this.loadUser(identity.accountId, identity.isOAuth);
    if (!identity.isOAuth) return user;
    // Quản trị tổ chức chỉ đăng nhập bằng email/mật khẩu (RB-43, RB-133): từ chối trước khi đổi membership.
    if (user.kind === 'ORG_ADMIN')
      throw new AppError(
        'REGULAR_ACCOUNT_ONLY',
        'Tài khoản quản trị tổ chức chỉ đăng nhập bằng email và mật khẩu.',
      );
    if (!user.hasInactiveMemberships) return user;
    // Phiên OAuth có email đã xác minh được tính là kích hoạt (RB-57): nghiệp vụ ở OrganizationsService, guard chỉ
    // gọi rồi nạp lại hồ sơ. Lỗi thì không cho qua, để phiên không ở trạng thái lưng chừng.
    try {
      await this.activation.activateByVerifiedSession(identity.accountId);
    } catch (error) {
      this.logger.error(
        `Không kích hoạt được lời mời OAuth cho tài khoản ${identity.accountId}: ${(error as Error).message}`,
      );
      throw new AppError(
        'INTERNAL_ERROR',
        'Chưa kích hoạt được lời mời. Vui lòng thử đăng nhập lại.',
      );
    }
    return this.loadUser(identity.accountId);
  }

  /** Trả id tài khoản và phương thức đăng nhập; không có thông tin đăng nhập thì null. */
  private async resolveAccountId(
    headers: Req['headers'],
  ): Promise<AuthIdentity | null> {
    const devId = headers[DEV_HEADER];
    if (
      devId &&
      this.config.get('AUTH_DEV_BYPASS', { infer: true }) === 'true'
    ) {
      if (!UUID.test(devId))
        throw new AppError(
          'UNAUTHENTICATED',
          'X-Dev-Account-Id phải là UUID của một dòng trong bảng accounts.',
        );
      return { accountId: devId, isOAuth: false };
    }

    const header = headers['authorization'];
    if (!header) return null;
    // Chấp nhận "Bearer <token>" không phân biệt hoa thường, nhiều khoảng trắng; từ chối token có khoảng trắng.
    const token = /^Bearer\s+(\S+)$/i.exec(header.trim())?.[1];
    if (!token)
      throw new AppError(
        'UNAUTHENTICATED',
        'Header Authorization phải có dạng "Bearer <token>".',
      );

    const payload = await this.verify(token);
    if (!payload.sub)
      throw new AppError(
        'UNAUTHENTICATED',
        'Token không có định danh người dùng.',
      );
    const amr = (payload as JWTPayload & { amr?: unknown }).amr;
    const isOAuth =
      Array.isArray(amr) &&
      amr.some(
        (entry) =>
          typeof entry === 'object' &&
          entry !== null &&
          'method' in entry &&
          entry.method === 'oauth',
      );
    return { accountId: payload.sub, isOAuth };
  }

  private async verify(token: string): Promise<JWTPayload> {
    const supabaseUrl = this.config.get('SUPABASE_URL', { infer: true });
    const jwksUrl = this.config.get('SUPABASE_JWKS_URL', { infer: true });
    const secret = this.config.get('SUPABASE_JWT_SECRET', { infer: true });
    const options = {
      audience: 'authenticated',
      ...(supabaseUrl
        ? { issuer: `${supabaseUrl.replace(/\/$/, '')}/auth/v1` }
        : {}),
    };
    try {
      if (jwksUrl) {
        this.jwks ??= createRemoteJWKSet(new URL(jwksUrl));
        return (await jwtVerify(token, this.jwks, options)).payload;
      }
      if (secret)
        return (
          await jwtVerify(token, new TextEncoder().encode(secret), options)
        ).payload;
    } catch (e) {
      this.logger.debug(`Token không hợp lệ: ${(e as Error).message}`);
      throw new AppError(
        'UNAUTHENTICATED',
        'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Đăng nhập lại.',
      );
    }
    throw new AppError(
      'AUTH_NOT_CONFIGURED',
      'API chưa cấu hình SUPABASE_JWKS_URL hoặc SUPABASE_JWT_SECRET (docs/backend/supabase.md).',
    );
  }

  private async loadUser(
    accountId: string,
    allowOAuthActivation = false,
  ): Promise<AuthUser> {
    const [account, suspendedSpaces] = await Promise.all([
      this.findAccount(accountId),
      this.findSuspendedSpaces(accountId),
    ]);
    if (!account)
      throw new AppError(
        'UNAUTHENTICATED',
        'Không tìm thấy tài khoản tương ứng với phiên đăng nhập. Kiểm tra trigger tạo accounts (docs/backend/supabase.md mục 5).',
      );
    if (account.deletedAt)
      throw new AppError(
        'UNAUTHENTICATED',
        'Phiên đăng nhập không hợp lệ hoặc tài khoản không còn hoạt động.',
      );
    // Tài khoản bị quản trị nền tảng khoá (RB-118): từ chối mọi request có token, kể cả route @Public, để phiên đang
    // mở nhận lỗi ngay thay vì chờ token hết hạn. Khách không gửi token thì route @Public vẫn dùng được.
    const {
      memberships: activeMemberships,
      suspendedAt,
      termsVersion,
      ...profile
    } = account;
    if (suspendedAt)
      throw new AppError(
        'ACCOUNT_SUSPENDED',
        'Tài khoản đã bị khoá. Liên hệ đội vận hành Classail.',
      );
    const joined = activeMemberships.filter(
      (member) => member.status === 'JOINED',
    );
    const inactive = activeMemberships.filter(
      (member) => member.status === 'INACTIVE',
    );
    // Phiên OAuth chỉ kích hoạt được dòng INACTIVE còn hạn (RB-32, RB-57); dòng hết hạn chờ gửi lại liên kết như cũ.
    const now = Date.now();
    const canActivate =
      allowOAuthActivation &&
      inactive.some((member) => member.expiresAt.getTime() > now);
    if (joined.length === 0 && inactive.length > 0 && !canActivate)
      throw new AppError(
        'UNAUTHENTICATED',
        'Tài khoản chưa được kích hoạt. Hãy dùng liên kết kích hoạt trong email.',
      );
    // Không gian cá nhân của chủ lớp chỉ là danh bạ sinh viên, không phải tổ chức đã tham gia (RB-122, ADR-0015).
    const joinedOrgs = joined.filter((m) => m.org.kind === 'ENTERPRISE');
    // Tổ chức bị quản trị nền tảng tạm khoá (RB-116): bỏ khỏi memberships, ghi vào suspendedOrgIds và
    // suspendedMemberships để requireAdminOf, requireClassAccess ném 403 ORG_SUSPENDED.
    const memberships = joinedOrgs
      .filter((m) => !m.org.suspendedAt)
      .map(({ orgId, role }) => ({ orgId, role }));
    const suspendedMemberships = joinedOrgs
      .filter((m) => m.org.suspendedAt)
      .map(({ orgId, role }) => ({ orgId, role }));
    const suspendedOrgIds = [
      ...new Set([
        ...suspendedMemberships.map((m) => m.orgId),
        ...suspendedSpaces.map((org) => org.id),
      ]),
    ];
    const user: AuthUser = {
      ...profile,
      mustAcceptTerms: termsVersion !== LEGAL_TERMS_VERSION,
      memberships,
      ...(canActivate ? { hasInactiveMemberships: true } : {}),
      ...(suspendedOrgIds.length ? { suspendedOrgIds } : {}),
      ...(suspendedMemberships.length ? { suspendedMemberships } : {}),
    };
    return user;
  }

  private findAccount(accountId: string) {
    return this.prisma.db.account.findUnique({
      where: { id: accountId },
      select: {
        id: true,
        kind: true,
        email: true,
        name: true,
        termsVersion: true,
        deletedAt: true,
        activeOrgId: true,
        isPlatformAdmin: true,
        suspendedAt: true,
        memberships: {
          where: {
            status: { in: ['JOINED', 'INACTIVE'] },
            removedAt: null,
          },
          select: {
            orgId: true,
            role: true,
            status: true,
            expiresAt: true,
            org: { select: { kind: true, suspendedAt: true } },
          },
        },
      },
    });
  }

  /**
   * Chỗ chứa đang bị khoá (RB-116, RB-124) của lớp người gọi làm chủ hay đang học, kể cả không gian cá nhân của họ:
   * quyền trên lớp không cần dòng org_members nên không suy ra được từ memberships.
   */
  private findSuspendedSpaces(accountId: string) {
    return this.prisma.db.organization.findMany({
      where: {
        suspendedAt: { not: null },
        OR: [
          { ownerId: accountId },
          { classes: { some: { ownerId: accountId } } },
          {
            classes: {
              some: { members: { some: { accountId, removedAt: null } } },
            },
          },
        ],
      },
      select: { id: true },
    });
  }
}
