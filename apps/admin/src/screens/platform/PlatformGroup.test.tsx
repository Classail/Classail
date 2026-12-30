import type { ReactNode } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
  ClassReportQueueItem,
  PlatformClassView,
} from '@classail/contracts';
import { ApiError } from '@classail/web-core/api';
import PlatformGroup from './PlatformGroup';
import PlatformQueues from './PlatformQueues';

// Nhóm bị báo cáo (X-03 đến X-06): RB-148, AC-84.
const apiMock = jest.fn();
let group: PlatformClassView;
let queue: { open: ClassReportQueueItem[]; hidden: ClassReportQueueItem[] };
let ready: { queue: boolean; posts: boolean };

jest.mock('@classail/web-core/api', () => ({
  ...jest.requireActual('@classail/web-core/api'),
  api: (...a: unknown[]) => apiMock(...a),
}));
jest.mock('@classail/web-core/router', () => ({
  Link: ({
    to,
    children,
    ...rest
  }: {
    to: string;
    children: ReactNode;
    'aria-label'?: string;
  }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
  useNavigate: () => jest.fn(),
  useParams: () => ({ groupId: 'g1' }),
}));
jest.mock('../../components/AdminShell', () => ({
  AdminShell: ({ title, children }: { title: string; children: ReactNode }) => (
    <main>
      <h1>{title}</h1>
      {children}
    </main>
  ),
}));

const at = '2026-12-26T02:00:00.000Z';
const page = (data: unknown[]) => ({
  data,
  meta: { page: 1, pageSize: 100, total: data.length },
});
const item = (over: Partial<ClassReportQueueItem>): ClassReportQueueItem => ({
  classId: 'g1',
  className: 'Trao đổi tài liệu CSC10004',
  ownerName: 'Đinh Quốc Việt',
  privacy: 'PUBLIC',
  memberCount: 64,
  hiddenAt: null,
  hiddenReason: null,
  openReports: 3,
  reasons: { COPYRIGHT: 2, OTHER: 1 },
  lastReportedAt: at,
  ...over,
});

beforeEach(() => {
  ready = { queue: true, posts: true };
  queue = { open: [item({})], hidden: [] };
  group = {
    id: 'g1',
    name: 'Trao đổi tài liệu CSC10004',
    description: 'Chia sẻ tài liệu.',
    kind: 'CLASS',
    privacy: 'PUBLIC',
    ownerName: 'Đinh Quốc Việt',
    memberCount: 64,
    createdAt: at,
    hiddenAt: null,
    hiddenReason: null,
    reports: [
      {
        reason: 'COPYRIGHT',
        note: 'Bài 20/12',
        createdAt: at,
        resolved: false,
      },
      { reason: 'OTHER', note: '', createdAt: at, resolved: false },
    ],
    decisions: [],
  };
  apiMock.mockReset();
  apiMock.mockImplementation(
    async (
      path: string,
      opts?: { query?: { hidden?: boolean }; body?: { reason: string } },
    ) => {
      const missing = new ApiError(404, 'NOT_FOUND', 'Không có đường dẫn này');
      if (path === '/platform-admin/class-report-queue') {
        if (!ready.queue) throw missing;
        return page(opts?.query?.hidden ? queue.hidden : queue.open);
      }
      if (path.endsWith('-queue')) return page([]);
      if (path.endsWith('/posts')) {
        if (!ready.posts) throw missing;
        return page([
          {
            id: 'p1',
            kind: 'ASSIGNMENT',
            author: null,
            text: null,
            createdAt: at,
            editedAt: null,
            assignment: {
              id: 'a1',
              title: 'Danh sách liên kết',
              status: 'CLOSED',
              questionCount: 10,
              timeLimitMinutes: null,
              closedAt: at,
              submittedCount: 5,
            },
            live: null,
          },
        ]);
      }
      const resolved = group.reports.map((r) => ({ ...r, resolved: true }));
      if (path.endsWith('/hide'))
        group = {
          ...group,
          hiddenAt: at,
          hiddenReason: opts?.body?.reason ?? '',
          reports: resolved,
          decisions: [
            { action: 'HIDE', decidedByName: 'Nguyễn Thu Hà', decidedAt: at },
          ],
        };
      if (path.endsWith('/unhide'))
        group = { ...group, hiddenAt: null, hiddenReason: null };
      if (path.endsWith('/dismiss')) group = { ...group, reports: resolved };
      return group;
    },
  );
});

describe('Hàng báo cáo nhóm', () => {
  it('nhóm chưa xử lý có lý do và số báo cáo; nhóm đang bị ẩn ở bộ lọc riêng', async () => {
    queue.hidden = [
      item({
        classId: 'g2',
        className: 'Luyện đề tổng hợp',
        hiddenAt: at,
        hiddenReason: 'Quảng cáo.',
        openReports: 0,
        reasons: {},
      }),
    ];
    const user = userEvent.setup();
    render(<PlatformQueues />);
    await user.click(
      await screen.findByRole('tab', { name: 'Nhóm bị báo cáo (1)' }),
    );
    expect(screen.getByText('Vi phạm bản quyền, 2')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Xem nhóm Trao đổi tài liệu CSC10004' }),
    ).toHaveAttribute('href', '/platform/groups/g1');
    await user.click(screen.getByRole('button', { name: 'Đang bị ẩn, 1' }));
    expect(screen.getByText('Quảng cáo.')).toBeInTheDocument();
    expect(screen.queryByText('Trao đổi tài liệu CSC10004')).toBeNull();
  });

  it('máy chủ chưa có báo cáo nhóm: hai hàng chờ quiz vẫn dùng được', async () => {
    ready.queue = false;
    render(<PlatformQueues />);
    expect(await screen.findAllByRole('tab')).toHaveLength(2);
  });
});

describe('Xem nhóm bị báo cáo', () => {
  it('ẩn nhóm bắt buộc có lý do; xong thì thấy lý do, lịch sử và nút bỏ ẩn', async () => {
    const user = userEvent.setup();
    render(<PlatformGroup />);
    await user.click(await screen.findByRole('button', { name: 'Ẩn nhóm' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Ẩn nhóm này?' }));
    await user.click(dialog.getByRole('button', { name: 'Ẩn nhóm' }));
    expect(
      dialog.getByText('Ghi lý do để chủ nhóm biết cần sửa gì.'),
    ).toBeInTheDocument();
    await user.type(
      dialog.getByLabelText('Lý do gửi chủ nhóm'),
      ' Gỡ bài 20/12. ',
    );
    await user.click(dialog.getByRole('button', { name: 'Ẩn nhóm' }));
    expect(
      await screen.findByText('Lý do đã gửi chủ nhóm: Gỡ bài 20/12.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Báo cáo đã xử lý, 2')).toBeInTheDocument();
    expect(screen.getByText('Đã ẩn nhóm')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Bỏ ẩn nhóm' }));
    expect(
      await screen.findByRole('button', { name: 'Ẩn nhóm' }),
    ).toBeInTheDocument();
  });

  it('bỏ qua báo cáo: đóng hết, không còn nút bỏ qua', async () => {
    const user = userEvent.setup();
    render(<PlatformGroup />);
    await user.click(
      await screen.findByRole('button', { name: 'Bỏ qua báo cáo' }),
    );
    expect(await screen.findByText('Báo cáo đã xử lý, 2')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Bỏ qua báo cáo' })).toBeNull();
  });

  it('bảng tin chỉ đọc; máy chủ chưa có bảng tin thì không hiện mục', async () => {
    const { unmount } = render(<PlatformGroup />);
    expect(await screen.findByText('Danh sách liên kết')).toBeInTheDocument();
    expect(screen.getByText('Tài khoản đã xoá')).toBeInTheDocument();
    unmount();
    ready.posts = false;
    render(<PlatformGroup />);
    await screen.findByRole('heading', { name: 'Quyết định' });
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Bảng tin' })).toBeNull(),
    );
  });
});
