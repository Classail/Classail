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
import SystemLti, {
  lostLinks,
  validateLtiDraft,
  verifyWarnings,
} from './SystemLti';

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

  it('sửa sang LMS khác: báo trước liên kết cũ sẽ bị xoá (SCRUM-404)', async () => {
    ltiFn.mockResolvedValue(state());
    render(<SystemLti />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Sửa Moodle HCMUS' }),
    );
    const type = (label: string, value: string) =>
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    const issuer = 'https://courses.fit.hcmus.edu.vn';
    expect(screen.queryByText('Lưu sẽ xoá liên kết cũ')).toBeNull();
    type('Client ID', 'khac');
    expect(screen.getByText(/xoá 12 ghép tài khoản\. Người học/)).toBeTruthy();
    type('Platform ID (issuer)', 'https://lms.hcmus.edu.vn');
    expect(
      screen.getByText(/12 ghép tài khoản và 3 liên kết hoạt động/),
    ).toBeTruthy();
    type('Platform ID (issuer)', `${issuer}/`);
    type('Client ID', 'abc');
    expect(screen.queryByText('Lưu sẽ xoá liên kết cũ')).toBeNull();
  });

  it('lostLinks: LMS chưa ai mở thì không cảnh báo', () => {
    const p = platform({ linkedUsers: 0, resourceLinks: 0 });
    expect(
      lostLinks(p, { ...p, issuer: 'https://lms.hcmus.edu.vn' }),
    ).toBeNull();
    expect(lostLinks(p, { ...p, clientId: 'khac' })).toBeNull();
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

  it('xác minh LMS tự khai báo: bắt buộc tên miền email, cảnh báo địa chỉ khác máy chủ (RB-137)', async () => {
    const mine = platform({
      name: 'Moodle nhóm CSC10004',
      status: 'SELF_DECLARED',
      verifiedAt: null,
      ownerId: 'a-1',
      ownerName: 'Nguyễn Thu Hà',
      emailDomains: [],
      jwksUrl: 'https://keys.example.com/certs',
    });
    ltiFn.mockResolvedValue(state({ platforms: [mine] }));
    updateFn.mockResolvedValue({
      ...mine,
      status: 'VERIFIED',
      emailDomains: ['hcmus.edu.vn'],
    });
    render(<SystemLti />);
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Xác minh Moodle nhóm CSC10004',
      }),
    );
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Địa chỉ nằm ở máy chủ khác')).toBeTruthy();
    expect(within(dialog).getByText(/keys\.example\.com/)).toBeTruthy();
    const submit = within(dialog).getByRole('button', { name: 'Xác minh' });
    fireEvent.click(submit);
    expect(within(dialog).getByText('Bắt buộc.')).toBeTruthy();
    expect(updateFn).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByLabelText('Tên miền email'), {
      target: { value: '@HCMUS.edu.vn' },
    });
    fireEvent.click(submit);
    await waitFor(() =>
      expect(updateFn).toHaveBeenCalledWith(
        'p-1',
        expect.objectContaining({
          status: 'VERIFIED',
          emailDomains: ['hcmus.edu.vn'],
        }),
      ),
    );
    expect(await screen.findByText('Đã xác minh')).toBeTruthy();
  });

  it('bỏ xác minh gửi SELF_DECLARED và không còn tên miền; LMS đội vận hành thêm không có nút này', async () => {
    const mine = platform({ ownerId: 'a-1', ownerName: 'Nguyễn Thu Hà' });
    const ops = platform({ id: 'p-2', name: 'Canvas HCMUS' });
    ltiFn.mockResolvedValue(state({ platforms: [mine, ops] }));
    updateFn.mockResolvedValue({ ...mine, status: 'SELF_DECLARED' });
    render(<SystemLti />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Bỏ xác minh Moodle HCMUS' }),
    );
    expect(
      screen.queryByRole('button', { name: /xác minh Canvas HCMUS/i }),
    ).toBeNull();
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Bỏ xác minh',
      }),
    );
    await waitFor(() =>
      expect(updateFn).toHaveBeenCalledWith(
        'p-1',
        expect.objectContaining({ status: 'SELF_DECLARED', emailDomains: [] }),
      ),
    );
  });

  it('verifyWarnings: tên miền con hợp lệ, tên miền chỉ giống đuôi thì cảnh báo', () => {
    const p = platform();
    expect(verifyWarnings(p, ['hcmus.edu.vn'])).toMatchObject({
      otherHosts: [],
      outside: false,
    });
    expect(verifyWarnings(p, ['us.edu.vn']).outside).toBe(true);
    expect(verifyWarnings(p, []).outside).toBe(false);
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
