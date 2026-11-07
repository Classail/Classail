import type { PageQuery, Paginated } from '@aquora/contracts';

export const DEFAULT_PAGE_SIZE = 20;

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
