// Đầu trang của các trang ngoài khu làm việc (SCRUM-412, màn MG-03, MG-12): tab Trang chủ, Cộng đồng và một nút Vào làm
// việc mở giao diện dùng gần nhất.
import { expect, type Locator, test } from '@playwright/test';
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

// Lỗi SCRUM-440: các phần tử cùng hàng ở trang chủ lệch nhau vài pixel. Đo bằng khung thật vì jsdom không dàn trang.
test('trang chủ trên máy tính: các phần tử cùng hàng thẳng nhau', async ({
  context,
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await loginAs(context, 'ha');
  await page.goto('/');
  const cards = page.locator('.quiz-card');
  await expect(cards.first()).toBeVisible();
  await page.evaluate('document.fonts.ready');

  const box = async (l: Locator) => {
    const b = await l.boundingBox();
    if (!b) throw new Error('phần tử không hiện trên màn');
    return b;
  };
  const boxes = async (l: Locator) => Promise.all((await l.all()).map(box));
  const near = (a: number, b: number) =>
    expect(Math.abs(a - b)).toBeLessThanOrEqual(1);

  // Dòng tác giả của các thẻ cùng hàng, dù tên quiz một hay hai dòng.
  const titles = await boxes(cards.locator('h3'));
  expect(new Set(titles.map((t) => t.height)).size).toBeGreaterThan(1);
  const authors = (await boxes(cards.locator('.quiz-card-author'))).map(
    (a) => a.y,
  );
  near(Math.min(...authors), Math.max(...authors));

  // Ô tìm và nút Tìm cao bằng nhau.
  const search = page.getByRole('search');
  const input = await box(search.getByRole('searchbox'));
  const button = await box(search.getByRole('button', { name: 'Tìm' }));
  near(input.y, button.y);
  near(input.height, button.height);

  // Tên người dùng hiện cạnh ảnh đại diện; mũi tên chạm mép phải của thẻ cuối hàng.
  const account = page
    .getByRole('banner')
    .getByRole('button', { name: 'Tài khoản: Nguyễn Thu Hà' });
  await expect(account.getByText('Nguyễn Thu Hà')).toBeVisible();
  const arrow = await box(account.locator('svg path'));
  const last = await box(cards.last());
  near(arrow.x + arrow.width, last.x + last.width);

  // Màn hẹp dần: thanh đầu trang không tràn, tab không bị các nút bên phải đè.
  for (const width of [1024, 900, 768]) {
    await page.setViewportSize({ width, height: 900 });
    const tab = await box(
      page.getByRole('banner').getByRole('link', { name: 'Cộng đồng' }),
    );
    const work = await box(
      page.getByRole('banner').getByRole('link', { name: 'Vào làm việc' }),
    );
    expect(tab.x + tab.width).toBeLessThanOrEqual(work.x);
    const end = await box(account);
    expect(end.x + end.width).toBeLessThanOrEqual(width);
  }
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
