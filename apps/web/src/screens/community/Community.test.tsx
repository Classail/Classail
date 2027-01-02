import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
  PublicClassDetail,
  PublicClassSummary,
} from '@classail/contracts';
import { ApiError } from '@classail/web-core/api';
import Community from './Community';
import CommunityGroup from './CommunityGroup';

// Cộng đồng hiện nhóm (NH-02) và trang giới thiệu nhóm (NH-04 đến NH-06): RB-144, RB-145, AC-80, AC-81.
const apiMock = jest.fn();
const nav = jest.fn();
let me: { id: string; name: string; modes: string[] } | null;
let params: URLSearchParams;
let groups: PublicClassSummary[];
let detail: PublicClassDetail | null;
let joinResult: () => unknown;

jest.mock('@classail/web-core/router', () => ({
  Link: ({
    to,
    ...rest
  }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) => (
    <a href={to} {...rest} />
  ),
  useNavigate: () => nav,
  useParams: () => ({ classId: 'g1' }),
  useSearchParams: () => [params, jest.fn()],
}));
jest.mock('@classail/web-core/session', () => {
  const state = () => ({
    me,
    status: me ? 'ready' : 'anonymous',
    load: jest.fn(),
  });
  return {
    initials: (name: string) => name[0],
    isAdminAccount: (x: typeof me) => x?.modes[0] === 'admin',
    useMe: () => me,
    useSession: Object.assign(
      (pick: (s: ReturnType<typeof state>) => unknown) => pick(state()),
      { getState: state, setState: jest.fn() },
    ),
  };
});
jest.mock('../../lib/useIsMobile', () => ({ useIsMobile: () => false }));
jest.mock('../../lib/plan', () => ({ refreshPlan: jest.fn() }));
jest.mock('../common/PublicQuizzes', () => ({
  PublicQuizzesPage: () => <p>danh sách quiz công khai</p>,
}));
jest.mock('../../shells', () => ({
  PageShell: ({
    heading,
    actions,
    children,
  }: {
    heading?: ReactNode;
    actions?: ReactNode;
    children: ReactNode;
  }) => (
    <main>
      {heading}
      <div role="group" aria-label="đầu trang">
        {actions}
      </div>
      {children}
    </main>
  ),
}));
jest.mock('@classail/web-core/api', () => ({
  ...jest.requireActual('@classail/web-core/api'),
  api: (...a: unknown[]) => apiMock(...a),
}));

const viewer = {
  role: null,
  pendingSince: null,
  retryAt: null,
  reportedAt: null,
};
const group = (over: Partial<PublicClassSummary> = {}): PublicClassSummary => ({
  id: 'g1',
  name: 'Ôn thi Cấu trúc dữ liệu',
  description: 'Mỗi tuần một bài.',
  kind: 'CLASS',
  privacy: 'PUBLIC',
  ownerName: 'Nguyễn Thu Hà',
  memberCount: 214,
  viewer,
  ...over,
});

beforeEach(() => {
  me = { id: 'acc-1', name: 'Trần Minh Anh', modes: ['teacher', 'learner'] };
  params = new URLSearchParams();
  groups = [];
  detail = null;
  joinResult = () => ({
    outcome: 'JOINED',
    viewer: { ...viewer, role: 'MEMBER' },
  });
  nav.mockReset();
  apiMock.mockReset();
  apiMock.mockImplementation(
    async (path: string, opts?: { method?: string }) => {
      if (path === '/public-classes')
        return {
          data: groups,
          meta: { page: 1, pageSize: 24, total: groups.length },
        };
      if (path === '/public-classes/g1/join')
        return opts?.method === 'DELETE' ? undefined : joinResult();
      if (path === '/public-classes/g1/assignments')
        return {
          data: [
            {
              id: 'a1',
              title: 'Bảng băm',
              status: 'CLOSED',
              questionCount: 12,
              timeLimitMinutes: 20,
              submittedCount: 186,
              openedAt: '2026-12-15T02:00:00.000Z',
              closedAt: '2026-12-19T02:00:00.000Z',
            },
          ],
          meta: { page: 1, pageSize: 24, total: 1 },
        };
      if (path === '/public-classes/g1/reports')
        return { reportedAt: '2026-12-29T02:00:00.000Z' };
      if (path === '/public-classes/g1' && detail) return detail;
      throw new ApiError(404, 'CLASS_NOT_FOUND', 'Không có nhóm này');
    },
  );
});

