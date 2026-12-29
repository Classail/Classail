import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
  ActivityView,
  ClassDetail,
  ClassGradebook,
  ClassJoinRequestView,
  ClassMemberView,
  MyAssignmentView,
} from '@classail/contracts';
import { ApiError } from '@classail/web-core/api';
import { usePlanDialog } from '../../lib/plan';
import { useSettingsDialog } from '../../lib/settingsDialog';
import { plan } from '../../test/plan';
import Group from './Group';

/** Trang một nhóm (RB-149): cùng địa chỉ, tab và nút khác theo vai trò. */
const ID = 'class-1';
let server: ClassDetail | null;
let roster: ClassMemberView[];
let activities: ActivityView[];
let mine: MyAssignmentView[];
let joined: unknown[];
let me: {
  id: string;
  name: string;
  email: string;
  plan: ReturnType<typeof plan>;
};
let search: URLSearchParams;
/** Nhóm có trang giới thiệu cho người ngoài. */
let introduced: boolean;
let requests: ClassJoinRequestView[];
const apiMock = jest.fn();
const nav = jest.fn();

jest.mock('@classail/web-core/router', () => {
  const { useReducer } = jest.requireActual('react');
  return {
    Link: ({
      to,
      ...rest
    }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) => (
      <a href={to} {...rest} />
    ),
    Navigate: ({ to }: { to: string }) => <p>chuyển sang {to}</p>,
    useNavigate: () => nav,
    useParams: () => ({ classId: 'class-1' }),
    useSearchParams: () => {
      const [, redraw] = useReducer((x: number) => x + 1, 0);
      return [
        search,
        (next: Record<string, string>) => {
          search = new URLSearchParams(next);
          redraw();
        },
      ];
    },
  };
});
jest.mock('@classail/web-core/session', () => ({
  initials: (name: string) => name[0],
  useMe: () => me,
  useSession: { getState: () => ({ me }), setState: jest.fn() },
}));
// jsdom không có matchMedia.
jest.mock('../../lib/useIsMobile', () => ({ useIsMobile: () => false }));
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
      {actions}
      {children}
    </main>
  ),
}));
jest.mock('@classail/web-core/api', () => ({
  ...jest.requireActual('@classail/web-core/api'),
  api: (...a: unknown[]) => apiMock(...a),
}));
/** Hộp thoại nhập thật đọc tệp CSV; ở đây chỉ cần nó báo nhập xong như sau khi máy chủ trả 200. */
jest.mock('../teacher/ImportStudentsDialog', () => ({
  ImportStudentsDialog: ({
    onSuccess,
    onClose,
  }: {
    onSuccess: () => void;
    onClose: () => void;
  }) => (
    <button
      type="button"
      onClick={() => {
        roster = [student('s1', 'Nguyễn Đạt'), student('s2', 'Trần Bình')];
        onSuccess();
        onClose();
      }}
    >
      nhập xong
    </button>
  ),
}));

const student = (
  accountId: string,
  name: string,
  over: Partial<ClassMemberView> = {},
): ClassMemberView => ({
  accountId,
  name,
  email: `${accountId}@student.hcmus.edu.vn`,
  studentId: `2312000${accountId.slice(1)}`,
  status: 'JOINED',
  joinedAt: '2026-12-02T10:00:00.000Z',
  ...over,
});
const gradebook = (): ClassGradebook => ({
  classId: ID,
  className: 'CSC10004 · Nhóm 2',
  columns: [],
  rows: roster.map((m) => ({
    accountId: m.accountId,
    studentId: m.studentId ?? null,
    name: m.name,
    activated: true,
    left: false,
    cells: [],
    average10: null,
  })),
});
const activity = (over: Partial<ActivityView>): ActivityView => ({
  id: 'a1',
  type: 'ASSIGNMENT',
  title: 'Con trỏ',
  className: 'CSC10004 · Nhóm 2',
  status: 'OPEN',
  advanceMode: null,
  participantCount: 9,
  recipientCount: 31,
  createdAt: '2026-12-15T02:40:00.000Z',
  endedAt: null,
  ...over,
});
const task = (over: Partial<MyAssignmentView>): MyAssignmentView => ({
  id: 'b1',
  title: 'Bảng băm',
  classId: ID,
  className: 'CSC10004 · Nhóm 2',
  status: 'OPEN',
  questionCount: 10,
  attemptId: null,
  attemptStatus: null,
  answeredCount: 0,
  correctCount: null,
  openedAt: '2026-12-20T02:00:00.000Z',
  ...over,
});
const listOf = (data: unknown[]) => ({
  data,
  meta: { page: 1, pageSize: 20, total: data.length },
});

