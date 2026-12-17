import type { Paginated } from '@classail/contracts';

/** Số mục mỗi lần gọi; API cho tối đa 100. */
export const MAX_PAGE_SIZE = 100;

/**
 * Lấy hết mọi trang của một danh sách phân trang (bài nhiều hơn 100 phiếu). `fetchPage(page)` gọi API với `page` từ 1.
 * Dừng khi đủ `meta.total` hoặc trang trả rỗng; tối đa `maxPages` trang để không lặp vô hạn.
 */
export async function fetchAllPages<T>(
  fetchPage: (page: number) => Promise<Paginated<T>>,
  maxPages = 20,
): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const res = await fetchPage(page);
    items.push(...res.data);
    if (res.data.length === 0 || items.length >= res.meta.total) break;
  }
  return items;
}
