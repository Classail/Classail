import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocale } from '@classail/web-core/i18n';
import { Dialog } from './Layout';

const backdrop = () => screen.getByRole('dialog').parentElement as HTMLElement;

describe('Dialog', () => {
  beforeEach(() => act(() => useLocale.setState({ locale: 'vi' })));

  it('closeOnBackdrop: bấm lớp phủ ngoài hộp thì đóng, bấm trong hộp thì không', async () => {
    const onClose = jest.fn();
    render(
      <Dialog title="Nhắc đăng nhập" onClose={onClose} closeOnBackdrop>
        <p>Nội dung</p>
      </Dialog>,
    );
    await userEvent.click(screen.getByText('Nội dung'));
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(backdrop());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('mặc định bấm lớp phủ không đóng (hộp có form không mất chữ khi lỡ tay); Esc vẫn đóng', async () => {
    const onClose = jest.fn();
    render(
      <Dialog title="Sửa tên" onClose={onClose}>
        <p>Nội dung</p>
      </Dialog>,
    );
    await userEvent.click(backdrop());
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