let account = 0;
beforeEach(() => {
  server = {
    id: ID,
    orgId: 'space-1',
    orgName: null,
    name: 'CSC10004 · Nhóm 2',
    code: 'T6WX3N',
    archived: false,
    memberCount: 0,
    createdAt: '2026-12-10T10:00:00.000Z',
    liveForm: null,
  };
  roster = [];
  activities = [];
  mine = [];
  joined = [];
  me = {
    // Tài khoản mới mỗi test để không dùng lại dữ liệu đã nhớ.
    id: `acc-${++account}`,
    name: 'Trần Minh Anh',
    email: 'anh.tm@hcmus.edu.vn',
    plan: plan('FREE'),
  };
  introduced = false;
  requests = [];
  search = new URLSearchParams();
  usePlanDialog.setState({ feature: null });
  nav.mockReset();
  apiMock.mockReset();
  apiMock.mockImplementation(
    async (
      path: string,
      opts?: {
        method?: string;
        body?: Partial<ClassDetail> & { role?: ClassMemberView['role'] };
        query?: Record<string, string>;
      },
    ) => {
      if (path === '/me/classes') return joined;
      if (path === `/me/classes/${ID}`) return undefined;
      if (path === '/me/assignments') return mine;
      if (path === '/me/grades')
        return {
          classes: [
            {
              classId: ID,
              className: 'CSC10004 · Nhóm 2',
              subjectCode: null,
              columns: [
                {
                  activityId: 'live-1',
                  type: 'LIVE',
                  title: 'Tổng hợp',
                  publishedAt: '2026-12-10T10:00:00.000Z',
                  questionCount: 10,
                },
                {
                  activityId: 'b2',
                  type: 'ASSIGNMENT',
                  title: 'Cây AVL',
                  publishedAt: '2026-12-12T10:00:00.000Z',
                  questionCount: 10,
                },
                {
                  // Đóng trước khi vào nhóm: không được giao, không có điểm.
                  activityId: 'b0',
                  type: 'ASSIGNMENT',
                  title: 'Bài giao trước khi vào nhóm',
                  publishedAt: '2026-12-01T10:00:00.000Z',
                  questionCount: 10,
                },
              ],
              cells: [
                null,
                { correctCount: 8, score: 800, grade10: 8.5 },
                null,
              ],
              average10: 8.5,
            },
          ],
        };
      if (path === '/quizzes')
        return listOf([{ id: 'quiz-1', title: 'Con trỏ', questionCount: 12 }]);
      if (path === `/public-classes/${ID}`) {
        if (introduced) return { id: ID };
        throw new ApiError(404, 'CLASS_NOT_FOUND', 'Không có nhóm này');
      }
      if (!server) throw new ApiError(403, 'NOT_OWNER', 'Không có quyền');
      if (path === '/activities')
        return listOf(
          activities.filter(
            (a) => !opts?.query?.type || a.type === opts.query.type,
          ),
        );
      if (path === `/classes/${ID}/join-requests`) return listOf(requests);
      if (path === `/classes/${ID}/join-requests/approve-all`) {
        requests = requests.slice(2);
        server = { ...server, pendingRequestCount: requests.length };
        return { approvedCount: 2, remainingCount: requests.length };
      }
      if (path.startsWith(`/classes/${ID}/join-requests/`)) {
        requests = requests.filter((r) => !path.includes(r.id));
        server = { ...server, pendingRequestCount: requests.length };
        return undefined;
      }
      if (path === `/classes/${ID}/members`) return roster;
      if (path === `/classes/${ID}/gradebook`) return gradebook();
      if (opts?.method === 'PUT' && path.endsWith('/role')) {
        const accountId = path.split('/').at(-2);
        roster = roster.map((m) =>
          m.accountId === accountId ? { ...m, role: opts.body?.role } : m,
        );
        server = {
          ...server,
          adminCount: roster.filter((m) => m.role === 'ADMIN').length,
        };
        return roster.find((m) => m.accountId === accountId);
      }
      if (opts?.method === 'DELETE') {
        roster = roster.filter((m) => m.accountId !== path.split('/').pop());
        return undefined;
      }
      if (path === `/classes/${ID}` && opts?.method === 'PATCH')
        server = { ...server, ...opts.body };
      if (path === `/classes/${ID}/unarchive`)
        server = { ...server, archived: false };
      if (path === `/classes/${ID}/archive`)
        server = { ...server, archived: true };
      return { ...server, memberCount: roster.length };
    },
  );
});

const openTab = async (name: RegExp) =>
  userEvent.click(await screen.findByRole('tab', { name }));
const tabNames = async () => {
  await screen.findByRole('heading', { level: 1 });
  return screen.getAllByRole('tab').map((x) => x.textContent);
};

