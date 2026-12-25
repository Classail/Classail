import {
  type CallHandler,
  type ExecutionContext,
  HttpStatus,
  Injectable,
  type NestInterceptor,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { PageQuery, Paginated } from '@classail/contracts';
import type { NextFunction, Request, Response } from 'express';
import { type Observable, tap } from 'rxjs';

export const DEFAULT_PAGE_SIZE = 20;

/** Các header phản hồi mà trình duyệt khác origin được đọc qua CORS (main.ts). */
export const CORS_EXPOSED_HEADERS = ['Retry-After', 'Location'];

/**
 * Số giây trình duyệt được giữ kết quả preflight (Access-Control-Max-Age). Web và API khác origin, request nào có
 * X-Participant-Token, Authorization hay thân JSON cũng phải hỏi OPTIONS trước; không gửi header này thì Chromium chỉ
 * giữ 5 giây, nên gần như mỗi lần gọi lại REST sau tín hiệu live tốn thêm một lượt đi về. Trình duyệt tự cắt theo
 * trần riêng (Chromium 2 giờ, Firefox 24 giờ, Safari 10 phút).
 */
export const CORS_MAX_AGE_SECONDS = 24 * 3600;

/**
 * Mọi response của API mang `Cache-Control: no-store`: dữ liệu theo tài khoản và đổi theo từng giây, trình duyệt và
 * proxy không được giữ lại. Đặt ở máy chủ để web không phải gọi fetch với `cache: 'no-store'`: ở chế độ đó Chromium
 * bỏ qua luôn cache preflight, nên request nào cũng tốn thêm một lượt OPTIONS dù đã có Access-Control-Max-Age.
 * Route nào cần cho cache thì tự đặt lại header.
 */
export function noStore(
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  res.setHeader('Cache-Control', 'no-store');
  next();
}

export const CREATED_LOCATION_METADATA = 'classail:created-location';

/**
 * Gắn lên route `POST` tạo tài nguyên đơn có đường dẫn `GET` theo `id` (rest-api.md mục 1).
 * Khi route trả 201 kèm đối tượng có chuỗi `id`, `CreatedLocationInterceptor` đặt header
 * `Location: /api/v1<basePath>/<id>`. Không đặt khi trả 200 (vd: dùng lại bản ghi cũ) hay lỗi.
 */
export const CreatedLocation = (basePath: string) =>
  SetMetadata(CREATED_LOCATION_METADATA, basePath);

/** Đặt header `Location` cho các route `POST 201` gắn `@CreatedLocation` (NFR-08, rest-api.md mục 1). */
@Injectable()
export class CreatedLocationInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const basePath = this.reflector.get<string | undefined>(
      CREATED_LOCATION_METADATA,
      context.getHandler(),
    );
    if (!basePath) return next.handle();
    const res = context.switchToHttp().getResponse<Response>();
    return next.handle().pipe(
      tap((body: unknown) => {
        if (res.statusCode !== HttpStatus.CREATED) return;
        if (
          typeof body === 'object' &&
          body !== null &&
          'id' in body &&
          typeof (body as { id?: unknown }).id === 'string' &&
          (body as { id: string }).id.length > 0
        ) {
          res.setHeader(
            'Location',
            `/api/v1${basePath}/${(body as { id: string }).id}`,
          );
        }
      }),
    );
  }
}

/** Đổi page/pageSize thành skip/take cho Prisma. */
export function toSkipTake(query: PageQuery): { skip: number; take: number } {
  const page = query.page ?? 1;
  const take = query.pageSize ?? DEFAULT_PAGE_SIZE;
  return { skip: (page - 1) * take, take };
}

/**
 * Đổi tham số sort ("-updatedAt") thành orderBy của Prisma, chỉ nhận trường trong danh sách cho phép.
 * Trường lạ thì dùng giá trị mặc định, không báo lỗi.
 */
export function toOrderBy<F extends string>(
  sort: string | undefined,
  allowed: readonly F[],
  fallback: Partial<Record<F, 'asc' | 'desc'>>,
): Partial<Record<F, 'asc' | 'desc'>> {
  if (!sort) return fallback;
  const desc = sort.startsWith('-');
  const field = (desc ? sort.slice(1) : sort) as F;
  if (!allowed.includes(field)) return fallback;
  return { [field]: desc ? 'desc' : 'asc' } as Partial<
    Record<F, 'asc' | 'desc'>
  >;
}

export function paginate<T>(
  data: T[],
  total: number,
  query: PageQuery,
): Paginated<T> {
  return {
    data,
    meta: {
      page: query.page ?? 1,
      pageSize: query.pageSize ?? DEFAULT_PAGE_SIZE,
      total,
    },
  };
}
