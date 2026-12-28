// Điều hướng ở các màn học bên trong (Lịch sử, Điểm của tôi, kết quả bài) còn giữ khung cũ (DESIGN.md §3b): điện thoại
// không có thanh tab dưới, mọi mục nằm trong drawer mở bằng ☰; máy tính dùng thanh bên. Các trang chính dùng đầu trang
// năm tab, xem public-nav.spec.ts.
import { expect, test } from '@playwright/test';
import { loginAs } from './support/fixtures';

test.describe('điện thoại: drawer ☰', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('mở drawer rồi vào Điểm của tôi; mục đang mở được đánh dấu', async ({
    context,
    page,
  }) => {
    await loginAs(context, 'trang');
    await page.goto('/learn/history');
    await expect(page.getByRole('navigation')).toHaveCount(0);

    const burger = page.getByRole('button', { name: 'Mở menu' });
    await expect(burger).toHaveAttribute('aria-haspopup', 'dialog');
    await expect(burger).toHaveAttribute('aria-expanded', 'false');
    await burger.click();
    const drawer = page.getByRole('dialog', { name: 'Menu' });
    await expect(drawer).toBeVisible();
    await expect(burger).toHaveAttribute('aria-expanded', 'true');
    await expect(drawer.getByRole('link', { name: 'Lịch sử' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    await drawer.getByRole('link', { name: 'Điểm của tôi' }).click();
    await expect(page).toHaveURL(/\/learn\/grades$/);
    await expect(page.getByRole('dialog', { name: 'Menu' })).toBeHidden();

    await page.getByRole('button', { name: 'Mở menu' }).click();
    await expect(
      page
        .getByRole('dialog', { name: 'Menu' })
        .getByRole('link', { name: 'Điểm của tôi' }),
    ).toHaveAttribute('aria-current', 'page');
  });

  test('Nhập mã PIN tham gia trong drawer dẫn tới trang nhập mã', async ({
    context,
    page,
  }) => {
    await loginAs(context, 'trang');
    await page.goto('/learn/history');
    await page.getByRole('button', { name: 'Mở menu' }).click();
    await page
      .getByRole('dialog', { name: 'Menu' })
      .getByRole('link', { name: 'Nhập mã PIN tham gia' })
      .click();
    await expect(page).toHaveURL(/\/join$/);
    await expect(page.getByLabel('Mã PIN')).toBeVisible();
  });

  test('bàn phím: focus trong drawer, Esc, lớp phủ, nút Đóng trả focus về ☰', async ({
    context,
    page,
  }) => {
    await loginAs(context, 'trang');
    await page.goto('/learn/history');
    const burger = page.getByRole('button', { name: 'Mở menu' });
    const drawer = page.getByRole('dialog', { name: 'Menu' });

    await burger.focus();
    await page.keyboard.press('Enter');
    await expect(drawer).toBeVisible();
    // Tab đi hết các mục rồi quay về đầu drawer, không ra ngoài.
    for (let i = 0; i < 10; i++) {
      await page.keyboard.press('Tab');
      await expect(drawer.locator(':focus')).toHaveCount(1);
    }
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(burger).toBeFocused();

    await burger.click();
    await expect(drawer).toBeVisible();
    await page.mouse.click(360, 400);
    await expect(drawer).toBeHidden();
    await expect(burger).toBeFocused();

    await burger.click();
    await drawer.getByRole('button', { name: 'Đóng menu' }).click();
    await expect(drawer).toBeHidden();
    await expect(burger).toBeFocused();
  });

  test('Tài khoản trong drawer mở hộp Cài đặt, drawer đóng', async ({
    context,
    page,
  }) => {
    await loginAs(context, 'trang');
    await page.goto('/learn/history');
    await page.getByRole('button', { name: 'Mở menu' }).click();
    await page
      .getByRole('dialog', { name: 'Menu' })
      .getByRole('button', { name: 'Tài khoản', exact: true })
      .click();
    const settings = page.getByRole('dialog', { name: 'Cài đặt' });
    await expect(settings).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Menu' })).toBeHidden();
    // Focus vào hộp Cài đặt, không bị drawer kéo về nút ☰.
    await expect(settings.locator(':focus')).toHaveCount(1);
  });

  test('Thông báo, Kết quả bài có ☰; vào lớp bằng mã thì không', async ({
    context,
    page,
  }) => {
    await loginAs(context, 'trang');
    await page.goto('/notifications');
    await expect(page.getByRole('button', { name: 'Mở menu' })).toBeVisible();

    // Bài CSC10001 của seed đã chốt, người học xem được kết quả.
    await page.goto('/learn');
    await page.getByText('Xem kết quả').first().click();
    await expect(page).toHaveURL(/\/result$/);
    await expect(page.getByRole('button', { name: 'Mở menu' })).toBeVisible();

    await page.goto('/learn/join-class');
    await expect(page.getByRole('main')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Mở menu' })).toHaveCount(0);
  });
});

test('máy tính: thanh bên của màn Lịch sử dẫn về Trang chủ và Nhóm', async ({
  context,
  page,
}) => {
  await loginAs(context, 'trang');
  await page.goto('/learn/history');
  await expect(page.getByRole('button', { name: 'Mở menu' })).toHaveCount(0);
  const side = page.getByRole('navigation', { name: 'Điều hướng' });
  await expect(
    side.getByRole('link', {
      name: /^(Trang chủ|Nhóm|Điểm của tôi|Lịch sử)$/,
    }),
  ).toHaveText(['Trang chủ', 'Nhóm', 'Điểm của tôi', 'Lịch sử']);
  await side.getByRole('link', { name: 'Nhóm' }).click();
  await expect(page).toHaveURL(/\/groups$/);
});

// Mục đang chọn (DESIGN.md §2b): viên có viền đều bốn cạnh, không vạch trái; hộp Cài đặt nền trắng nên viên nền cát.
test('máy tính: mục đang chọn là viên trắng ở thanh bên, viên cát ở hộp Cài đặt', async ({
  context,
  page,
}) => {
  await loginAs(context, 'trang');
  await page.goto('/learn/history');
  const side = page.getByRole('navigation', { name: 'Điều hướng' });
  const active = side.getByRole('link', { name: 'Lịch sử' });
  await expect(active).toHaveAttribute('aria-current', 'page');
  await expect(active).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(active).toHaveCSS(
    'box-shadow',
    'rgb(232, 217, 188) 0px 0px 0px 1.5px inset',
  );
  const other = side.getByRole('link', { name: 'Nhóm' });
  await other.hover();
  await expect(other).toHaveCSS('background-color', 'rgb(239, 227, 203)');

  await page.goto('/?settings=appearance');
  const list = page.getByRole('dialog').getByRole('navigation');
  await expect(list.locator('[aria-current="true"]')).toHaveCSS(
    'background-color',
    'rgb(247, 239, 223)',
  );
  const item = list.getByRole('button', { name: 'Ngôn ngữ' });
  await item.hover();
  await expect(item).toHaveCSS('background-color', 'rgb(251, 246, 234)');
});