const card = async (name: string) =>
  within(
    (await screen.findByRole('heading', { name })).closest(
      'article',
    ) as HTMLElement,
  );

describe('Cộng đồng', () => {
  it('mỗi nhóm có đúng một việc làm được theo quan hệ của người xem', async () => {
    groups = [
      group({ id: 'a', name: 'Công khai' }),
      group({ id: 'b', name: 'Riêng tư', privacy: 'PRIVATE' }),
      group({
        id: 'c',
        name: 'Đang chờ',
        privacy: 'PRIVATE',
        viewer: { ...viewer, pendingSince: '2026-12-28T07:05:00.000Z' },
      }),
      group({
        id: 'd',
        name: 'Của mình',
        viewer: { ...viewer, role: 'OWNER' },
      }),
      group({
        id: 'e',
        name: 'Vừa bị từ chối',
        privacy: 'PRIVATE',
        viewer: {
          ...viewer,
          retryAt: new Date(Date.now() + 3_600_000).toISOString(),
        },
      }),
    ];
    render(<Community />);
    expect(
      (await card('Công khai')).getByRole('button', {
        name: 'Tham gia: Công khai',
      }),
    ).toBeInTheDocument();
    expect(
      (await card('Riêng tư')).getByRole('button', {
        name: 'Xin vào: Riêng tư',
      }),
    ).toBeInTheDocument();
    const pending = await card('Đang chờ');
    expect(pending.getByText('Chờ duyệt')).toBeInTheDocument();
    expect(pending.queryByRole('button')).toBeNull();
    expect(
      (await card('Của mình')).getByRole('link', { name: /^Mở nhóm/ }),
    ).toHaveAttribute('href', '/groups/d');
    const refused = await card('Vừa bị từ chối');
    expect(refused.getByText(/^Xin lại được từ/)).toBeInTheDocument();
    expect(refused.queryByRole('button')).toBeNull();
  });

  it('Tham gia nhóm Công khai: vào ngay rồi mở nhóm (AC-80)', async () => {
    groups = [group()];
    render(<Community />);
    await userEvent.click(
      await screen.findByRole('button', { name: /^Tham gia/ }),
    );
    expect(apiMock).toHaveBeenCalledWith('/public-classes/g1/join', {
      method: 'POST',
      body: {},
    });
    expect(nav).toHaveBeenCalledWith('/groups/g1');
  });

  it('Xin vào nhóm Riêng tư kèm lời nhắn, thẻ chuyển sang Chờ duyệt (AC-81)', async () => {
    groups = [group({ privacy: 'PRIVATE' })];
    joinResult = () => ({
      outcome: 'PENDING',
      viewer: { ...viewer, pendingSince: '2026-12-29T07:05:00.000Z' },
    });
    render(<Community />);
    await userEvent.click(
      await screen.findByRole('button', { name: /^Xin vào/ }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    await userEvent.type(dialog.getByLabelText(/^Lời nhắn/), ' MSSV 23120001 ');
    await userEvent.click(dialog.getByRole('button', { name: 'Gửi yêu cầu' }));
    expect(await screen.findByText('Chờ duyệt')).toBeInTheDocument();
    expect(apiMock).toHaveBeenCalledWith('/public-classes/g1/join', {
      method: 'POST',
      body: { message: 'MSSV 23120001' },
    });
    expect(nav).not.toHaveBeenCalled();
  });

  it('nhóm vừa đổi sang Riêng tư: bấm Tham gia thì thành chờ duyệt, không mở nhóm', async () => {
    groups = [group()];
    joinResult = () => ({
      outcome: 'PENDING',
      viewer: { ...viewer, pendingSince: '2026-12-29T07:05:00.000Z' },
    });
    render(<Community />);
    await userEvent.click(
      await screen.findByRole('button', { name: /^Tham gia/ }),
    );
    expect(await screen.findByText('Chờ duyệt')).toBeInTheDocument();
    expect(nav).not.toHaveBeenCalled();
  });

  it('khách bấm vào nhóm thì đăng nhập rồi quay lại đúng nhóm (AC-81)', async () => {
    me = null;
    groups = [group({ privacy: 'PRIVATE' })];
    render(<Community />);
    expect(
      await screen.findByRole('link', { name: /^Xin vào/ }),
    ).toHaveAttribute('href', '/login?returnTo=%2Fexplore%2Fg1');
  });

  it('tài khoản quản trị tổ chức xem được nhưng không vào nhóm (RB-43)', async () => {
    me = { id: 'acc-2', name: 'Quản trị', modes: ['admin'] };
    groups = [group()];
    render(<Community />);
    await screen.findByRole('heading', { name: 'Ôn thi Cấu trúc dữ liệu' });
    expect(screen.queryByRole('button', { name: /^Tham gia/ })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Tạo nhóm' })).toBeNull();
  });

  it('lọc theo loại nhóm gửi `privacy`; không có kết quả thì gợi ý cách khác', async () => {
    render(<Community />);
    await screen.findByText('Chưa có nhóm nào trong Cộng đồng');
    await userEvent.click(screen.getByRole('radio', { name: 'Riêng tư' }));
    expect(
      await screen.findByText('Không thấy nhóm phù hợp'),
    ).toBeInTheDocument();
    expect(apiMock).toHaveBeenLastCalledWith('/public-classes', {
      query: expect.objectContaining({ privacy: 'PRIVATE', page: 1 }),
    });
  });

  it('máy chủ chưa có danh sách nhóm: giữ danh sách quiz như trước', async () => {
    apiMock.mockRejectedValue(new ApiError(404, 'NOT_FOUND', 'Không tìm thấy'));
    render(<Community />);
    expect(
      await screen.findByText('danh sách quiz công khai'),
    ).toBeInTheDocument();
  });
});

describe('Trang giới thiệu nhóm', () => {
  it('Riêng tư: chỉ phần giới thiệu và cách vào, không gọi danh sách bài', async () => {
    detail = { ...group({ privacy: 'PRIVATE' }), staff: null };
    render(<CommunityGroup />);
    expect(
      await screen.findByRole('heading', { level: 1, name: detail.name }),
    ).toBeInTheDocument();
    expect(screen.getByText('Mỗi tuần một bài.')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /^Xin vào nhóm/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('region', { name: 'Nội dung chỉ dành cho thành viên' }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: 'Chủ nhóm' })).getByText(
        'Nguyễn Thu Hà',
      ),
    ).toBeInTheDocument();
    expect(apiMock).not.toHaveBeenCalledWith(
      '/public-classes/g1/assignments',
      expect.anything(),
    );
  });

  it('Đang chờ duyệt: huỷ yêu cầu thì xin lại được', async () => {
    detail = {
      ...group({
        privacy: 'PRIVATE',
        viewer: { ...viewer, pendingSince: '2026-12-28T07:05:00.000Z' },
      }),
      staff: null,
    };
    render(<CommunityGroup />);
    expect(await screen.findByText(/^Đã gửi yêu cầu/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Huỷ yêu cầu' }));
    expect(
      await screen.findByRole('button', { name: /^Xin vào nhóm/ }),
    ).toBeInTheDocument();
    expect(apiMock).toHaveBeenCalledWith('/public-classes/g1/join', {
      method: 'DELETE',
    });
  });

  it('Công khai: thấy bài và người quản lý', async () => {
    detail = {
      ...group(),
      staff: [
        { name: 'Nguyễn Thu Hà', role: 'OWNER', avatar: null },
        { name: 'Phạm Gia Huy', role: 'ADMIN', avatar: null },
      ],
    };
    render(<CommunityGroup />);
    const row = (await screen.findByText('Bảng băm')).closest('li');
    expect(row).toHaveTextContent(
      '12 câu, 20 phút, 186 người đã làm, đóng 19/12/2026',
    );
    const staff = within(screen.getByRole('region', { name: 'Người quản lý' }));
    expect(staff.getByText('Phạm Gia Huy')).toBeInTheDocument();
    expect(staff.getByText('Admin')).toBeInTheDocument();
  });

  it('Bảng tin mở đầu tiên khi máy chủ đã có: đọc được, muốn làm bài thì vào nhóm (NH-06)', async () => {
    detail = { ...group(), staff: [] };
    const answer = apiMock.getMockImplementation();
    const base = {
      author: { name: 'Nguyễn Thu Hà', role: 'OWNER', avatar: null },
      text: null,
      createdAt: '2026-12-21T01:10:00.000Z',
      editedAt: null,
      live: null,
    };
    const bai = {
      id: 'a1',
      title: 'Va chạm và băm lại',
      status: 'OPEN',
      questionCount: 12,
      timeLimitMinutes: 20,
      closedAt: null,
      submittedCount: 5,
    };
    apiMock.mockImplementation(async (path, opts) =>
      path === '/public-classes/g1/posts'
        ? {
            data: [
              {
                ...base,
                id: 'p1',
                kind: 'ASSIGNMENT',
                text: 'Tuần này ôn bảng băm.',
                assignment: bai,
              },
              {
                ...base,
                id: 'p2',
                kind: 'RESULT',
                assignment: {
                  ...bai,
                  id: 'a0',
                  title: 'Cây',
                  status: 'CLOSED',
                  // Năm cũ cố định: ngày luôn hiện kèm năm, không phụ thuộc ngày chạy test.
                  closedAt: '2025-12-19T02:00:00.000Z',
                  submittedCount: 186,
                },
              },
            ],
            meta: { page: 1, pageSize: 24, total: 2 },
          }
        : answer?.(path, opts),
    );
    const user = userEvent.setup();
    render(<CommunityGroup />);
    expect(await screen.findByText('12 câu, 20 phút')).toBeInTheDocument();
    expect(
      screen.getByText('186 người đã làm, đóng 19/12/2025'),
    ).toBeInTheDocument();
    const join = screen.getAllByRole('button', { name: /^Vào nhóm để làm/ });
    expect(join).toHaveLength(1);
    await user.click(join[0]);
    expect(
      await screen.findAllByRole('button', { name: /^Vào nhóm/ }),
    ).toBeTruthy();
    expect(nav).toHaveBeenCalledWith('/groups/g1');
  });

  it('nhóm bị ẩn hay không tồn tại đều báo như nhau (RB-148)', async () => {
    render(<CommunityGroup />);
    expect(await screen.findByText('Không có nhóm này')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Tìm nhóm khác' }),
    ).toBeInTheDocument();
  });

  it('báo cáo nhóm một lần: chọn lý do, gửi, rồi chỉ còn "Đã báo cáo" (NH-27, NH-28)', async () => {
    detail = { ...group({ privacy: 'PRIVATE' }), staff: null };
    const user = userEvent.setup();
    render(<CommunityGroup />);
    await user.click(
      await screen.findByRole('button', { name: 'Báo cáo nhóm' }),
    );
    const dialog = within(screen.getByRole('dialog', { name: 'Báo cáo nhóm' }));
    await user.click(dialog.getByRole('button', { name: 'Gửi báo cáo' }));
    expect(dialog.getByRole('alert')).toHaveTextContent('Chọn một lý do.');
    await user.click(dialog.getByRole('radio', { name: 'Vi phạm bản quyền' }));
    await user.type(
      dialog.getByLabelText('Ghi chú (không bắt buộc)'),
      ' Bài 20/12 ',
    );
    await user.click(dialog.getByRole('button', { name: 'Gửi báo cáo' }));
    expect(await screen.findByText('Đã báo cáo nhóm này')).toBeInTheDocument();
    expect(apiMock).toHaveBeenCalledWith('/public-classes/g1/reports', {
      method: 'POST',
      body: { reason: 'COPYRIGHT', note: 'Bài 20/12' },
    });
    expect(screen.queryByRole('button', { name: 'Báo cáo nhóm' })).toBeNull();
  });

  it('khách và Chủ nhóm không có nút báo cáo (RB-148)', async () => {
    detail = {
      ...group({ viewer: { ...viewer, role: 'OWNER' } }),
      staff: [],
    };
    const { unmount } = render(<CommunityGroup />);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('button', { name: 'Báo cáo nhóm' })).toBeNull();
    unmount();
    me = null;
    detail = { ...group(), staff: [] };
    render(<CommunityGroup />);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('button', { name: 'Báo cáo nhóm' })).toBeNull();
  });
});