describe('Trang nhóm theo vai trò (RB-149)', () => {
  it('Chủ nhóm: Bài tập, Thành viên, Bảng điểm, Cài đặt; có Mở live và Giao bài', async () => {
    render(<Group />);
    expect(await tabNames()).toEqual([
      'Bài tập',
      'Thành viên',
      expect.stringMatching(/^Bảng điểm/),
      'Cài đặt',
    ]);
    expect(screen.getByText('Chủ nhóm')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mở live' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Rời nhóm' })).toBeNull();
  });

  it('Thành viên: chỉ Bài và điểm của mình, không gọi danh sách thành viên (RB-142)', async () => {
    server = null;
    joined = [
      {
        id: ID,
        name: 'CSC10004 · Nhóm 2',
        teacherName: 'Trần Minh Anh',
        memberCount: 30,
        archived: false,
      },
    ];
    mine = [
      task({ id: 'b2', title: 'Cây AVL', status: 'CLOSED', attemptId: 't2' }),
      task({
        id: 'b1',
        attemptId: 't1',
        attemptStatus: 'IN_PROGRESS',
        answeredCount: 3,
      }),
      task({ id: 'khac', title: 'Bài nhóm khác', classId: 'class-9' }),
    ];
    render(<Group />);
    expect(await tabNames()).toEqual(['Bài và điểm']);
    const rows = (await screen.findAllByRole('row')).slice(1);
    // Việc còn phải làm đứng trước, rồi tới phần đã công bố mới nhất.
    expect(rows.map((r) => r.querySelector('td')?.textContent)).toEqual([
      'Bảng băm',
      'Cây AVL',
      'Tổng hợp',
    ]);
    expect(rows[0]).toHaveTextContent('3/10');
    expect(within(rows[0]).getByRole('link')).toHaveTextContent('Làm tiếp');
    expect(rows[1]).toHaveTextContent('8,5');
    expect(rows[2]).toHaveTextContent('Không tham gia');
    expect(within(rows[2]).queryByRole('link')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Giao bài' })).toBeNull();
    expect(apiMock).not.toHaveBeenCalledWith(`/classes/${ID}/members`);
  });

  it('không ở trong nhóm: không lộ nhóm có tồn tại hay không (RB-19)', async () => {
    server = null;
    render(<Group />);
    expect(
      await screen.findByText('Bạn chưa ở trong nhóm này'),
    ).toBeInTheDocument();
  });

  it('không ở trong nhóm mà nhóm có trang giới thiệu: sang trang đó (RB-145)', async () => {
    server = null;
    introduced = true;
    render(<Group />);
    expect(
      await screen.findByText(`chuyển sang /explore/${ID}`),
    ).toBeInTheDocument();
  });

  it('mất mạng thì báo lỗi, không báo nhầm là chưa ở trong nhóm', async () => {
    apiMock.mockRejectedValue(new ApiError(0, 'NETWORK', 'Mất mạng'));
    render(<Group />);
    expect(await screen.findByText('Không tải được nhóm')).toBeInTheDocument();
  });

  it('`?tab=` mở thẳng tab; tab không có thì về tab đầu', async () => {
    search = new URLSearchParams('tab=settings');
    const { unmount } = render(<Group />);
    expect(
      await screen.findByRole('tab', { selected: true }),
    ).toHaveTextContent('Cài đặt');
    unmount();
    search = new URLSearchParams('tab=bang-tin');
    render(<Group />);
    expect(
      await screen.findByRole('tab', { selected: true }),
    ).toHaveTextContent('Bài tập');
  });
});

describe('Bài tập của nhóm', () => {
  it('live và bài giao chung một bảng, lọc được theo hình thức', async () => {
    activities = [
      activity({}),
      activity({
        id: 'l1',
        type: 'LIVE',
        title: 'Ôn mảng',
        status: 'ENDED',
        recipientCount: null,
        participantCount: 27,
      }),
    ];
    const user = userEvent.setup();
    render(<Group />);
    const row = async (name: RegExp) =>
      within(await screen.findByRole('row', { name }));
    const open = await row(/Con trỏ/);
    expect(open.getByText('9/31')).toBeInTheDocument();
    expect(open.getByRole('link', { name: 'Theo dõi' })).toHaveAttribute(
      'href',
      '/teacher/assignments/a1',
    );
    const live = await row(/Ôn mảng/);
    expect(live.getByText('27 người tham gia')).toBeInTheDocument();
    expect(live.getByRole('link', { name: 'Xem báo cáo' })).toBeInTheDocument();
    expect(apiMock).toHaveBeenCalledWith('/activities', {
      query: { classId: ID, page: 1, pageSize: 20 },
    });

    await user.click(screen.getByRole('button', { name: 'Trực tiếp' }));
    await waitFor(() =>
      expect(screen.queryByRole('row', { name: /Con trỏ/ })).toBeNull(),
    );
    expect(await screen.findByText('Ôn mảng')).toBeInTheDocument();
  });

  it.each([
    ['Giao bài', 'assign'],
    ['Mở live', 'live'],
  ])(
    '%s: chọn quiz rồi sang màn tổ chức với nhóm chọn sẵn',
    async (name, mode) => {
      activities = [activity({})];
      const user = userEvent.setup();
      render(<Group />);
      await screen.findByText('Con trỏ');
      const buttons = screen.getAllByRole('button', { name });
      await user.click(buttons[0]);
      const dialog = await screen.findByRole('dialog');
      await user.click(
        await within(dialog).findByRole('button', { name: /12 câu/ }),
      );
      expect(nav).toHaveBeenCalledWith(
        `/quizzes/quiz-1/host?mode=${mode}&class=${ID}`,
      );
    },
  );
});

