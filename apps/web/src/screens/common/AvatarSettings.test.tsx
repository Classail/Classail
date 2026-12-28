import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { MeResponse } from '@classail/contracts';
import { useSession } from '@classail/web-core/session';
import { cropToFile } from '../../lib/avatarCrop';
import { AvatarSettings } from './AvatarSettings';

const apiMock = jest.fn();
jest.mock('@classail/web-core/api', () => ({
  ...jest.requireActual('@classail/web-core/api'),
  api: (...a: unknown[]) => apiMock(...a),
}));
jest.mock('../../lib/useIsMobile', () => ({ useIsMobile: () => false }));
let provider: 'google' | 'azure' | null = 'google';
jest.mock('@classail/web-core/supabase', () => ({
  ...jest.requireActual('@classail/web-core/supabase'),
  getPhotoProvider: async () => provider,
}));
// jsdom không có canvas: phần cắt thật kiểm ở trình duyệt.
jest.mock('../../lib/avatarCrop', () => ({
  ...jest.requireActual('../../lib/avatarCrop'),
  cropToFile: jest.fn(),
}));

const photo = {
  url: 'https://kho/google.webp',
  expiresAt: '2099-01-01T00:00:00.000Z',
};
const google = {
  id: 'acc-1',
  name: 'Trần Minh Anh',
  avatar: { kind: 'IMAGE', ...photo },
  avatarChoice: 'PROVIDER',
  providerAvatar: photo,
} as MeResponse;
const none = {
  ...google,
  avatar: null,
  providerAvatar: null,
} as MeResponse;

function Screen() {
  const me = useSession((s) => s.me);
  return me && <AvatarSettings me={me} />;
}
async function open(me: MeResponse) {
  useSession.setState({ me });
  render(<Screen />);
  await act(async () => undefined);
  fireEvent.click(screen.getByRole('button', { name: 'Đổi ảnh' }));
  return within(screen.getByRole('dialog', { name: 'Đổi ảnh đại diện' }));
}
const button = (name: string) => screen.getByRole('button', { name });
const pickFile = async (file: File) => {
  await act(async () => {
    fireEvent.change(screen.getByTestId('avatar-file'), {
      target: { files: [file] },
    });
  });
};
const sized = (file: File, size: number) =>
  Object.defineProperty(file, 'size', { value: size });

beforeEach(() => {
  apiMock.mockReset();
  provider = 'google';
  URL.createObjectURL = jest.fn(() => 'blob:anh');
  URL.revokeObjectURL = jest.fn();
  Object.defineProperties(HTMLImageElement.prototype, {
    decode: {
      configurable: true,
      writable: true,
      value: async () => undefined,
    },
    naturalWidth: { configurable: true, get: () => 1600 },
    naturalHeight: { configurable: true, get: () => 900 },
  });
});

