import { fetchAllPages } from './paging';

describe('fetchAllPages (SCRUM-183)', () => {
  it('lấy hết các trang tới đủ tổng số, không chỉ 100 phiếu đầu', async () => {
    const all = Array.from({ length: 230 }, (_, i) => i);
    const fetchPage = jest.fn(async (page: number) => ({
      data: all.slice((page - 1) * 100, page * 100),
      meta: { page, pageSize: 100, total: 230 },
    }));
    await expect(fetchAllPages(fetchPage)).resolves.toHaveLength(230);
    expect(fetchPage).toHaveBeenCalledTimes(3);
  });

  it('dừng khi trang rỗng', async () => {
    const fetchPage = jest.fn(async () => ({
      data: [],
      meta: { page: 1, pageSize: 100, total: 5 },
    }));
    await expect(fetchAllPages(fetchPage)).resolves.toEqual([]);
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });
});
