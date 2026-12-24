import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MyLtiPlatformView, MyLtiState } from '@classail/contracts';
import { ApiError } from '@classail/web-core/api';
import { tr } from '@classail/web-core/i18n';
import { eLms } from '../../lib/i18n/messages/e-lms';
import { plan } from '../../test/plan';
import { LmsSection } from './LmsSection';

const apiFn = jest.fn();
jest.mock('@classail/web-core/api', () => ({
  ...jest.requireActual('@classail/web-core/api'),
  api: (...args: unknown[]) => apiFn(...args),
}));
const me = { email: 'minh.tran@hcmus.edu.vn', plan: plan('PRO') };
jest.mock('@classail/web-core/session', () => ({
  useMe: () => me,
  useSession: { getState: () => ({ me }), setState: jest.fn() },
}));

const M = 'https://courses.fit.hcmus.edu.vn';
const moodle: MyLtiPlatformView = {
  id: '7c000000-0000-4000-8000-000000000001',
  name: 'Moodle FIT',
  vendor: 'MOODLE',
  issuer: M,
  clientId: 'Tq3bWl1zKbBnVHc',
  deploymentIds: ['1'],
  authUrl: `${M}/mod/lti/auth.php`,
  tokenUrl: `${M}/mod/lti/token.php`,
  jwksUrl: `${M}/mod/lti/certs.php`,
  status: 'SELF_DECLARED',
  enabled: true,
  locked: false,
  linkedUsers: 28,
  resourceLinks: 3,
  lastLaunchAt: null,
} as MyLtiPlatformView;
const state = (over: Partial<MyLtiState> = {}): MyLtiState => ({
  enabled: true,
  tool: {
    launchUrl: 'https://api.classail.live/api/v1/lti/launch',
    loginUrl: 'https://api.classail.live/api/v1/lti/login',
    jwksUrl: 'https://api.classail.live/api/v1/lti/jwks/abc',
    keyConfigured: true,
  } as MyLtiState['tool'],
  maxLms: 3,
  platforms: [moodle],
  ...over,
});
const writes = () => apiFn.mock.calls.filter(([, o]) => o?.method);

let current: MyLtiState;
beforeEach(() => {
  current = state();
  apiFn.mockReset().mockImplementation(async () => current);
});

describe('Cài đặt, mục Tích hợp LMS (BR-44, RB-136)', () => {
  it('chưa có gói Pro: giới thiệu, không có form', async () => {
    current = state({ maxLms: 0, platforms: [] });
    render(<LmsSection />);
    expect(
      await screen.findByRole('button', { name: tr(eLms, 'seePro') }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: tr(eLms, 'add') })).toBeNull();
  });

  it('gói Pro hết hạn mà còn LMS: vẫn thấy LMS, không thêm được', async () => {
    current = state({ maxLms: 0 });
    render(<LmsSection />);
    expect(await screen.findByText('Moodle FIT')).toBeInTheDocument();
    expect(screen.getByText(tr(eLms, 'endedTitle'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: tr(eLms, 'add') })).toBeNull();
  });

  it('đủ số LMS của gói thì khoá nút Thêm', async () => {
    current = state({ maxLms: 1 });
    render(<LmsSection />);
    expect(
      await screen.findByRole('button', { name: tr(eLms, 'add') }),
    ).toBeDisabled();
  });

  it('LMS bị đội vận hành tắt: không có nút sửa, bật, xoá', async () => {
    current = state({ platforms: [{ ...moodle, locked: true }] });
    render(<LmsSection />);
    const item = (await screen.findByText('Moodle FIT')).closest('li');
    expect(item).not.toBeNull();
    expect(within(item as HTMLElement).queryAllByRole('button')).toHaveLength(
      0,
    );
  });

  it('tắt LMS: gửi lại nguyên kết nối kèm enabled false', async () => {
    render(<LmsSection />);
    await userEvent.click(
      await screen.findByRole('button', { name: /^Tắt Moodle FIT/ }),
    );
    expect(writes()).toEqual([
      [
        `/lti/platforms/${moodle.id}`,
        {
          method: 'PATCH',
          body: expect.objectContaining({
            issuer: M,
            clientId: moodle.clientId,
            deploymentIds: ['1'],
            enabled: false,
          }),
        },
      ],
    ]);
  });

  it('xoá phải xác nhận', async () => {
    render(<LmsSection />);
    await userEvent.click(
      await screen.findByRole('button', { name: /^Xoá Moodle FIT/ }),
    );
    expect(writes()).toHaveLength(0);
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: tr(eLms, 'confirm.remove'),
      }),
    );
    await waitFor(() =>
      expect(writes()).toEqual([
        [`/lti/platforms/${moodle.id}`, { method: 'DELETE' }],
      ]),
    );
  });

  it('khai báo trùng: báo ở ô Client ID, giữ nguyên chữ đã gõ', async () => {
    current = state({ platforms: [] });
    apiFn.mockImplementation(async (_path, opts) => {
      if (opts?.method)
        throw new ApiError(409, 'LTI_PLATFORM_EXISTS', 'Đã khai báo.');
      return current;
    });
    render(<LmsSection />);
    await userEvent.click(
      await screen.findByRole('button', { name: tr(eLms, 'add') }),
    );
    const paste = async (key: string, value: string) => {
      await userEvent.click(
        screen.getByLabelText(tr(eLms, `form.${key}` as 'form.name')),
      );
      await userEvent.paste(value);
    };
    await paste('name', 'Moodle FIT');
    await paste('issuer', M);
    await paste('clientId', 'abc');
    await paste('deploymentIds', '1');
    await paste('jwksUrl', moodle.jwksUrl);
    await paste('tokenUrl', moodle.tokenUrl);
    await paste('authUrl', moodle.authUrl);
    await userEvent.click(
      screen.getByRole('button', { name: tr(eLms, 'add') }),
    );
    expect(await screen.findByText(tr(eLms, 'error.exists'))).toBeVisible();
    const clientId = screen.getByLabelText(tr(eLms, 'form.clientId'));
    expect(clientId).toHaveValue('abc');
    await waitFor(() => expect(clientId).toHaveFocus());
  });
});
