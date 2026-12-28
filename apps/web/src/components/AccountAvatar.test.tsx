import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render } from '@testing-library/react';
import { AVATAR_PRESETS, type MeResponse } from '@classail/contracts';
import { useSession } from '@classail/web-core/session';
import { AccountAvatar, MyAvatar, avatarPresetUrl } from './AccountAvatar';

const name = 'Trần Minh Anh';
const image = (url: string, expiresAt = '2099-01-01T00:00:00.000Z') => ({
  kind: 'IMAGE' as const,
  url,
  expiresAt,
});

describe('AccountAvatar (RB-150)', () => {
  it('chưa có ảnh hay API bản cũ: chữ cái đầu', () => {
    const { container, rerender } = render(<AccountAvatar name={name} />);
    expect(container).toHaveTextContent('MA');
    rerender(<AccountAvatar name={name} avatar={null} size={28} />);
    expect(container).toHaveTextContent('MA');
    expect(container.querySelector('img')).toBeNull();
  });

  it('ảnh lỗi thì về chữ cái đầu; URL mới thì hiện lại ảnh', () => {
    const { container, rerender } = render(
      <AccountAvatar name={name} avatar={image('https://kho/1.webp')} />,
    );
    const img = container.querySelector('img') as HTMLImageElement;
    expect(img.src).toBe('https://kho/1.webp');
    fireEvent.error(img);
    expect(container).toHaveTextContent('MA');
    rerender(
      <AccountAvatar name={name} avatar={image('https://kho/2.webp')} />,
    );
    expect(container.querySelector('img')?.src).toBe('https://kho/2.webp');
  });

  it('mỗi mã ảnh có sẵn có một tệp SVG vuông, không gọi tài nguyên ngoài', () => {
    for (const preset of AVATAR_PRESETS) {
      const file = join(__dirname, '../../public', avatarPresetUrl(preset));
      expect(existsSync(file)).toBe(true);
      const svg = readFileSync(file, 'utf8');
      expect(svg).toContain('width="512" height="512" viewBox="0 0 64 64"');
      expect(svg).not.toMatch(/gradient|filter|href|<script|<image/i);
    }
  });
});

describe('MyAvatar', () => {
  it('chỉ tải lại hồ sơ khi ảnh lỗi vì URL ký đã hết hạn, không gọi dồn', () => {
    const load = jest.fn();
    const show = (avatar: MeResponse['avatar']) =>
      useSession.setState({
        me: { id: 'a', name, avatar } as MeResponse,
        load,
      });
    show(image('https://kho/con-han.webp'));
    const { container, rerender } = render(<MyAvatar />);
    const fail = () =>
      fireEvent.error(container.querySelector('img') as HTMLImageElement);
    fail();
    expect(load).not.toHaveBeenCalled();
    for (const n of [1, 2]) {
      show(image(`https://kho/het-han-${n}.webp`, '2020-01-01T00:00:00.000Z'));
      rerender(<MyAvatar />);
      fail();
    }
    expect(load).toHaveBeenCalledTimes(1);
  });
});