describe('Thành viên của nhóm', () => {
  it('nhập danh sách xong thì danh sách và Bảng điểm cùng cập nhật, không cần rời trang', async () => {
    me.plan = plan('PRO');
    const user = userEvent.setup();
    render(<Group />);
    await openTab(/Bảng điểm/);
    expect(
      await screen.findByText('Lớp chưa có sinh viên'),
    ).toBeInTheDocument();
    await openTab(/Thành viên/);
    await user.click(
      await screen.findByRole('button', { name: 'Nhập danh sách' }),
    );
    await user.click(screen.getByRole('button', { name: 'nhập xong' }));
    expect(await screen.findByText('Nguyễn Đạt')).toBeInTheDocument();
    expect(await screen.findByText('2 thành viên')).toBeInTheDocument();
    await openTab(/Bảng điểm/);
    expect(
      await screen.findByText('Chưa có điểm đã công bố'),
    ).toBeInTheDocument();
  });

  it('loại một người qua menu của dòng', async () => {
    roster = [student('s1', 'Nguyễn Đạt'), student('s2', 'Trần Bình')];
    const user = userEvent.setup();
    render(<Group />);
    await openTab(/Thành viên/);
    await user.click(
      await screen.findByRole('button', { name: 'Thao tác với Nguyễn Đạt' }),
    );
    await user.click(
      await screen.findByRole('menuitem', { name: 'Loại khỏi nhóm' }),
    );
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Loại khỏi nhóm',
      }),
    );
    await waitFor(() =>
      expect(screen.queryByText('Nguyễn Đạt')).not.toBeInTheDocument(),
    );
    expect(screen.getByText('Trần Bình')).toBeInTheDocument();
    expect(apiMock).toHaveBeenCalledWith(`/classes/${ID}/members/s1`, {
      method: 'DELETE',
    });
  });

  it('tìm không cần gõ dấu; dòng Chủ nhóm không có menu', async () => {
    roster = [student('s1', 'Nguyễn Đạt'), student('s2', 'Trần Bình')];
    const user = userEvent.setup();
    render(<Group />);
    await openTab(/Thành viên/);
    await screen.findByText('Nguyễn Đạt');
    expect(
      within(screen.getByRole('row', { name: /Trần Minh Anh/ })).queryByRole(
        'button',
      ),
    ).toBeNull();
    await user.type(screen.getByRole('searchbox'), 'nguyen dat');
    expect(screen.getByText('Nguyễn Đạt')).toBeInTheDocument();
    expect(screen.queryByText('Trần Bình')).toBeNull();
  });
});

describe('Cài đặt nhóm', () => {
  it('đổi tên thì tiêu đề cập nhật', async () => {
    const user = userEvent.setup();
    render(<Group />);
    await openTab(/Cài đặt/);
    const input = await screen.findByLabelText('Tên nhóm');
    await user.clear(input);
    await user.type(input, 'CSC10004 · Nhóm 5');
    await user.click(screen.getByRole('button', { name: 'Lưu tên' }));
    expect(
      await screen.findByRole('heading', { name: 'CSC10004 · Nhóm 5' }),
    ).toBeInTheDocument();
  });

  it('tên trống thì báo dưới ô, không gọi máy chủ', async () => {
    const user = userEvent.setup();
    render(<Group />);
    await openTab(/Cài đặt/);
    await user.clear(await screen.findByLabelText('Tên nhóm'));
    await user.click(screen.getByRole('button', { name: 'Lưu tên' }));
    expect(screen.getByText(/^Nhập tên nhóm/)).toBeInTheDocument();
    expect(apiMock).not.toHaveBeenCalledWith(
      `/classes/${ID}`,
      expect.objectContaining({ method: 'PATCH' }),
    );
  });

  it('đổi tab không mất tên đang sửa dở', async () => {
    const user = userEvent.setup();
    render(<Group />);
    await openTab(/Cài đặt/);
    await user.type(await screen.findByLabelText('Tên nhóm'), ' mới');
    await openTab(/Thành viên/);
    await openTab(/Cài đặt/);
    expect(await screen.findByLabelText('Tên nhóm')).toHaveValue(
      'CSC10004 · Nhóm 2 mới',
    );
  });

  it('nhóm vừa được lưu trữ ở nơi khác: thao tác lỗi thì trang hiện đúng trạng thái mới', async () => {
    const user = userEvent.setup();
    render(<Group />);
    await openTab(/Cài đặt/);
    await user.type(await screen.findByLabelText('Tên nhóm'), ' mới');
    if (server) server = { ...server, archived: true };
    const answer = apiMock.getMockImplementation();
    apiMock.mockImplementation(async (path, opts) => {
      if (opts?.method === 'PATCH')
        throw new ApiError(409, 'CLASS_ARCHIVED', 'Nhóm đã lưu trữ');
      return answer?.(path, opts);
    });
    await user.click(screen.getByRole('button', { name: 'Lưu tên' }));
    expect(
      await screen.findByRole('button', { name: 'Mở lại nhóm' }),
    ).toBeInTheDocument();
  });

  it('lưu trữ rồi mở lại: nhóm lưu trữ không giao bài, không có Cài đặt', async () => {
    const user = userEvent.setup();
    render(<Group />);
    await openTab(/Cài đặt/);
    await user.click(
      await screen.findByRole('button', { name: 'Lưu trữ nhóm' }),
    );
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Lưu trữ nhóm',
      }),
    );
    const reopen = await screen.findByRole('button', { name: 'Mở lại nhóm' });
    expect(screen.queryByRole('button', { name: 'Mở live' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Cài đặt' })).toBeNull();
    await user.click(reopen);
    expect(
      await screen.findByRole('button', { name: 'Mở live' }),
    ).toBeInTheDocument();
  });
});

