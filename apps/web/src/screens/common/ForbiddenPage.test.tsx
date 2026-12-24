import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import type { MeResponse, Mode } from '@classail/contracts';
import { ApiError } from '@classail/web-core/api';
import { RequireMode, RequireOrgTeacher } from '../../components/Guards';
import { Forbidden } from '../teacher/Gate';
import { ForbiddenPage } from './StatusPages';

let redirects: string[] = [];
let search = new URLSearchParams();
let me: MeResponse | null = null;

jest.mock('@classail/web-core/router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
  Navigate: ({ to }: { to: string }) => {
    redirects.push(to);
    return null;
  },
  useLocation: () => ({ pathname: '/', search: '' }),
  useSearchParams: () => [search],
}));

jest.mock('@classail/web-core/session', () => {
  const actual = jest.requireActual('@classail/web-core/session');
  return {
    ...actual,
    useMe: () => me,
    useSession: (pick: (s: unknown) => unknown) =>
      pick({ mode: 'teacher', setMode: jest.fn() }),
  };
});

jest.mock('../../lib/useIsMobile', () => ({ useIsMobile: () => false }));
jest.mock('../../shells', () => ({
  PublicShell: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

const account = (
  role: 'TEACHER' | 'LEARNER' | null,
  modes: Mode[],
): MeResponse =>
  ({
    id: 'me',
    email: 'nguoidung@hcmus.edu.vn',
    name: 'Người dùng',
    memberships: role
      ? [{ orgId: 'hcmus', orgName: 'Trường ĐH Khoa học Tự nhiên', role }]
      : [],
    modes,
    canTeachClasses: role === 'TEACHER',
  }) as unknown as MeResponse;

const teacher = () => account('TEACHER', ['teacher']);
const learner = () => account('LEARNER', ['teacher', 'learner']);
const outsider = () => account(null, ['teacher']);

/** Lấy đường dẫn trang Không có quyền mà `ui` chuyển tới rồi hiện trang đó. */
function followRedirect(ui: ReactNode) {
  redirects = [];
  render(<>{ui}</>);
  expect(redirects).toHaveLength(1);
  const [, query = ''] = redirects[0].split('?');
  search = new URLSearchParams(query);
  document.body.innerHTML = '';
  render(<ForbiddenPage />);
  return document.body.textContent ?? '';
}

beforeEach(() => {
  redirects = [];
  search = new URLSearchParams();
});

describe('Trang Không có quyền chọn thông báo theo ngữ cảnh', () => {
  it('Giảng viên mở lớp của giảng viên khác (NOT_OWNER): thông báo không phải lớp của bạn, không nói chuyện làm bài', () => {
    me = teacher();
    const text = followRedirect(
      <Forbidden
        error={new ApiError(403, 'NOT_OWNER', 'Không phải lớp của bạn.')}
        kind="class"
      />,
    );
    expect(
      screen.getByRole('heading', { name: 'Đây không phải lớp của bạn' }),
    ).toBeInTheDocument();
    expect(text).not.toContain('Bài này được giao cho lớp khác');
    expect(text).not.toContain('CSC10004');
    expect(screen.queryByText('Vào lớp bằng mã')).not.toBeInTheDocument();
  });

  it('Người học trong tổ chức mở /teacher/classes: báo cần vai trò Giảng viên, không báo chung cho tài khoản chưa có vai trò', () => {
    me = learner();
    const text = followRedirect(
      <RequireOrgTeacher>
        <p>Lớp của tôi</p>
      </RequireOrgTeacher>,
    );
    expect(
      screen.getByRole('heading', { name: 'Trang này dành cho Giảng viên' }),
    ).toBeInTheDocument();
    expect(text).not.toContain('Trang này dành cho Giảng viên và Người học');
  });

  it('Người học trong tổ chức mở /org/members: báo cần vai trò Quản trị viên', () => {
    me = learner();
    const text = followRedirect(
      <RequireMode mode="admin">
        <p>Thành viên</p>
      </RequireMode>,
    );
    expect(
      screen.getByRole('heading', {
        name: 'Trang này dành cho Quản trị viên',
      }),
    ).toBeInTheDocument();
    expect(text).not.toContain('Trang này dành cho Giảng viên và Người học');
  });

  it('API trả ORG_ROLE_REQUIRED ở màn lớp: báo cần vai trò Giảng viên', () => {
    me = learner();
    followRedirect(
      <Forbidden
        error={new ApiError(403, 'ORG_ROLE_REQUIRED', 'Cần vai trò.')}
        kind="class"
      />,
    );
    expect(
      screen.getByRole('heading', { name: 'Trang này dành cho Giảng viên' }),
    ).toBeInTheDocument();
  });

  it('Tài khoản chưa thuộc tổ chức nào mở /teacher/classes: báo cần vai trò, không nhắc tới tổ chức', () => {
    me = outsider();
    const text = followRedirect(
      <RequireOrgTeacher>
        <p>Lớp của tôi</p>
      </RequireOrgTeacher>,
    );
    expect(
      screen.getByRole('heading', {
        name: 'Trang này dành cho Giảng viên và Người học',
      }),
    ).toBeInTheDocument();
    expect(text).not.toMatch(/tổ chức/i);
  });

  it('Học sinh mở bài của lớp khác: không ghi cứng tên lớp', () => {
    me = learner();
    render(<ForbiddenPage />);
    expect(
      screen.getByRole('heading', { name: 'Bài này được giao cho lớp khác' }),
    ).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('CSC10004');
  });
});
