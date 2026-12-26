// Đầu trang chung (RB-149, màn NH-01, NH-07, NH-08, NH-15): khách có Trang chủ, Cộng đồng; đã đăng nhập có đủ năm tab
// Trang chủ, Cộng đồng, Nhóm, Quiz, Hoạt động; điện thoại dùng ☰. Địa chỉ cũ của hai giao diện dạy, học vẫn mở đúng.
import { expect, test } from '@playwright/test';
import { apiAs, loginAs } from './support/fixtures';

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

test('đã đăng nhập: năm tab, mỗi tab mở trang của mình và được đánh dấu', async ({
  context,
  page,
}) => {
  await loginAs(context, 'ha');
  await page.goto('/');
  const tabs = page
    .getByRole('banner')
    .getByRole('navigation', { name: 'Điều hướng' });
  await expect(tabs.getByRole('link')).toHaveText([
    'Trang chủ',
    'Cộng đồng',
    'Nhóm',
    'Quiz',
    'Hoạt động',
  ]);
  await expect(page.getByRole('link', { name: 'Vào làm việc' })).toHaveCount(0);
  for (const [name, url] of [
    ['Nhóm', /\/groups$/],
    ['Quiz', /\/quizzes$/],
    ['Hoạt động', /\/activities$/],
  ] as const) {
    await tabs.getByRole('link', { name }).click();
    await expect(page).toHaveURL(url);
    await expect(
      page.getByRole('heading', { level: 1, name, exact: true }),
    ).toBeVisible();
    await expect(tabs.getByRole('link', { name })).toHaveAttribute(
      'aria-current',
      'page',
    );
  }
});

test('Trang chủ: bài cần làm, việc đang quản lý và nhóm trong một trang', async ({
  context,
  page,
}) => {
  await loginAs(context, 'trang');
  await page.goto('/');
  await expect(page.getByRole('group', { name: 'Mã PIN 6 số' })).toBeVisible();
  for (const name of ['Bài cần làm', 'Việc bạn quản lý', 'Nhóm của bạn'])
    await expect(page.getByRole('region', { name })).toBeVisible();
  await page
    .getByRole('region', { name: 'Nhóm của bạn' })
    .getByRole('listitem')
    .first()
    .getByRole('link')
    .click();
  await expect(page).toHaveURL(/\/learn\/classes\?id=/);
  await expect(
    page.getByRole('heading', { level: 2, name: 'Bài được giao' }),
  ).toBeVisible();
});

test('địa chỉ danh sách lớp cũ chuyển về Nhóm', async ({ context, page }) => {
  await loginAs(context, 'ha');
  for (const [from, to] of [
    ['/teacher/classes', /\/groups$/],
    ['/learn/classes', /\/groups$/],
    ['/teacher/classes?new=1', /\/groups\/new/],
  ] as const) {
    await page.goto(from);
    await expect(page).toHaveURL(to);
  }
});

test('tạo nhóm: chỉ loại Lớp học chọn được, tạo xong mở nhóm', async ({
  context,
  page,
}) => {
  // Tài khoản không quản lý nhóm nào trong seed, để không chạm hạn mức gói khi chạy lại.
  const api = await apiAs('trang');
  await loginAs(context, 'trang');
  await page.goto('/groups');
  await page.getByRole('link', { name: 'Tạo nhóm' }).click();
  await expect(page.getByRole('radio', { name: /^Lớp học/ })).toBeChecked();
  await expect(page.getByRole('radio', { name: /^Câu lạc bộ/ })).toBeDisabled();
  await page.getByLabel('Tên nhóm').fill('CSC10004 · Ôn thi');
  await page.getByRole('button', { name: 'Tạo nhóm' }).click();
  await expect(page).toHaveURL(/\/teacher\/classes\/[0-9a-f-]{36}$/);
  await expect(
    page.getByRole('heading', { name: 'CSC10004 · Ôn thi' }).first(),
  ).toBeVisible();
  const id = page.url().split('/').pop();
  await api.post(`classes/${id}/archive`);
});

test('Quiz: Thư viện mở bằng tab và bằng địa chỉ', async ({
  context,
  page,
}) => {
  await loginAs(context, 'ha');
  await page.goto('/quizzes');
  await page.getByRole('tab', { name: 'Thư viện' }).click();
  await expect(page).toHaveURL(/\?tab=library$/);
  await expect(
    page.getByRole('link', { name: /^Tự chơi quiz / }).first(),
  ).toBeAttached();
  await page.reload();
  await expect(page.getByRole('tab', { name: 'Thư viện' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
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

  test('đã đăng nhập: ☰ có năm mục; nút Nhập mã PIN mở trang nhập mã', async ({
    context,
    page,
  }) => {
    await loginAs(context, 'trang');
    await page.goto('/');
    await page.getByRole('button', { name: 'Mở menu' }).click();
    const menu = page.getByRole('dialog', { name: 'Menu' });
    await expect(menu.getByRole('navigation').getByRole('link')).toHaveText([
      'Trang chủ',
      'Cộng đồng',
      'Nhóm',
      'Quiz',
      'Hoạt động',
    ]);
    await page.keyboard.press('Escape');
    await page.getByRole('link', { name: 'Nhập mã PIN' }).click();
    await expect(page).toHaveURL(/\/join$/);
    await expect(page.getByLabel('Mã PIN')).toBeVisible();
  });
});
