import { act, renderHook, waitFor } from '@testing-library/react';
import type { Paginated } from '@classail/contracts';
import { usePagedQuery } from './usePagedQuery';

type Item = { id: string; note?: string };

const pageOf = (page: number, ...ids: string[]): Paginated<Item> => ({
  data: ids.map((id) => ({ id })),
  meta: { page, pageSize: 2, total: 6 },
});

/** Trang trả ngay, trừ trang `slow` chờ tới khi gọi `release`. */
function server(slow: number) {
  let release: () => void = () => undefined;
  const fetchPage = jest.fn((page: number) => {
    const result = pageOf(page, `p${page}a`, `p${page}b`);
    if (page !== slow) return Promise.resolve(result);
    return new Promise<Paginated<Item>>((resolve) => {
      release = () => resolve(result);
    });
  });
  return { fetchPage, release: () => release() };
}

const setup = async (slow: number) => {
  const api = server(slow);
  const view = renderHook(({ key }) => usePagedQuery([key], api.fetchPage), {
    initialProps: { key: 'a' },
  });
  await waitFor(() => expect(view.result.current.state).toBe('ready'));
  const ids = () => view.result.current.items.map((x) => x.id);
  return { ...view, ...api, ids };
};

describe('usePagedQuery', () => {
  it('giữ mục vừa bỏ, vừa sửa trong lúc đang tải thêm', async () => {
    const { result, release, ids } = await setup(3);
    await act(() => result.current.loadMore());
    act(() => void result.current.loadMore());
    act(() =>
      result.current.patch((x) =>
        x.id === 'p2a' ? null : x.id === 'p2b' ? { ...x, note: 'mới' } : x,
      ),
    );
    await act(async () => release());

    expect(ids()).toEqual(['p1a', 'p1b', 'p2b', 'p3a', 'p3b']);
    expect(result.current.items[2].note).toBe('mới');
    expect(result.current.loadingMore).toBe(false);
  });

  it('tải lại từ đầu thì bỏ kết quả của lượt tải thêm đang chạy', async () => {
    const { result, release, ids } = await setup(2);
    act(() => void result.current.loadMore());
    act(() => result.current.reload());
    await waitFor(() => expect(ids()).toEqual(['p1a', 'p1b']));
    expect(result.current.loadingMore).toBe(false);
    await act(async () => release());

    expect(ids()).toEqual(['p1a', 'p1b']);
  });

  it('đổi khoá trong lúc tải thêm thì không mất trang của khoá mới', async () => {
    const { result, rerender, release, fetchPage, ids } = await setup(2);
    act(() => void result.current.loadMore());
    fetchPage.mockImplementation((page) =>
      Promise.resolve(pageOf(page, `b${page}`)),
    );
    rerender({ key: 'b' });
    await waitFor(() => expect(ids()).toEqual(['b1']));
    await act(() => result.current.loadMore());
    await act(async () => release());

    expect(ids()).toEqual(['b1', 'b2']);
    rerender({ key: 'a' });
    expect(result.current.loadingMore).toBe(false);
    await waitFor(() => expect(result.current.state).toBe('ready'));
  });
});