describe('Tính năng theo gói của Chủ nhóm (RB-134)', () => {
  it('gói Miễn phí: Bảng điểm, nhập danh sách, biểu mẫu live mở giới thiệu gói', async () => {
    const user = userEvent.setup();
    render(<Group />);
    await openTab(/Bảng điểm/);
    await user.click(await screen.findByRole('button', { name: 'Xem gói' }));
    expect(usePlanDialog.getState().feature).toBe('GRADEBOOK');
    expect(apiMock).not.toHaveBeenCalledWith(`/classes/${ID}/gradebook`);
    await openTab(/Thành viên/);
    await user.click(
      await screen.findByRole('button', { name: /^Nhập danh sách/ }),
    );
    expect(usePlanDialog.getState().feature).toBe('ROSTER_IMPORT');
    await openTab(/Cài đặt/);
    await user.click(await screen.findByRole('button', { name: 'Xem gói' }));
    expect(usePlanDialog.getState().feature).toBe('CLASS_LIVE');
  });

  it('Pro hết hạn: bảng điểm chỉ xem (RB-126)', async () => {
    me.plan = plan('EXPIRED');
    roster = [student('s1', 'Nguyễn Đạt')];
    render(<Group />);
    await openTab(/Bảng điểm/);
    expect(await screen.findByText('Chỉ xem')).toBeInTheDocument();
  });

  it('lớp cũ của tổ chức không khoá theo gói cá nhân (RB-135)', async () => {
    if (server) server.orgName = 'Trường Đại học Khoa học Tự nhiên';
    render(<Group />);
    await openTab(/^Bảng điểm$/);
    expect(
      await screen.findByText('Lớp chưa có sinh viên'),
    ).toBeInTheDocument();
  });

  it('đủ 50 người học thì báo người mới không vào được', async () => {
    me.plan = plan('FREE', {
      used: {
        classes: 1,
        learners: 50,
        concurrentLive: 0,
        aiCallsThisMonth: 0,
      },
    });
    render(<Group />);
    expect(await screen.findByText(/50/)).toBeInTheDocument();
    await act(async () => undefined);
  });
});

