import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocale } from '@classail/web-core/i18n';
import { AriaProvider } from './AriaProvider';
import { Drawer } from './Drawer';

function Shell({ onPick = () => undefined }: { onPick?: () => void }) {
  return (
    <AriaProvider>
      <Drawer openLabel="Mở menu" label="Menu">
        {(close) => (
          <>
            <button type="button" onClick={close}>
              Đóng menu
            </button>
            <a
              href="#lich-su"
              onClick={(e) => {
                e.preventDefault();
                onPick();
                close();
              }}
            >
              Lịch sử
            </a>
          </>
        )}
      </Drawer>
    </AriaProvider>
  );
}

// Khi drawer mở, phần còn lại của trang bị ẩn khỏi trình đọc màn hình (aria-hidden), kể cả nút ☰.
const burger = () =>
  screen.getByRole('button', { name: 'Mở menu', hidden: true });

describe('Drawer (React Aria)', () => {
  beforeEach(() => act(() => useLocale.setState({ locale: 'vi' })));

  it('nút ☰ có aria-haspopup, aria-expanded theo trạng thái; mở thì focus vào drawer', async () => {
    const user = userEvent.setup();
    render(<Shell />);
    expect(burger()).toHaveAttribute('aria-haspopup', 'dialog');
    expect(burger()).toHaveAttribute('aria-expanded', 'false');

    await user.click(burger());
    const dialog = await screen.findByRole('dialog', { name: 'Menu' });
    expect(burger()).toHaveAttribute('aria-expanded', 'true');
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
  });

  it('Esc đóng drawer và trả focus về nút ☰', async () => {
    const user = userEvent.setup();
    render(<Shell />);
    act(() => burger().focus());
    await user.keyboard('{Enter}');
    await screen.findByRole('dialog', { name: 'Menu' });

    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull(),
    );
    // React Aria trả focus ở khung hình kế tiếp.
    await waitFor(() => expect(burger()).toHaveFocus());
  });

  it('Tab không ra khỏi drawer', async () => {
    const user = userEvent.setup();
    render(<Shell />);
    await user.click(burger());
    const dialog = await screen.findByRole('dialog', { name: 'Menu' });
    for (let i = 0; i < 4; i++) {
      await user.tab();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
  });

  it('chọn mục thì gọi hành động và đóng drawer, focus về nút ☰', async () => {
    const user = userEvent.setup();
    const onPick = jest.fn();
    render(<Shell onPick={onPick} />);
    await user.click(burger());
    await user.click(await screen.findByRole('link', { name: 'Lịch sử' }));
    expect(onPick).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull(),
    );
    // React Aria trả focus ở khung hình kế tiếp.
    await waitFor(() => expect(burger()).toHaveFocus());
  });
});
