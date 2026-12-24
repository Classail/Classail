import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { LtiLaunchPreview } from '@classail/contracts';
import { ApiError } from '@classail/web-core/api';
import { tr } from '@classail/web-core/i18n';
import { gLti } from '../../lib/i18n/messages/g-lti';
import { ltiLaunchCode } from '../../lib/lms';
import { P } from '../../routes';
import { LmsLaunch } from './LmsLaunch';

const apiFn = jest.fn();
jest.mock('@classail/web-core/api', () => ({
  ...jest.requireActual('@classail/web-core/api'),
  api: (...args: unknown[]) => apiFn(...args),
}));
const nav = jest.fn();
jest.mock('@classail/web-core/router', () => ({
  ...jest.requireActual('@classail/web-core/router'),
  useNavigate: () => nav,
}));
const session = {
  status: 'ready',
  me: { id: 'dat', email: 'dat.kt@hcmus.edu.vn', name: 'Khổng Tiến Đạt' } as {
    id: string;
    email: string;
    name: string;
  } | null,
  signOut: jest.fn(async () => undefined),
  setMode: jest.fn(),
  load: jest.fn(),
};
jest.mock('@classail/web-core/session', () => ({
  useSession: Object.assign(
    (pick: (s: typeof session) => unknown) => pick(session),
    { getState: () => session },
  ),
}));

const preview: LtiLaunchPreview = {
  platformName: 'Moodle FIT',
  vendor: 'MOODLE',
  lmsUserName: 'Khổng Tiến Đạt',
  contextTitle: 'Cấu trúc dữ liệu và giải thuật',
  mode: 'learner',
  needsConfirm: true,
};
const answer = (over: Partial<LtiLaunchPreview> = {}) =>
  apiFn.mockImplementation(async (path: string) =>
    path.endsWith('/preview')
      ? { ...preview, ...over }
      : { path: '/learn/a1', mode: 'learner', platformName: 'Moodle FIT' },
  );
const opens = () => apiFn.mock.calls.filter(([p]) => p.endsWith('/open'));

beforeEach(() => {
  jest.clearAllMocks();
  session.status = 'ready';
  session.me = {
    id: 'dat',
    email: 'dat.kt@hcmus.edu.vn',
    name: 'Khổng Tiến Đạt',
  };
  ltiLaunchCode.save('ma');
  answer();
});

describe('Mở bài từ LMS tự khai báo (RB-137, AC-71)', () => {
  it('chưa đăng nhập: không gọi API, đăng nhập xong quay lại đúng lần mở', () => {
    session.status = 'anonymous';
    session.me = null;
    render(<LmsLaunch code="ma" />);
    expect(apiFn).not.toHaveBeenCalled();
    expect(
      screen.getByRole('link', { name: tr(gLti, 'launch.selfLogin.login') }),
    ).toHaveAttribute('href', P.login(P.ltiLaunch));
    expect(ltiLaunchCode.read()).toBe('ma');
  });

  it('lần đầu: chỉ nối và mở sau khi người học xác nhận', async () => {
    render(<LmsLaunch code="ma" />);
    const yes = await screen.findByRole('button', {
      name: tr(gLti, 'launch.confirm.yes'),
    });
    expect(screen.getByText('dat.kt@hcmus.edu.vn')).toBeInTheDocument();
    expect(opens()).toHaveLength(0);
    await userEvent.click(yes);
    await waitFor(() =>
      expect(nav).toHaveBeenCalledWith('/learn/a1', { replace: true }),
    );
    expect(opens()).toEqual([
      [
        '/lti/launches/open',
        { method: 'POST', body: { launch: 'ma', confirm: true } },
      ],
    ]);
    expect(session.setMode).toHaveBeenCalledWith('learner');
    expect(ltiLaunchCode.read()).toBeNull();
  });

  it('đã nối từ trước: vào thẳng bài', async () => {
    answer({ needsConfirm: false });
    render(<LmsLaunch code="ma" />);
    await waitFor(() => expect(nav).toHaveBeenCalled());
    expect(opens()).toHaveLength(1);
  });

  it('đã nối tài khoản khác: đăng xuất phiên này rồi đăng nhập lại, giữ mã', async () => {
    apiFn.mockRejectedValue(
      new ApiError(409, 'LTI_ACCOUNT_MISMATCH', 'Đã nối tài khoản khác.'),
    );
    render(<LmsLaunch code="ma" />);
    await userEvent.click(
      await screen.findByRole('button', {
        name: tr(gLti, 'launch.mismatch.login'),
      }),
    );
    expect(session.signOut).toHaveBeenCalledWith('local');
    expect(nav).toHaveBeenCalledWith(P.login(P.ltiLaunch));
    expect(ltiLaunchCode.read()).toBe('ma');
  });

  it('mã hết hạn: bỏ mã, không mời thử lại', async () => {
    apiFn.mockRejectedValue(new ApiError(404, 'NOT_FOUND', 'Đã hết hạn.'));
    render(<LmsLaunch code="ma" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Đã hết hạn.');
    expect(
      screen.queryByRole('button', { name: tr(gLti, 'launch.retry') }),
    ).toBeNull();
    expect(ltiLaunchCode.read()).toBeNull();
  });
});