describe('Vai trò Admin (RB-142, RB-143)', () => {
  const withRoles = (over: Partial<ClassDetail> = {}) => {
    if (server)
      server = {
        ...server,
        myRole: 'OWNER',
        adminCount: 0,
        adminLimit: 1,
        ...over,
      };
  };
  const openMenu = async (name: string) =>
    userEvent.click(
      await screen.findByRole('button', { name: `Thao tác với ${name}` }),
    );
  const asAdmin = (over: Partial<ClassDetail> = {}) =>
    withRoles({
      myRole: 'ADMIN',
      adminCount: 1,
      features: [],
      readOnlyFeatures: [],
      owner: {
        name: 'Lê Quốc Bảo',
        email: 'bao.lq@hcmus.edu.vn',
        avatar: null,
      },
      ...over,
    });

  it('Chủ nhóm đặt Admin: hỏi lại, đổi nhãn và số suất đã dùng', async () => {
    withRoles();
    roster = [student('s1', 'Nguyễn Đạt'), student('s2', 'Trần Bình')];
    search = new URLSearchParams({ tab: 'members' });
    render(<Group />);
    expect(await screen.findByText(/đã dùng 0\/1 Admin/)).toBeInTheDocument();
    await openMenu('Trần Bình');
    await userEvent.click(
      screen.getByRole('menuitem', { name: 'Đặt làm Admin' }),
    );
    const dialog = screen.getByRole('dialog', {
      name: 'Đặt Trần Bình làm Admin?',
    });
    expect(apiMock).not.toHaveBeenCalledWith(
      `/classes/${ID}/members/s2/role`,
      expect.anything(),
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Đặt làm Admin' }),
    );
    expect(apiMock).toHaveBeenCalledWith(`/classes/${ID}/members/s2/role`, {
      method: 'PUT',
      body: { role: 'ADMIN' },
    });
    expect(await screen.findByText(/đã dùng 1\/1 Admin/)).toBeInTheDocument();
    // Admin đứng ngay sau Chủ nhóm.
    const second = screen.getAllByRole('row')[2];
    expect(within(second).getByText('Trần Bình')).toBeInTheDocument();
    expect(within(second).getByText('Admin')).toBeInTheDocument();
  });

  it('gói Miễn phí đủ suất: bấm Đặt làm Admin thì xem gói, không gọi máy chủ', async () => {
    withRoles({ adminCount: 1 });
    roster = [
      student('s1', 'Nguyễn Đạt', { role: 'ADMIN' }),
      student('s2', 'Trần Bình'),
    ];
    search = new URLSearchParams({ tab: 'members' });
    render(<Group />);
    await openMenu('Trần Bình');
    await userEvent.click(
      screen.getByRole('menuitem', { name: /Đặt làm Admin.*Pro/ }),
    );
    expect(screen.queryByRole('dialog', { name: /làm Admin/ })).toBeNull();
    expect(useSettingsDialog.getState().section).toBe('plan');
    // Đủ suất vẫn thôi được Admin đang có.
    await openMenu('Nguyễn Đạt');
    expect(
      screen.getByRole('menuitem', { name: 'Thôi làm Admin' }),
    ).toBeInTheDocument();
  });

  it('người chưa kích hoạt không đặt làm Admin được', async () => {
    withRoles();
    roster = [student('s1', 'Nguyễn Đạt', { status: 'INACTIVE' })];
    search = new URLSearchParams({ tab: 'members' });
    render(<Group />);
    await openMenu('Nguyễn Đạt');
    expect(
      screen.queryByRole('menuitem', { name: 'Đặt làm Admin' }),
    ).toBeNull();
  });

  it('máy chủ chưa có vai trò Admin: không hiện mục đặt Admin hay số suất', async () => {
    roster = [student('s1', 'Nguyễn Đạt')];
    search = new URLSearchParams({ tab: 'members' });
    render(<Group />);
    await openMenu('Nguyễn Đạt');
    expect(
      screen.queryByRole('menuitem', { name: 'Đặt làm Admin' }),
    ).toBeNull();
    expect(screen.queryByText(/Admin/)).toBeNull();
  });

  it('Admin: không có Cài đặt, có Rời nhóm; tính năng Pro theo gói của Chủ nhóm', async () => {
    me.plan = plan('PRO');
    asAdmin();
    render(<Group />);
    expect(await tabNames()).toEqual([
      'Bài tập',
      'Thành viên',
      expect.stringMatching(/^Bảng điểm.*Pro/),
    ]);
    expect(screen.getByText('Admin')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mở live' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Rời nhóm' })).toBeEnabled();
    await openTab(/Bảng điểm/);
    expect(
      await screen.findByText(/theo gói của Chủ nhóm/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Xem gói' })).toBeNull();
  });

  it('Admin gói Miễn phí trong nhóm của người dùng Pro: mở được bảng điểm', async () => {
    asAdmin({ features: plan('PRO').features });
    render(<Group />);
    expect(await tabNames()).toEqual(['Bài tập', 'Thành viên', 'Bảng điểm']);
  });

  it('Admin loại được Thành viên, không loại được Admin khác hay Chủ nhóm', async () => {
    asAdmin();
    roster = [
      student('s1', 'Nguyễn Đạt', { role: 'ADMIN' }),
      student('s2', 'Trần Bình'),
    ];
    search = new URLSearchParams({ tab: 'members' });
    render(<Group />);
    await openMenu('Nguyễn Đạt');
    expect(
      screen.queryByRole('menuitem', { name: 'Loại khỏi nhóm' }),
    ).toBeNull();
    expect(
      screen.queryByRole('menuitem', { name: 'Thôi làm Admin' }),
    ).toBeNull();
    await userEvent.keyboard('{Escape}');
    await openMenu('Trần Bình');
    expect(
      screen.getByRole('menuitem', { name: 'Loại khỏi nhóm' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Thao tác với Lê Quốc Bảo' }),
    ).toBeNull();
    expect(screen.getByText('bao.lq@hcmus.edu.vn')).toBeInTheDocument();
  });

  it('bài của người khác: có tên người giao; phòng live của người khác không có nút vào', async () => {
    asAdmin();
    activities = [
      activity({ id: 'a1', title: 'Con trỏ', assignedByName: null }),
      activity({
        id: 'a2',
        title: 'Chuỗi',
        status: 'CLOSED',
        assignedByName: 'Lê Quốc Bảo',
      }),
      activity({
        id: 'l1',
        type: 'LIVE',
        title: 'Ôn tập',
        status: 'RUNNING',
        recipientCount: null,
        assignedByName: 'Lê Quốc Bảo',
      }),
    ];
    render(<Group />);
    const row = async (name: RegExp) =>
      within(await screen.findByRole('row', { name }));
    expect((await row(/Con trỏ/)).getByText('Bạn')).toBeInTheDocument();
    expect((await row(/Con trỏ/)).getByText('Theo dõi')).toBeInTheDocument();
    expect((await row(/Chuỗi/)).getByText('Lê Quốc Bảo')).toBeInTheDocument();
    expect((await row(/Chuỗi/)).getByText('Xem báo cáo')).toBeInTheDocument();
    expect((await row(/Ôn tập/)).queryByRole('link')).toBeNull();
  });

  it('Chủ nhóm kết thúc được phòng live của Admin, Admin thì không (RB-143)', async () => {
    const live = activity({
      id: 'l1',
      type: 'LIVE',
      title: 'Ôn tập',
      status: 'RUNNING',
      recipientCount: null,
      assignedByName: 'Phạm Gia Huy',
    });
    activities = [live];
    asAdmin();
    const admin = render(<Group />);
    await screen.findByRole('row', { name: /Ôn tập/ });
    expect(screen.queryByRole('button', { name: 'Kết thúc' })).toBeNull();
    admin.unmount();

    if (server) server = { ...server, myRole: 'OWNER' };
    render(<Group />);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Kết thúc' }),
    );
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/^Phạm Gia Huy đang mở/)).toBeVisible();
    activities = [{ ...live, status: 'ENDED' }];
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Kết thúc' }),
    );
    expect(
      await screen.findByRole('link', { name: 'Xem báo cáo' }),
    ).toBeInTheDocument();
    expect(apiMock).toHaveBeenCalledWith(
      '/live-sessions/l1/end',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Admin rời nhóm: hỏi lại, gọi máy chủ rồi về danh sách nhóm', async () => {
    asAdmin();
    render(<Group />);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Rời nhóm' }),
    );
    const dialog = screen.getByRole('dialog');
    expect(apiMock).not.toHaveBeenCalledWith(`/me/classes/${ID}`, {
      method: 'DELETE',
    });
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Rời nhóm' }),
    );
    expect(apiMock).toHaveBeenCalledWith(`/me/classes/${ID}`, {
      method: 'DELETE',
    });
    await waitFor(() => expect(nav).toHaveBeenCalledWith('/groups'));
  });

  it('Thành viên rời nhóm được khi máy chủ đã có vai trò Admin', async () => {
    server = null;
    joined = [
      {
        id: ID,
        name: 'CSC10004 · Nhóm 2',
        teacherName: 'Lê Quốc Bảo',
        orgName: null,
        archived: false,
        memberCount: 30,
        joinedAt: '2026-12-02T10:00:00.000Z',
        staff: [{ name: 'Lê Quốc Bảo', role: 'OWNER', avatar: null }],
      },
    ];
    render(<Group />);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Rời nhóm' }),
    );
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Rời nhóm',
      }),
    );
    expect(apiMock).toHaveBeenCalledWith(`/me/classes/${ID}`, {
      method: 'DELETE',
    });
  });
});

