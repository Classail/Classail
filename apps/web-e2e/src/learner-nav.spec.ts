// Điều hướng Người học (SCRUM-346, DESIGN.md §3b): điện thoại không có thanh tab dưới, mọi mục nằm trong drawer mở
// bằng nút ☰ ở đầu trang; máy tính dùng thanh bên có Trang chính, Lớp của tôi, Điểm của tôi, Lịch sử.
import { expect, test } from '@playwright/test';
import { loginAs } from './support/fixtures';

test.describe('điện thoại: drawer ☰', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('mở drawer rồi vào Lịch sử; mục đang mở được đánh dấu', async ({
    context,
    page,
  }) => {
    await loginAs(context, 'trang');
    await page.goto('/learn');
    await expect(page.getByRole('navigation')).toHaveCount(0);

    const burger = page.getByRole('button', { name: 'Mở menu' });
    await expect(burger).toHaveAttribute('aria-haspopup', 'dialog');
    await expect(burger).toHaveAttribute('aria-expanded', 'false');
    await burger.click();
    const drawer = page.getByRole('dialog', { name: 'Menu' });
    await expect(drawer).toBeVisible();
    await expect(burger).toHaveAttribute('aria-expanded', 'true');
    await expect(
      drawer.getByRole('link', { name: 'Trang chính' }),
    ).toHaveAttribute('aria-current', 'page');

    await drawer.getByRole('link', { name: 'Lịch sử' }).click();
    await expect(page).toHaveURL(/\/learn\/history$/);
    await expect(page.getByRole('dialog', { name: 'Menu' })).toBeHidden();

    await page.getByRole('button', { name: 'Mở menu' }).click();
    await expect(
      page
        .getByRole('dialog', { name: 'Menu' })
        .getByRole('link', { name: 'Lịch sử' }),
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
    await expect(page).toHaveURL(/\/$/);
    await expect(
      page.getByRole('group', { name: 'Mã PIN 6 số' }),
    ).toBeVisible();
  });

  test('bàn phím: focus trong drawer, Esc, lớp phủ, nút Đóng trả focus về ☰', async ({
    context,
    page,
  }) => {
    await loginAs(context, 'trang');
    await page.goto('/learn');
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
    await page.goto('/learn');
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

test('máy tính: thanh bên có Lớp của tôi, bấm thì tới /learn/classes và mục đó sáng', async ({
  context,
  page,
}) => {
  await loginAs(context, 'trang');
  await page.goto('/learn');
  await expect(page.getByRole('button', { name: 'Mở menu' })).toHaveCount(0);
  const side = page.getByRole('navigation', { name: 'Điều hướng' });
  await expect(
    side.getByRole('link', {
      name: /^(Trang chính|Lớp của tôi|Điểm của tôi|Lịch sử)$/,
    }),
  ).toHaveText(['Trang chính', 'Lớp của tôi', 'Điểm của tôi', 'Lịch sử']);
  await side.getByRole('link', { name: 'Lớp của tôi' }).click();
  await expect(page).toHaveURL(/\/learn\/classes$/);
  await expect(
    page
      .getByRole('navigation', { name: 'Điều hướng' })
      .getByRole('link', { name: 'Lớp của tôi' }),
  ).toHaveAttribute('aria-current', 'page');
});
