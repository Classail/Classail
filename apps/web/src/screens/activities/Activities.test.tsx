import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
  ActivityView,
  HistoryItem,
  MyAssignmentView,
} from '@classail/contracts';
import { useLocale } from '@classail/web-core/i18n';
import Activities from './Activities';

// Hoạt động (RB-149, NH-17 đến NH-20): Tôi tổ chức và Tôi tham gia trong một trang.
const apiMock = jest.fn();
let phone = false;
let search = '';

jest.mock('@classail/web-core/router', () => {
  const { useReducer } = jest.requireActual('react');
  return {
    Link: ({
      to,
      ...rest
    }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) => (
      <a href={to} {...rest} />
    ),
    useNavigate: () => jest.fn(),
    useSearchParams: () => {
      const [, rerender] = useReducer((n: number) => n + 1, 0);
      return [
        new URLSearchParams(search),
        (next: Record<string, string>) => {
          search = new URLSearchParams(next).toString();
          rerender();
        },
      ];
    },
  };
});
jest.mock('@classail/web-core/api', () => ({
  ...jest.requireActual('@classail/web-core/api'),
  api: (...args: unknown[]) => apiMock(...args),
}));
jest.mock('@classail/web-core/session', () => ({
  ...jest.requireActual('@classail/web-core/session'),
  useMe: () => ({ id: 'acc-1', modes: ['teacher', 'learner'] }),
}));
jest.mock('../../lib/useIsMobile', () => ({ useIsMobile: () => phone }));
jest.mock('../../shells', () => ({
  PageShell: ({
    title,
    actions,
    children,
  }: {
    title: string;
    actions?: ReactNode;
    children: ReactNode;
  }) => (
    <main>
      <h1>{title}</h1>
      {actions}
      {children}
    </main>
  ),
}));

const activity = (patch: Partial<ActivityView>): ActivityView =>
  ({
    id: 'a1',
    type: 'LIVE',
    title: 'Mệnh đề và tập hợp',
    className: null,
    status: 'ENDED',
    participantCount: 9,
    recipientCount: null,
    createdAt: '2026-12-20T01:00:00.000Z',
    ...patch,
  }) as ActivityView;

const played = (patch: Partial<HistoryItem>): HistoryItem =>
  ({
    activityId: 'h1',
    type: 'ASSIGNMENT',
    title: 'Ôn giữa kỳ CSC10001',
    className: 'CSC10001 · Nhóm 1',
    correctCount: 7,
    questionCount: 10,
    score: 700,
    rank: null,
    participantTotal: null,
    finishedAt: '2026-12-20T01:00:00.000Z',
    ...patch,
  }) as HistoryItem;

let hosted: ActivityView[];
let history: HistoryItem[];
let mine: MyAssignmentView[];

beforeEach(() => {
  act(() => useLocale.setState({ locale: 'vi' }));
  phone = false;
  search = '';
  hosted = [];
  history = [];
  mine = [];
  apiMock.mockReset();
  apiMock.mockImplementation(
    async (
      path: string,
      opts?: { query?: { type?: string; page?: number; pageSize?: number } },
    ) => {
      const { type, page = 1, pageSize = 20 } = opts?.query ?? {};
      const cut = <T,>(rows: T[]) => ({
        data: rows.slice((page - 1) * pageSize, page * pageSize),
        meta: { total: rows.length, page, pageSize },
      });
      if (path === '/activities')
        return cut(hosted.filter((a) => !type || a.type === type));
      if (path === '/me/history') return cut(history);
      if (path === '/me/assignments') return mine;
      throw new Error(`không có ${path}`);
    },
  );
});

const cells = (name: RegExp) =>
  within(screen.getByRole('row', { name }))
    .getAllByRole('cell')
    .map((c) => c.textContent);
const link = (name: string) =>
  screen.getByRole('link', { name }).getAttribute('href');

