import type { ReactNode } from 'react';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import type { LtiAdminState, LtiPlatformView } from '@classail/contracts';
import { ApiError } from '@classail/web-core/api';
import SystemLti, { validateLtiDraft } from './SystemLti';

// F95: màn tích hợp LMS ở trang quản trị (công tắc chung, danh sách LMS, thêm, bật tắt, xoá).

const ltiFn = jest.fn();
const setEnabledFn = jest.fn();
const createFn = jest.fn();
const updateFn = jest.fn();
const removeFn = jest.fn();

jest.mock('./api', () => ({
  systemApi: {
    lti: (...a: unknown[]) => ltiFn(...a),
    setLtiEnabled: (...a: unknown[]) => setEnabledFn(...a),
    createLtiPlatform: (...a: unknown[]) => createFn(...a),
    updateLtiPlatform: (...a: unknown[]) => updateFn(...a),
    removeLtiPlatform: (...a: unknown[]) => removeFn(...a),
  },
}));

jest.mock('../../components/AdminShell', () => ({
  AdminShell: ({
    children,
    actions,
  }: {
    children: ReactNode;
    actions?: ReactNode;
  }) => (
    <main>
      {actions}
      {children}
    </main>
  ),
}));

const platform = (patch: Partial<LtiPlatformView> = {}): LtiPlatformView => ({
  id: 'p-1',
  name: 'Moodle HCMUS',
  vendor: 'MOODLE',
  issuer: 'https://courses.fit.hcmus.edu.vn',
  clientId: 'abc',
  deploymentIds: ['1'],
  authUrl: 'https://courses.fit.hcmus.edu.vn/mod/lti/auth.php',
  tokenUrl: 'https://courses.fit.hcmus.edu.vn/mod/lti/token.php',
  jwksUrl: 'https://courses.fit.hcmus.edu.vn/mod/lti/certs.php',
  emailDomains: ['hcmus.edu.vn'],
  status: 'VERIFIED',
  verifiedAt: '2026-12-11T08:00:00.000Z',
  ownerId: null,
  ownerName: null,
  enabled: true,
  linkedUsers: 12,
  resourceLinks: 3,
  lastLaunchAt: null,
  createdAt: '2026-12-11T08:00:00.000Z',
  updatedAt: '2026-12-11T08:00:00.000Z',
  ...patch,
});

const state = (patch: Partial<LtiAdminState> = {}): LtiAdminState => ({
  enabled: false,
  updatedAt: null,
  tool: {
    launchUrl: 'https://api.classail.test/api/v1/lti/launch',
    loginUrl: 'https://api.classail.test/api/v1/lti/login',
    jwksUrl: 'https://api.classail.test/api/v1/lti/jwks',
    keyConfigured: true,
  },
  platforms: [platform()],
  ...patch,
});

beforeEach(() => jest.resetAllMocks());

