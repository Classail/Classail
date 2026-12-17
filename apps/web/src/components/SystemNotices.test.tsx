import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import type { ActiveSystemNotice } from '@classail/contracts';
import { api } from '@classail/web-core/api';
import { useLocale } from '@classail/web-core/i18n';
import {
  DISMISSED_NOTICES_KEY,
  isStagePath,
  NOTICE_CACHE_MS,
  resetSystemNoticeCache,
  SystemNotices,
} from './SystemNotices';

// F72 (RB-120, AC-57): dải thông báo hệ thống ở đầu trang web.

let pathname = '/quizzes';
let session: { status: string; me: { id: string } | null } = {
  status: 'ready',
  me: { id: 'acc-1' },
};

jest.mock('next/navigation', () => ({ usePathname: () => pathname }));
jest.mock('@classail/web-core/session', () => ({
  useSession: (pick: (s: unknown) => unknown) => pick(session),
}));
jest.mock('@classail/web-core/api', () => ({ api: jest.fn() }));

const apiMock = api as jest.MockedFunction<typeof api>;

const NOW = new Date('2026-12-10T08:00:00.000Z').getTime();
const inHours = (h: number) => new Date(NOW + h * 3_600_000).toISOString();

const warning: ActiveSystemNotice = {
  id: 'n-warning',
  level: 'WARNING',
  text: {
    vi: 'Classail bảo trì từ 22:00 đến 23:00 tối nay.',
    en: 'Classail will be under maintenance from 22:00 to 23:00 tonight.',
  },
  endsAt: inHours(2),
};
const info: ActiveSystemNotice = {
  id: 'n-info',
  level: 'INFO',
  text: {
    vi: 'Khoa CNTT HCMUS cập nhật lịch thi CSC10004.',
    en: 'HCMUS IT faculty updated the CSC10004 exam schedule.',
  },
  endsAt: inHours(1),
};

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  resetSystemNoticeCache();
  localStorage.clear();
  apiMock.mockReset();
  apiMock.mockResolvedValue([warning, info]);
  pathname = '/quizzes';
  session = { status: 'ready', me: { id: 'acc-1' } };
  act(() => useLocale.getState().setLocale('vi'));
});

afterEach(() => {
  jest.useRealTimers();
});

describe('SystemNotices (F72, RB-120)', () => {
  it('hiện thông báo theo ngôn ngữ, WARNING là alert, INFO là status', async () => {
    render(<SystemNotices />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Cảnh báo: Classail bảo trì từ 22:00 đến 23:00 tối nay.',
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      'Thông báo: Khoa CNTT HCMUS cập nhật lịch thi CSC10004.',
    );
    expect(apiMock).toHaveBeenCalledWith('/system-notices/active');

    act(() => useLocale.getState().setLocale('en'));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Warning: Classail will be under maintenance from 22:00 to 23:00 tonight.',
    );
  });

  it('INFO ẩn được và nhớ ở máy; WARNING không có nút ẩn', async () => {
    const { unmount } = render(<SystemNotices />);
    await screen.findByRole('status');
    expect(
      screen.getAllByRole('button', { name: 'Ẩn thông báo' }),
    ).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Ẩn thông báo' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(localStorage.getItem(DISMISSED_NOTICES_KEY)).toBe('["n-info"]');

    unmount();
    render(<SystemNotices />);
    await screen.findByRole('alert');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('không hiện và không tải ở màn live', () => {
    for (const p of [
      '/host/live-1',
      '/room/live-1',
      '/join',
      '/learn/live',
      '/room-unavailable',
      '/teacher/games/g-1/play',
      '/teacher/exam-clock',
    ])
      expect(isStagePath(p)).toBe(true);
    for (const p of ['/', '/quizzes', '/learn', '/explore', '/joined'])
      expect(isStagePath(p)).toBe(false);

    pathname = '/host/live-1';
    render(<SystemNotices />);
    expect(apiMock).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('chờ biết phiên đăng nhập rồi mới tải', async () => {
    session = { status: 'loading', me: null };
    const { rerender } = render(<SystemNotices />);
    expect(apiMock).not.toHaveBeenCalled();
    session = { status: 'anonymous', me: null };
    rerender(<SystemNotices />);
    await screen.findByRole('alert');
    expect(apiMock).toHaveBeenCalledTimes(1);
  });

  it('dùng cache 30 giây; quay lại tab sau đó thì tải lại', async () => {
    render(<SystemNotices />);
    await screen.findByRole('alert');
    expect(apiMock).toHaveBeenCalledTimes(1);

    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(apiMock).toHaveBeenCalledTimes(1);

    apiMock.mockResolvedValue([]);
    act(() => {
      jest.advanceTimersByTime(NOTICE_CACHE_MS + 1);
    });
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(apiMock).toHaveBeenCalledTimes(2);
    await waitFor(() =>
      expect(screen.queryByRole('alert')).not.toBeInTheDocument(),
    );
  });

  it('tự ẩn khi hết giờ', async () => {
    render(<SystemNotices />);
    await screen.findByRole('status');
    act(() => {
      jest.advanceTimersByTime(3_600_000);
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('lỗi mạng thì không hiện gì, trang vẫn chạy', async () => {
    apiMock.mockRejectedValue(new Error('offline'));
    const { container } = render(<SystemNotices />);
    await waitFor(() => expect(apiMock).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