describe('Duyệt người xin vào (NH-10, RB-144)', () => {
  const request = (
    id: string,
    name: string,
    message: string | null = null,
  ) => ({
    id,
    name,
    email: `${id}@student.hcmus.edu.vn`,
    avatar: null,
    message,
    requestedAt: '2026-12-28T02:20:00.000Z',
  });
  const waiting = (...list: ClassJoinRequestView[]) => {
    requests = list;
    if (server)
      server = {
        ...server,
        privacy: 'PRIVATE',
        pendingRequestCount: list.length,
      };
    search = new URLSearchParams('tab=members');
  };

  it('tab Thành viên có số người chờ; duyệt từng người, từ chối, hết thì ẩn khối', async () => {
    const user = userEvent.setup();
    waiting(
      request('r1', 'Đỗ Khánh Linh', 'Em học nhóm 4'),
      request('r2', 'Võ Tấn Phát'),
    );
    render(<Group />);
    expect(
      await screen.findByRole('tab', {
        name: /Thành viên\s*2 người chờ duyệt/,
      }),
    ).toBeInTheDocument();
    const block = within(
      await screen.findByRole('region', { name: 'Chờ duyệt, 2 người' }),
    );
    expect(await block.findByText('Em học nhóm 4')).toBeInTheDocument();
    await user.click(
      block.getByRole('button', { name: 'Duyệt Đỗ Khánh Linh' }),
    );
    expect(apiMock).toHaveBeenCalledWith(
      `/classes/${ID}/join-requests/r1/approve`,
      { method: 'POST' },
    );
    await screen.findByRole('region', { name: 'Chờ duyệt, 1 người' });
    await user.click(
      screen.getByRole('button', { name: 'Từ chối Võ Tấn Phát' }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: /^Chờ duyệt/ })).toBeNull(),
    );
  });

  it('Duyệt cả khi nhóm gần đủ chỗ: người còn lại vẫn ở danh sách chờ', async () => {
    const user = userEvent.setup();
    waiting(request('r1', 'Linh'), request('r2', 'Phát'), request('r3', 'Tú'));
    render(<Group />);
    await user.click(await screen.findByRole('button', { name: 'Duyệt cả 3' }));
    expect(
      await screen.findByRole('region', { name: 'Chờ duyệt, 1 người' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Tú')).toBeInTheDocument();
  });

  it('nhóm đã lưu trữ không duyệt người', async () => {
    waiting(request('r1', 'Linh'));
    if (server) server = { ...server, archived: true };
    render(<Group />);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('region', { name: /^Chờ duyệt/ })).toBeNull();
  });
});

