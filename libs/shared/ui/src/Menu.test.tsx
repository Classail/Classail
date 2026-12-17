import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocale } from '@classail/web-core/i18n';
import { AriaProvider } from './AriaProvider';
import { Menu, MenuButton, MenuItem, MenuSeparator, SubMenu } from './Menu';

function AccountMenu({
  onSettings = () => undefined,
  onLanguage = () => undefined,
}: {
  onSettings?: () => void;
  onLanguage?: (v: 'vi' | 'en') => void;
}) {
  return (
    <AriaProvider>
      <Menu trigger={<MenuButton aria-label="Tài khoản: Hà">Hà</MenuButton>}>
        <MenuItem onAction={onSettings}>Cài đặt</MenuItem>
        <MenuItem isDisabled>Đăng ký tổ chức</MenuItem>
        <SubMenu
          label="Ngôn ngữ"
          options={[
            { id: 'vi', label: 'Tiếng Việt' },
            { id: 'en', label: 'English' },
          ]}
          value="vi"
          onChange={onLanguage}
        />
        <MenuSeparator />
        <MenuItem>Trợ giúp</MenuItem>
        <MenuItem>Đăng xuất</MenuItem>
      </Menu>
    </AriaProvider>
  );
}

const focused = () => document.activeElement;

describe('Menu (React Aria)', () => {
  beforeEach(() => act(() => useLocale.setState({ locale: 'vi' })));

  it('nút mở có aria-haspopup, aria-expanded; Enter mở menu và đưa con trỏ vào mục đầu', async () => {
    const user = userEvent.setup();
    render(<AccountMenu />);
    const trigger = screen.getByRole('button', { name: 'Tài khoản: Hà' });
    expect(trigger).toHaveAttribute('aria-haspopup', 'true');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    await user.tab();
    expect(focused()).toBe(trigger);
    await user.keyboard('{Enter}');

    // Menu lấy tên đọc từ nút mở.
    expect(screen.getByRole('menu', { name: 'Tài khoản: Hà' })).toBeVisible();
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(focused()).toBe(screen.getByRole('menuitem', { name: 'Cài đặt' }));
  });

  it('mũi tên, Home, End chuyển mục, bỏ qua mục bị khoá; gõ chữ nhảy tới mục', async () => {
    const user = userEvent.setup();
    render(<AccountMenu />);
    await user.tab();
    await user.keyboard('{Enter}');

    await user.keyboard('{ArrowDown}');
    expect(focused()).toBe(screen.getByRole('menuitem', { name: 'Ngôn ngữ' }));
    await user.keyboard('{End}');
    expect(focused()).toBe(screen.getByRole('menuitem', { name: 'Đăng xuất' }));
    await user.keyboard('{Home}');
    expect(focused()).toBe(screen.getByRole('menuitem', { name: 'Cài đặt' }));
    await user.keyboard('{ArrowUp}');
    expect(focused()).toBe(screen.getByRole('menuitem', { name: 'Đăng xuất' }));
    await user.keyboard('Tr');
    expect(focused()).toBe(screen.getByRole('menuitem', { name: 'Trợ giúp' }));
    expect(
      screen.getByRole('menuitem', { name: 'Đăng ký tổ chức' }),
    ).toHaveAttribute('aria-disabled', 'true');
  });

  it('Esc đóng menu và trả con trỏ về nút mở', async () => {
    const user = userEvent.setup();
    render(<AccountMenu />);
    const trigger = screen.getByRole('button', { name: 'Tài khoản: Hà' });
    await user.tab();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menu')).toBeVisible();
    await user.keyboard('{ArrowDown}');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    // React Aria trả con trỏ ở khung hình kế tiếp (requestAnimationFrame).
    await waitFor(() => expect(focused()).toBe(trigger));
  });

  it('bấm chuột mở menu, bấm lần nữa vào nút mở thì đóng', async () => {
    const user = userEvent.setup();
    render(<AccountMenu />);
    const trigger = screen.getByRole('button', { name: 'Tài khoản: Hà' });
    await user.click(trigger);
    expect(screen.getByRole('menu')).toBeVisible();
    await user.click(trigger);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('Enter trên mục gọi onAction rồi đóng menu', async () => {
    const user = userEvent.setup();
    const onSettings = jest.fn();
    render(<AccountMenu onSettings={onSettings} />);
    await user.tab();
    await user.keyboard('{Enter}');
    await user.keyboard('{Enter}');
    expect(onSettings).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('menu con: mũi tên phải mở, mục chọn một có aria-checked, mũi tên trái quay lại', async () => {
    const user = userEvent.setup();
    const onLanguage = jest.fn();
    render(<AccountMenu onLanguage={onLanguage} />);
    await user.tab();
    await user.keyboard('{Enter}{ArrowDown}{ArrowRight}');

    const sub = screen.getByRole('menu', { name: 'Ngôn ngữ' });
    expect(sub).toBeVisible();
    expect(
      screen.getByRole('menuitemradio', { name: 'Tiếng Việt' }),
    ).toHaveAttribute('aria-checked', 'true');
    expect(
      screen.getByRole('menuitemradio', { name: 'English' }),
    ).toHaveAttribute('aria-checked', 'false');

    await user.keyboard('{ArrowLeft}');
    expect(screen.queryByRole('menu', { name: 'Ngôn ngữ' })).toBeNull();
    expect(focused()).toBe(screen.getByRole('menuitem', { name: 'Ngôn ngữ' }));

    await user.keyboard('{ArrowRight}{ArrowDown}{Enter}');
    expect(onLanguage).toHaveBeenCalledWith('en');
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('MenuButton có variant thì mang class .btn; title là chú thích khi rê chuột', () => {
    render(
      <AriaProvider>
        <Menu
          trigger={
            <MenuButton variant="ghost" size="sm" title="Thao tác khác">
              Thêm
            </MenuButton>
          }
        >
          <MenuItem>Đổi vai trò</MenuItem>
        </Menu>
      </AriaProvider>,
    );
    const trigger = screen.getByRole('button', { name: 'Thêm' });
    expect(trigger).toHaveClass('btn', 'btn-ghost');
    expect(trigger).toHaveAttribute('title', 'Thao tác khác');
  });

  it('header, footer vẽ trong bảng nổi ngoài menu; width="trigger" rộng bằng nút mở', async () => {
    const user = userEvent.setup();
    render(
      <AriaProvider>
        <Menu
          width="trigger"
          header={<p>ha@hcmus.edu.vn</p>}
          footer={<p>Quản trị cuối cùng</p>}
          trigger={<MenuButton aria-label="Tài khoản: Hà">Hà</MenuButton>}
        >
          <MenuItem>Cài đặt</MenuItem>
        </Menu>
      </AriaProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Tài khoản: Hà' }));
    const menu = screen.getByRole('menu');
    const panel = screen.getByRole('dialog');
    expect(panel).toHaveClass('menu-panel');
    expect(panel.style.width).toBe('var(--trigger-width)');
    expect(panel).toHaveTextContent('ha@hcmus.edu.vn');
    expect(panel).toHaveTextContent('Quản trị cuối cùng');
    // Header, footer không phải mục menu.
    expect(menu).not.toHaveTextContent('ha@hcmus.edu.vn');
    expect(menu).not.toHaveTextContent('Quản trị cuối cùng');
    expect(screen.getAllByRole('menuitem')).toHaveLength(1);
  });

  it('mặc định là modal: có lớp phủ; isNonModal thì không phủ, không khoá cuộn và bấm nút khác vẫn ăn', async () => {
    const user = userEvent.setup();
    const onOther = jest.fn();
    function RowMenus({ nonModal }: { nonModal?: boolean }) {
      return (
        <AriaProvider>
          <Menu
            isNonModal={nonModal}
            trigger={<MenuButton aria-label="Thao tác khác: Hà">…</MenuButton>}
          >
            <MenuItem>Đổi vai trò</MenuItem>
          </Menu>
          <button type="button" onClick={onOther}>
            Thao tác khác: Minh
          </button>
        </AriaProvider>
      );
    }

    const modal = render(<RowMenus />);
    await user.click(screen.getByRole('button', { name: 'Thao tác khác: Hà' }));
    expect(screen.getByRole('menu')).toBeVisible();
    // Bảng modal của React Aria: lớp phủ trong suốt và khoá cuộn trang.
    expect(screen.getByTestId('underlay')).toBeInTheDocument();
    expect(document.documentElement.style.overflow).toBe('hidden');
    await user.keyboard('{Escape}');
    expect(document.documentElement.style.overflow).toBe('');
    modal.unmount();

    render(<RowMenus nonModal />);
    await user.click(screen.getByRole('button', { name: 'Thao tác khác: Hà' }));
    expect(screen.getByRole('menu')).toBeVisible();
    expect(screen.queryByTestId('underlay')).toBeNull();
    expect(document.documentElement.style.overflow).toBe('');

    // Bấm nút của dòng khác: menu đóng và nút đó vẫn nhận lần bấm.
    await user.click(
      screen.getByRole('button', { name: 'Thao tác khác: Minh' }),
    );
    expect(onOther).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('chuỗi dựng sẵn của React Aria theo ngôn ngữ đang chọn, không lọt tiếng Anh khi chọn tiếng Việt', async () => {
    const user = userEvent.setup();
    render(<AccountMenu />);
    await user.click(screen.getByRole('button', { name: 'Tài khoản: Hà' }));
    // Nút ẩn cuối bảng nổi cho trình đọc màn hình (DismissButton).
    expect(
      screen.getAllByRole('button', { name: 'Đóng', hidden: true }).length,
    ).toBeGreaterThan(0);
    expect(
      screen.queryAllByRole('button', { name: 'Dismiss', hidden: true }),
    ).toHaveLength(0);

    act(() => useLocale.setState({ locale: 'en' }));
    expect(
      screen.getAllByRole('button', { name: 'Dismiss', hidden: true }).length,
    ).toBeGreaterThan(0);
  });
});
