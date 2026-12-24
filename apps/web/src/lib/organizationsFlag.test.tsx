import type { ReactNode } from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MeResponse } from '@classail/contracts';
import { P } from '../routes';
import { AccountMenu } from '../shells/AccountMenu';
import { Landing } from '../screens/common/Landing';
import { SettingsDialog } from '../screens/common/SettingsDialog';
import OrgNewPage from '../app/(public)/org/new/page';
import { useSettingsDialog } from './settingsDialog';

// SCRUM-391: bản beta chỉ có Giảng viên và Người học, mọi lối vào và chữ về tổ chức ẩn sau cờ `organizations`.

let me: MeResponse | null = null;
const queries: { key: unknown; enabled?: boolean }[] = [];
const notFound = jest.fn(() => {
  throw new Error('404');
});

jest.mock('./features', () => ({ FEATURES: { organizations: false } }));
const mockFeatures = jest.requireMock<{
  FEATURES: { organizations: boolean };
}>('./features').FEATURES;
jest.mock('next/navigation', () => ({
  usePathname: () => '/',
  notFound: () => notFound(),
}));
jest.mock('@classail/web-core/router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
  useNavigate: () => jest.fn(),
}));
jest.mock('@classail/web-core/session', () => ({
  ...jest.requireActual('@classail/web-core/session'),
  useMe: () => me,
  useSession: (pick: (s: unknown) => unknown) =>
    pick({
      me,
      mode: 'teacher',
      status: 'authenticated',
      setMode: jest.fn(),
      setActiveOrg: jest.fn(),
      signOut: jest.fn(),
    }),
}));
jest.mock('@classail/web-core/query', () => ({
  ...jest.requireActual('@classail/web-core/query'),
  useApiQuery: (key: unknown, _fn: unknown, o?: { enabled?: boolean }) => {
    queries.push({ key, enabled: o?.enabled });
    return { state: 'empty', data: undefined, retry: jest.fn() };
  },
}));
jest.mock('./useIsMobile', () => ({ useIsMobile: () => false }));
jest.mock('../screens/common/PublicQuizzes', () => ({
  PublicQuizSection: () => null,
}));
jest.mock('../screens/teacher/MyQuizzes', () => ({ MyQuizzes: () => null }));
jest.mock('../screens/admin/OrgCreate', () => ({
  OrgCreatePage: () => <p>Trang chọn gói</p>,
}));

const account = (teacher: boolean): MeResponse =>
  ({
    id: 'acc-1',
    email: 'ha.nt@hcmus.edu.vn',
    name: 'Nguyễn Thu Hà',
    modes: ['teacher'],
    activeOrgId: teacher ? 'hcmus' : null,
    canTeachClasses: teacher,
    memberships: teacher
      ? [
          {
            orgId: 'hcmus',
            orgName: 'Trường ĐH Khoa học Tự nhiên',
            role: 'TEACHER',
          },
        ]
      : [],
  }) as unknown as MeResponse;

const orgLinks = () =>
  [...document.querySelectorAll('a')].filter(
    (a) => a.getAttribute('href') === P.orgCreate,
  );

beforeEach(() => {
  mockFeatures.organizations = false;
  me = null;
  queries.length = 0;
  notFound.mockClear();
  act(() => useSettingsDialog.setState({ section: null }));
});

describe.each([
  ['tắt', false],
  ['bật', true],
])('Cờ tổ chức %s', (_name, on) => {
  beforeEach(() => {
    mockFeatures.organizations = on;
  });

  it('trang chủ của khách', () => {
    render(<Landing />);
    expect(orgLinks()).toHaveLength(on ? 1 : 0);
  });

  it('menu của tài khoản cá nhân', async () => {
    me = account(false);
    render(<AccountMenu />);
    await userEvent.click(screen.getByRole('button'));
    expect(screen.getAllByRole('menuitem').length).toBeGreaterThan(1);
    expect(
      screen.queryAllByRole('menuitem', { name: 'Đăng ký tổ chức' }),
    ).toHaveLength(on ? 1 : 0);
  });

  it('menu của giảng viên: dòng dưới tên', () => {
    me = account(true);
    render(<AccountMenu />);
    expect(
      screen.getByText(on ? 'Trường ĐH Khoa học Tự nhiên' : me.email),
    ).toBeInTheDocument();
  });

  it('Cài đặt của giảng viên', () => {
    me = account(true);
    act(() => useSettingsDialog.setState({ section: 'account' }));
    render(<SettingsDialog />);
    expect(screen.getByRole('heading', { name: 'Hồ sơ' })).toBeInTheDocument();
    expect(screen.queryAllByRole('heading', { name: 'Tổ chức' })).toHaveLength(
      on ? 1 : 0,
    );
    if (!on) expect(document.body.textContent).not.toMatch(/tổ chức/i);
    expect(
      queries.find((q) => String(q.key).startsWith('me-invitations'))?.enabled,
    ).toBe(on);
  });

  it('/org/new', () => {
    if (on) {
      render(<OrgNewPage />);
      expect(screen.getByText('Trang chọn gói')).toBeInTheDocument();
    } else expect(() => OrgNewPage()).toThrow('404');
    expect(notFound).toHaveBeenCalledTimes(on ? 0 : 1);
  });
});