describe('Đổi ảnh đại diện (BR-50, RB-150)', () => {
  it('chọn ảnh có sẵn chỉ xem trước; bấm Lưu thay đổi mới gửi', async () => {
    const box = await open(google);
    expect(button('Lưu thay đổi')).toBeDisabled();
    expect(box.queryByRole('button', { name: 'Dùng ảnh Google' })).toBeNull();
    fireEvent.click(box.getByRole('radio', { name: 'Hải đăng' }));
    expect(box.getByText('Hải đăng, chưa lưu')).toBeInTheDocument();
    expect(apiMock).not.toHaveBeenCalled();

    const updated = {
      ...google,
      avatar: { kind: 'PRESET', preset: 'avatar-02' },
      avatarChoice: 'PRESET',
    } as MeResponse;
    apiMock.mockResolvedValue(updated);
    await act(async () => void fireEvent.click(button('Lưu thay đổi')));
    expect(apiMock).toHaveBeenCalledWith('/me/avatar', {
      method: 'PUT',
      body: { choice: 'PRESET', preset: 'avatar-02' },
    });
    expect(useSession.getState().me).toBe(updated);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(
      screen.getByText('Đang dùng ảnh có sẵn: Hải đăng'),
    ).toBeInTheDocument();
  });

  it('chọn lại ảnh đang dùng thì không còn gì để lưu', async () => {
    const box = await open(google);
    fireEvent.click(box.getByRole('radio', { name: 'Cua' }));
    fireEvent.click(box.getByRole('button', { name: 'Dùng ảnh Google' }));
    expect(box.getByText('Đang dùng ảnh Google')).toBeInTheDocument();
    expect(button('Lưu thay đổi')).toBeDisabled();
  });

  it('gỡ ảnh: xem trước chữ cái đầu, lưu bằng DELETE; lỗi thì giữ hộp và báo', async () => {
    const box = await open(google);
    fireEvent.click(box.getByRole('button', { name: 'Gỡ ảnh' }));
    expect(box.getByText('MA')).toBeInTheDocument();
    expect(box.queryByRole('button', { name: 'Gỡ ảnh' })).toBeNull();
    apiMock.mockRejectedValue(new Error('x'));
    await act(async () => void fireEvent.click(button('Lưu thay đổi')));
    expect(apiMock).toHaveBeenCalledWith('/me/avatar', { method: 'DELETE' });
    expect(box.getByRole('alert')).toHaveTextContent('Chưa lưu được ảnh');
    expect(useSession.getState().me).toBe(google);
  });

  it('tài khoản Microsoft, tài khoản nối cả hai và tài khoản chưa có ảnh', async () => {
    provider = 'azure';
    const box = await open({ ...google, avatar: null, avatarChoice: 'NONE' });
    expect(
      box.getByRole('button', { name: 'Dùng ảnh Microsoft' }),
    ).toBeInTheDocument();
    expect(box.queryByRole('button', { name: 'Gỡ ảnh' })).toBeNull();
    act(() => useSession.setState({ me: none }));
    expect(box.queryByRole('button', { name: /^Dùng ảnh/ })).toBeNull();
    expect(
      box.getByText('Chưa có ảnh, đang hiện chữ cái đầu của tên'),
    ).toBeInTheDocument();
  });

  it('báo ngay ảnh quá nặng, sai loại, tệp không phải ảnh; không gửi gì', async () => {
    const box = await open(google);
    const alert = () => box.getByRole('alert').textContent;
    await pickFile(
      sized(
        new File(['x'], 'a.png', { type: 'image/png' }),
        15.8 * 1024 * 1024,
      ),
    );
    expect(alert()).toContain('Ảnh này nặng 15,8 MB, quá mức 15 MB.');
    await pickFile(new File(['x'], 'a.gif', { type: 'image/gif' }));
    expect(alert()).toContain('Classail chưa nhận ảnh GIF.');
    await pickFile(new File(['x'], 'de.pdf', { type: 'application/pdf' }));
    expect(alert()).toContain('Tệp này không phải ảnh.');
    expect(apiMock).not.toHaveBeenCalled();
  });

  it('đang mở ảnh thì nút tải ảnh báo và khoá; mở xong thì sang chỉnh khung', async () => {
    const box = await open(google);
    let finish: () => void = () => undefined;
    HTMLImageElement.prototype.decode = () =>
      new Promise((resolve) => (finish = resolve));
    await pickFile(new File(['x'], 'IMG_1.heic', { type: 'image/heic' }));
    expect(box.getByRole('button', { name: 'Đang mở ảnh…' })).toBeDisabled();
    await act(async () => finish());
    expect(
      screen.getByRole('dialog', { name: 'Chỉnh khung ảnh' }),
    ).toBeInTheDocument();
    expect(button('Chọn ảnh khác')).toBeEnabled();
  });

  it('tải ảnh lên: chỉnh khung bằng phím mũi tên và nút phóng to rồi lưu ngay', async () => {
    await open(google);
    await pickFile(new File(['x'], 'a.jpg', { type: 'image/jpeg' }));
    const crop = within(
      screen.getByRole('dialog', { name: 'Chỉnh khung ảnh' }),
    );
    fireEvent.click(crop.getByRole('button', { name: 'Phóng to' }));
    fireEvent.keyDown(crop.getByLabelText('Vùng chỉnh ảnh'), {
      key: 'ArrowRight',
    });
    const file = new File(['y'], 'avatar.jpg', { type: 'image/jpeg' });
    jest.mocked(cropToFile).mockResolvedValue(file);
    apiMock.mockResolvedValue({ ...google, avatarChoice: 'UPLOAD' });
    await act(async () => void fireEvent.click(button('Lưu ảnh')));
    const [, view, transparent] = jest.mocked(cropToFile).mock.calls[0];
    expect(view.zoom).toBeCloseTo(1.1);
    expect(view.x).toBeLessThan(800);
    expect(transparent).toBe(false);
    const [path, options] = apiMock.mock.calls[0];
    expect(path).toBe('/me/avatar/image');
    expect(options.query).toEqual({ source: 'UPLOAD' });
    expect((options.body as FormData).get('file')).toBe(file);
    expect(screen.getByText('Đang dùng ảnh bạn tải lên')).toBeInTheDocument();
  });

  it('mở hộp khi URL ảnh sắp hết hạn thì tải lại hồ sơ; còn hạn thì không', async () => {
    const load = jest.fn().mockResolvedValue(null);
    useSession.setState({ load });
    await open(google);
    expect(load).not.toHaveBeenCalled();
    fireEvent.click(button('Huỷ'));
    act(() =>
      useSession.setState({
        me: {
          ...google,
          avatar: { kind: 'PRESET', preset: 'avatar-01' },
          avatarChoice: 'PRESET',
          providerAvatar: { ...photo, expiresAt: '2020-01-01T00:00:00.000Z' },
        },
      }),
    );
    fireEvent.click(button('Đổi ảnh'));
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('huỷ ở bước chỉnh khung thì về hộp chọn ảnh', async () => {
    await open(google);
    await pickFile(new File(['x'], 'a.jpg', { type: 'image/jpeg' }));
    fireEvent.click(button('Huỷ'));
    expect(
      screen.getByRole('dialog', { name: 'Đổi ảnh đại diện' }),
    ).toBeInTheDocument();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:anh');
  });
});
