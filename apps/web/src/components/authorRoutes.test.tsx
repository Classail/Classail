import { render, screen } from '@testing-library/react';
import type { Mode } from '@classail/contracts';
import { P } from '@/routes';
import HostLayout from '@/app/(app)/host/layout';
import QuizzesLayout from '@/app/(app)/quizzes/layout';
import ActivitiesLayout from '@/app/(app)/activities/layout';

const redirects: string[] = [];
const setMode = jest.fn();
let modes: Mode[] = ['teacher', 'learner'];
let currentMode: Mode = 'learner';

jest.mock('@classail/web-core/router', () => ({
  Navigate: ({ to }: { to: string }) => {
    redirects.push(to);
    return null;
  },
}));

jest.mock('@classail/web-core/session', () => ({
  useMe: () => ({ id: 'learner01', modes, memberships: [] }),
  useSession: (
    pick: (s: { mode: Mode; setMode: (m: Mode) => void }) => unknown,
  ) => pick({ mode: currentMode, setMode }),
  isAdminAccount: (me: { modes: Mode[] } | null) =>
    !!me && me.modes.length === 1 && me.modes[0] === 'admin',
  canTeachClasses: () => false,
}));

beforeEach(() => {
  redirects.length = 0;
  setMode.mockClear();
  modes = ['teacher', 'learner'];
  currentMode = 'learner';
});

/**
 * Quiz, Hoạt động, báo cáo và màn mở live dùng chung cho mọi tài khoản thường, không riêng Giảng viên
 * (modesFor ở API cho mọi tài khoản thường chế độ soạn quiz). Đường dẫn không được mang /teacher.
 */
describe('đường dẫn màn soạn quiz và Hoạt động', () => {
  it.each([
    ['Thư viện quiz', P.quizzes],
    ['Soạn quiz', P.quizEdit('q1')],
    ['Xuất bản quiz', P.quizPublish('q1')],
    ['Mở live từ quiz', P.quizHost('q1')],
    ['Mẫu nhập tệp', P.quizImportFormat],
    ['Hoạt động', P.activities],
    ['Báo cáo hoạt động', P.report('live_1')],
  ])('%s không nằm dưới /teacher', (_name, path) => {
    expect(path.startsWith('/teacher')).toBe(false);
  });
});

/** Người học mở màn soạn quiz cá nhân không bị đổi hẳn giao diện (setMode lưu vào localStorage). */
describe.each([
  ['/host', HostLayout],
  ['/quizzes', QuizzesLayout],
  ['/activities', ActivitiesLayout],
])('%s', (_path, Layout) => {
  it('người học đang ở giao diện Người học vào được mà không bị chuyển chế độ', () => {
    render(
      <Layout>
        <p>Phiên live</p>
      </Layout>,
    );
    expect(screen.getByText('Phiên live')).toBeInTheDocument();
    expect(setMode).not.toHaveBeenCalled();
    expect(redirects).toEqual([]);
  });

  it('tài khoản quản trị tổ chức sang trang Không có quyền', () => {
    modes = ['admin'];
    currentMode = 'admin';
    render(
      <Layout>
        <p>Phiên live</p>
      </Layout>,
    );
    expect(redirects).toEqual([P.forbiddenRole]);
    expect(screen.queryByText('Phiên live')).not.toBeInTheDocument();
  });
});
