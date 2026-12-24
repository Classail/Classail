// Đầu trang của các trang ngoài khu làm việc (SCRUM-412, màn MG-03, MG-12): tab Trang chủ, Cộng đồng và một nút Vào làm
// việc mở giao diện dùng gần nhất.
import { expect, test } from '@playwright/test';
import { loginAs } from './support/fixtures';

test('khách chuyển giữa Trang chủ và Cộng đồng bằng tab', async ({ page }) => {
  await page.goto('/');
  const tabs = page.getByRole('navigation', { name: 'Điều hướng' });
  await expect(tabs.getByRole('link', { name: 'Trang chủ' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await tabs.getByRole('link', { name: 'Cộng đồng' }).click();
  await expect(page).toHaveURL(/\/explore$/);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Cộng đồng' }),
  ).toBeVisible();
  await expect(tabs.getByRole('link', { name: 'Cộng đồng' })).toHaveAttribute(
    'aria-current',
    'page',
  );
});

test('Vào làm việc mở giao diện dùng gần nhất', async ({ context, page }) => {
  await loginAs(context, 'trang');
  await page.goto('/learn/history');
  await expect(
    page.getByRole('navigation').getByRole('link', { name: 'Lịch sử' }),
  ).toBeVisible();

  await page.goto('/');
  const banner = page.getByRole('banner');
  await expect(banner.getByRole('link', { name: 'Người học' })).toHaveCount(0);
  await expect(banner.getByRole('link', { name: 'Giảng viên' })).toHaveCount(0);
  await banner.getByRole('link', { name: 'Vào làm việc' }).click();
  await expect(page).toHaveURL(/\/learn$/);
});

test.describe('điện thoại', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('☰ có tab và lối đăng nhập, chọn mục thì đóng', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Mở menu' }).click();
    const menu = page.getByRole('dialog', { name: 'Menu' });
    await expect(menu.getByRole('link', { name: 'Đăng nhập' })).toBeVisible();
    await menu.getByRole('link', { name: 'Cộng đồng' }).click();
    await expect(page).toHaveURL(/\/explore$/);
    await expect(menu).toBeHidden();
  });
});