describe('Tôi tổ chức', () => {
  it('mỗi dòng có hình thức, số người, và nút theo trạng thái', async () => {
    hosted = [
      activity({ id: 'live-on', title: 'Live tuần 5', status: 'RUNNING' }),
      activity({
        id: 'asg-open',
        type: 'ASSIGNMENT',
        title: 'Còn mở',
        status: 'OPEN',
        className: 'CSC10001 · Nhóm 1',
        participantCount: 11,
        recipientCount: 18,
      }),
      activity({ id: 'live-done', title: 'Đã xong' }),
    ];
    render(<Activities />);
    await screen.findByText('Live tuần 5');
    expect(cells(/Live tuần 5/).slice(1, 4)).toEqual([
      'Trực tiếp, phòng mở',
      expect.stringMatching(/\S/),
      '9 người',
    ]);
    expect(cells(/Còn mở/)[1]).toBe('Giao bài, CSC10001 · Nhóm 1');
    expect(cells(/Còn mở/)[3]).toBe('11/18 đã nộp');
    expect(link('Vào phòng: Live tuần 5')).toBe('/host/live-on');
    expect(link('Theo dõi: Còn mở')).toBe('/teacher/assignments/asg-open');
    expect(link('Xem báo cáo: Đã xong')).toBe('/activities/live-done/report');
  });

  it('chưa có gì: hướng dẫn sang trang Quiz, không có bộ lọc', async () => {
    render(<Activities />);
    await screen.findByText('Bạn chưa tổ chức hoạt động nào');
    expect(link('Đến trang Quiz')).toBe('/quizzes');
    expect(screen.queryByRole('button', { name: 'Trực tiếp' })).toBeNull();
  });

  it('lọc ra rỗng thì giữ bộ lọc để đổi lại', async () => {
    hosted = [activity({})];
    render(<Activities />);
    await screen.findByText('Mệnh đề và tập hợp');
    await userEvent.click(screen.getByRole('button', { name: 'Giao bài' }));
    await screen.findByText('Không có hoạt động nào thuộc hình thức này.');
    await userEvent.click(screen.getByRole('button', { name: 'Tất cả' }));
    expect(await screen.findByText('Mệnh đề và tập hợp')).toBeInTheDocument();
  });
});