describe('SystemLti', () => {
  it('hiện công tắc chung, địa chỉ của Classail và LMS đã khai báo', async () => {
    ltiFn.mockResolvedValue(state());
    render(<SystemLti />);
    expect(await screen.findByText('Moodle HCMUS')).toBeTruthy();
    expect(
      screen.getByText('https://api.classail.test/api/v1/lti/login'),
    ).toBeTruthy();
    expect(screen.getByText('12 người, 3 hoạt động')).toBeTruthy();
    expect(
      screen
        .getByRole('switch', { name: 'Bật tích hợp LMS' })
        .getAttribute('aria-checked'),
    ).toBe('false');
  });

  it('bật công tắc chung gọi PATCH và cập nhật trạng thái', async () => {
    ltiFn.mockResolvedValue(state());
    setEnabledFn.mockResolvedValue(state({ enabled: true }));
    render(<SystemLti />);
    fireEvent.click(
      await screen.findByRole('switch', { name: 'Bật tích hợp LMS' }),
    );
    await waitFor(() => expect(setEnabledFn).toHaveBeenCalledWith(true));
    await waitFor(() =>
      expect(
        screen
          .getByRole('switch', { name: 'Bật tích hợp LMS' })
          .getAttribute('aria-checked'),
      ).toBe('true'),
    );
  });

  it('máy chủ chưa có khoá: cảnh báo', async () => {
    ltiFn.mockResolvedValue(
      state({
        tool: {
          launchUrl: null,
          loginUrl: null,
          jwksUrl: null,
          keyConfigured: false,
        },
      }),
    );
    render(<SystemLti />);
    expect(await screen.findByText('Máy chủ chưa có khoá LTI')).toBeTruthy();
  });

  it('tắt một LMS gửi lại cấu hình với enabled=false', async () => {
    ltiFn.mockResolvedValue(state());
    updateFn.mockResolvedValue(platform({ enabled: false }));
    render(<SystemLti />);
    fireEvent.click(
      await screen.findByRole('switch', { name: 'Bật Moodle HCMUS' }),
    );
    await waitFor(() =>
      expect(updateFn).toHaveBeenCalledWith(
        'p-1',
        expect.objectContaining({ enabled: false, deploymentIds: ['1'] }),
      ),
    );
    expect(await screen.findByText('Đã tắt')).toBeTruthy();
  });

  it('thêm LMS: báo lỗi ở ô khi thiếu, 409 hiện dưới Client ID', async () => {
    ltiFn.mockResolvedValue(state({ platforms: [] }));
    createFn.mockRejectedValue(
      new ApiError(409, 'LTI_PLATFORM_EXISTS', 'trùng'),
    );
    render(<SystemLti />);
    fireEvent.click(await screen.findByRole('button', { name: 'Thêm LMS' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));
    expect(within(dialog).getAllByText('Bắt buộc.').length).toBeGreaterThan(3);
    expect(createFn).not.toHaveBeenCalled();

    const fill = (label: string, value: string) =>
      fireEvent.change(within(dialog).getByLabelText(label), {
        target: { value },
      });
    fill('Tên hiển thị', 'Canvas HCMUS');
    fill('Platform ID (issuer)', 'https://canvas.instructure.com');
    fill('Client ID', '10000000000001');
    fill('Deployment ID', '12:abc\n13:def');
    fill(
      'Authentication request URL',
      'https://sso.canvaslms.com/api/lti/authorize_redirect',
    );
    fill('Access token URL', 'https://sso.canvaslms.com/login/oauth2/token');
    fill(
      'Public keyset URL',
      'https://sso.canvaslms.com/api/lti/security/jwks',
    );
    fill('Tên miền email', '@HCMUS.edu.vn');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));
    await waitFor(() =>
      expect(createFn).toHaveBeenCalledWith(
        expect.objectContaining({
          deploymentIds: ['12:abc', '13:def'],
          emailDomains: ['hcmus.edu.vn'],
        }),
      ),
    );
    expect(
      await within(dialog).findByText(
        'Đã có LMS với Platform ID và Client ID này.',
      ),
    ).toBeTruthy();
  });

  it('xoá LMS có xác nhận', async () => {
    ltiFn.mockResolvedValue(state());
    removeFn.mockResolvedValue(undefined);
    render(<SystemLti />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Xoá Moodle HCMUS' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Xoá LMS' }));
    await waitFor(() => expect(removeFn).toHaveBeenCalledWith('p-1'));
    expect(await screen.findByText('Chưa có LMS nào')).toBeTruthy();
  });

  it('LMS tự khai báo: hiện người khai báo, tắt được dù không có tên miền email', async () => {
    const mine = platform({
      name: 'Moodle nhóm CSC10004',
      status: 'SELF_DECLARED',
      verifiedAt: null,
      ownerId: 'a-1',
      ownerName: 'Nguyễn Thu Hà',
      emailDomains: [],
    });
    ltiFn.mockResolvedValue(state({ platforms: [mine] }));
    updateFn.mockResolvedValue({ ...mine, enabled: false });
    render(<SystemLti />);
    expect(await screen.findByText('Nguyễn Thu Hà')).toBeTruthy();
    expect(screen.getByText('Tự khai báo')).toBeTruthy();
    fireEvent.click(
      screen.getByRole('switch', { name: 'Bật Moodle nhóm CSC10004' }),
    );
    await waitFor(() =>
      expect(updateFn).toHaveBeenCalledWith(
        'p-1',
        expect.objectContaining({ enabled: false, emailDomains: [] }),
      ),
    );
  });

  it('validateLtiDraft: URL, tên miền', () => {
    const base = {
      vendor: 'OTHER' as const,
      name: 'LMS',
      issuer: 'ftp://x',
      clientId: 'c',
      deploymentIds: '1',
      authUrl: 'https://a',
      tokenUrl: 'https://a',
      jwksUrl: 'https://a',
      emailDomains: 'not a domain',
      enabled: true,
    };
    const r = validateLtiDraft(base);
    expect('errors' in r && r.errors).toMatchObject({
      issuer: expect.any(String),
      emailDomains: expect.stringContaining('not a domain'),
    });
  });
});