describe('Công khai, Riêng tư (NH-14, NH-25, NH-26)', () => {
  const patched = () =>
    apiMock.mock.calls
      .filter(([, opts]) => opts?.method === 'PATCH')
      .map(([, opts]) => opts.body);
  beforeEach(() => {
    if (server)
      server = {
        ...server,
        description: 'Ôn giữa kỳ',
        privacy: 'PRIVATE',
        listed: false,
        pendingRequestCount: 3,
      };
    search = new URLSearchParams('tab=settings');
  });

  it('lưu tên, mô tả một lần; chỉ gửi loại nhóm khi đổi', async () => {
    const user = userEvent.setup();
    render(<Group />);
    const save = await screen.findByRole('button', { name: 'Lưu thay đổi' });
    expect(save).toBeDisabled();
    await user.type(screen.getByLabelText('Mô tả'), ' CSC10004');
    await user.click(save);
    await waitFor(() =>
      expect(patched()).toEqual([
        { name: 'CSC10004 · Nhóm 2', description: 'Ôn giữa kỳ CSC10004' },
      ]),
    );
  });

  it('đổi sang Công khai: phải xác nhận sau khi thấy những gì sẽ lộ ra (AC-83)', async () => {
    const user = userEvent.setup();
    render(<Group />);
    await user.click(await screen.findByRole('radio', { name: /^Công khai/ }));
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Đổi nhóm sang Công khai?' }),
    );
    expect(dialog.getByText(/3 người đang chờ duyệt/)).toBeInTheDocument();
    expect(patched()).toEqual([]);
    await user.click(
      dialog.getByRole('button', { name: 'Đổi sang Công khai' }),
    );
    await waitFor(() =>
      expect(patched()).toEqual([
        expect.objectContaining({ privacy: 'PUBLIC' }),
      ]),
    );
  });

  it('Hiện trong Cộng đồng có hiệu lực ngay, không kèm phần đang sửa dở', async () => {
    const user = userEvent.setup();
    render(<Group />);
    await user.type(await screen.findByLabelText('Tên nhóm'), ' mới');
    await user.click(
      screen.getByRole('button', { name: 'Hiện trong Cộng đồng' }),
    );
    const toggle = await screen.findByRole('switch', {
      name: 'Hiện trong Cộng đồng',
    });
    expect(toggle).toBeChecked();
    expect(patched()).toEqual([{ name: 'CSC10004 · Nhóm 2', listed: true }]);
    expect(screen.getByLabelText('Tên nhóm')).toHaveValue(
      'CSC10004 · Nhóm 2 mới',
    );
  });
});

describe('Nhóm bị quản trị nền tảng ẩn (NH-29, RB-148)', () => {
  beforeEach(() => {
    if (server)
      server = {
        ...server,
        hiddenAt: '2026-12-26T02:00:00.000Z',
        hiddenReason: 'Thông báo 20/12 dẫn tới bản quét giáo trình.',
        privacy: 'PRIVATE',
        listed: false,
        pendingRequestCount: 1,
      };
    requests = [
      {
        id: 'r1',
        name: 'Lê Bảo',
        email: 'bao.le@hcmus.edu.vn',
        avatar: null,
        message: null,
        requestedAt: '2026-12-25T02:00:00.000Z',
      },
    ];
  });

  it('Chủ nhóm thấy lý do; không đưa mã, không thêm hay duyệt người', async () => {
    search = new URLSearchParams('tab=members');
    render(<Group />);
    expect(
      await screen.findByText(
        'Quản trị Classail đã ẩn nhóm này ngày 26/12/2026',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Thông báo 20\/12 dẫn tới bản quét/),
    ).toBeInTheDocument();
    expect(await screen.findByText('Đang khoá')).toBeInTheDocument();
    expect(screen.queryByText('T6WX3N')).toBeNull();
    expect(
      await screen.findByRole('button', { name: 'Duyệt Lê Bảo' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Từ chối Lê Bảo' }),
    ).toBeEnabled();
    expect(screen.queryByRole('button', { name: /Nhập danh sách/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Giao bài' })).toBeEnabled();
  });

  it('không bật Công khai hay Hiện trong Cộng đồng được', async () => {
    search = new URLSearchParams('tab=settings');
    render(<Group />);
    expect(
      await screen.findByRole('radio', { name: /^Công khai/ }),
    ).toBeDisabled();
    expect(
      screen.queryByRole('button', { name: 'Hiện trong Cộng đồng' }),
    ).toBeNull();
  });
});