describe('Tôi tham gia (?tab=joined, Lịch sử cũ)', () => {
  beforeEach(() => {
    search = 'tab=joined';
  });

  it('bài đã công bố, bài chờ công bố và live có kết quả, đích đúng', async () => {
    history = [
      played({}),
      played({
        activityId: 'h2',
        title: 'Bài chờ',
        correctCount: null,
        score: null,
      }),
      played({
        activityId: 'h3',
        type: 'LIVE',
        title: 'Live tuần 3',
        className: null,
        correctCount: 8,
        rank: 3,
        participantTotal: 12,
      }),
    ];
    render(<Activities />);
    await screen.findByText('Live tuần 3');
    expect(screen.getByRole('tab', { name: 'Tôi tham gia' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(cells(/Ôn giữa kỳ/)[3]).toBe('7/10 câu đúng');
    expect(cells(/Bài chờ/)[3]).toBe('Chờ công bố');
    expect(cells(/Live tuần 3/)[3]).toBe('8/10 câu đúng, hạng 3/12');
    expect(link('Xem kết quả: Ôn giữa kỳ CSC10001')).toBe(
      '/learn/assignments/h1/result',
    );
    expect(link('Mở: Bài chờ')).toBe('/learn/assignments/h2/result');
    expect(
      within(screen.getByRole('row', { name: /Live tuần 3/ })).queryByRole(
        'link',
      ),
    ).toBeNull();
    // Mục chưa mở thì chưa gọi.
    expect(apiMock.mock.calls.map(([p]) => p)).not.toContain('/activities');
  });

  it('bài đang làm dở: không báo chờ công bố, không có giờ hoàn thành, nút Làm tiếp', async () => {
    history = [
      played({
        activityId: 'h4',
        title: 'Bài dở',
        correctCount: null,
        score: null,
        finishedAt: null,
      }),
    ];
    mine = [
      {
        id: 'h4',
        status: 'OPEN',
        attemptStatus: 'IN_PROGRESS',
        openedAt: '2026-12-20T01:00:00.000Z',
      } as MyAssignmentView,
    ];
    render(<Activities />);
    await screen.findByText('Bài dở');
    expect(cells(/Bài dở/).slice(3, 5)).toEqual(['', '']);
    expect(link('Làm tiếp: Bài dở')).toBe('/learn/assignments/h4');
  });

  it('lịch sử dài hơn một trang máy chủ: tải hết, lọc và chia trang trên toàn bộ', async () => {
    history = [
      ...Array.from({ length: 120 }, (_, i) =>
        played({ activityId: `b${i}`, title: `Bài ${i}` }),
      ),
      played({ activityId: 'cuoi', type: 'LIVE', title: 'Live đầu tiên' }),
    ];
    render(<Activities />);
    expect(await screen.findByText('Trang 1/7')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Trực tiếp' }));
    expect(await screen.findByText('Live đầu tiên')).toBeInTheDocument();
    expect(screen.queryByText(/^Trang \d/)).toBeNull();
  });

  it('không tải được danh sách bài được giao thì vẫn hiện lịch sử', async () => {
    history = [played({})];
    const base = apiMock.getMockImplementation();
    apiMock.mockImplementation(async (path: string, opts: unknown) => {
      if (path === '/me/assignments') throw new Error('mất mạng');
      return base?.(path, opts);
    });
    render(<Activities />);
    expect(await screen.findByText('7/10 câu đúng')).toBeInTheDocument();
  });

  it('thiếu dòng bài được giao: lượt chưa nộp vẫn là đang làm, không ghi Đã nộp', async () => {
    history = [
      played({
        activityId: 'h5',
        title: 'Bài dở',
        correctCount: null,
        score: null,
        finishedAt: null,
      }),
    ];
    render(<Activities />);
    await screen.findByText('Bài dở');
    expect(cells(/Bài dở/)[2]).toMatch(/Đang làm/);
    expect(cells(/Bài dở/)[3]).toBe('');
    expect(link('Làm tiếp: Bài dở')).toBe('/learn/assignments/h5');
  });

  it('chưa có gì: dẫn về ô nhập mã PIN', async () => {
    render(<Activities />);
    await screen.findByText('Bạn chưa tham gia hoạt động nào');
    expect(screen.getByRole('link', { name: 'Nhập mã PIN' })).toBeTruthy();
  });
});

it('đổi tab ghi vào địa chỉ và giữ bộ lọc riêng của từng mục', async () => {
  hosted = [activity({})];
  history = [played({})];
  render(<Activities />);
  await screen.findByText('Mệnh đề và tập hợp');
  await userEvent.click(screen.getByRole('button', { name: 'Trực tiếp' }));
  await userEvent.click(screen.getByRole('tab', { name: 'Tôi tham gia' }));
  expect(await screen.findByText('Ôn giữa kỳ CSC10001')).toBeInTheDocument();
  expect(search).toBe('tab=joined');
  await userEvent.click(screen.getByRole('tab', { name: 'Tôi tổ chức' }));
  expect(search).toBe('');
  expect(
    await screen.findByRole('button', { name: 'Trực tiếp', pressed: true }),
  ).toBeInTheDocument();
});

it('điện thoại: cả dòng là liên kết, live đã tham gia thì không', async () => {
  phone = true;
  search = 'tab=joined';
  history = [
    played({}),
    played({ activityId: 'h3', type: 'LIVE', title: 'Live tuần 3' }),
  ];
  render(<Activities />);
  const row = (await screen.findByText('Ôn giữa kỳ CSC10001')).closest('a');
  expect(row).toHaveAttribute('href', '/learn/assignments/h1/result');
  expect(screen.getByText('Live tuần 3').closest('a')).toBeNull();
  expect(screen.queryByRole('table')).toBeNull();
});
