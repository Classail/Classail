// Đầu trang chung (RB-149, màn NH-01, NH-07, NH-08, NH-15): khách có Trang chủ, Cộng đồng; đã đăng nhập có đủ năm tab
// Trang chủ, Cộng đồng, Nhóm, Quiz, Hoạt động; điện thoại dùng ☰. Địa chỉ cũ của hai giao diện dạy, học vẫn mở đúng.
import { expect, type Locator, test } from '@playwright/test';
import { apiAs, loginAs } from './support/fixtures';

/** CSC10004 · Nhóm 2 của Hà (seed). */
const GROUP = '0d000000-0000-4000-8000-000000000001';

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
    .getByRole('link', { name: /CSC10004 · Nhóm 2/ })
    .click();
  await expect(page).toHaveURL(/\/groups\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('tab', { name: 'Bài và điểm' })).toBeVisible();
});

test('địa chỉ lớp cũ chuyển về Nhóm và trang nhóm', async ({
  context,
  page,
}) => {
  await loginAs(context, 'ha');
  for (const [from, to] of [
    ['/teacher/classes', /\/groups$/],
    ['/learn/classes', /\/groups$/],
    ['/teacher/classes?new=1', /\/groups\/new/],
    [`/teacher/classes/${GROUP}`, new RegExp(`/groups/${GROUP}$`)],
    [`/teacher/classes/${GROUP}/tools`, new RegExp(`/groups/${GROUP}/tools$`)],
    [`/learn/classes?id=${GROUP}`, new RegExp(`/groups/${GROUP}(\\?|$)`)],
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
  await expect(page).toHaveURL(/\/groups\/[0-9a-f-]{36}$/);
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

// Đo bằng khung thật vì jsdom không dàn trang.
const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('phần tử không hiện trên màn');
  return b;
};
const boxes = async (l: Locator) => Promise.all((await l.all()).map(box));
const near = (a: number, b: number) =>
  expect(Math.abs(a - b)).toBeLessThanOrEqual(1);

// Lỗi SCRUM-440: các phần tử cùng hàng ở trang chủ lệch nhau vài pixel. Khách mới thấy quiz ở Trang chủ.
test('trang chủ trên máy tính: thẻ quiz và ô tìm thẳng hàng', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const cards = page.locator('.quiz-card');
  await expect(cards.first()).toBeVisible();
  await page.evaluate('document.fonts.ready');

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
});

test('đầu trang trên máy tính: tên người dùng, trải sát hai lề, không bị đè', async ({
  context,
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await loginAs(context, 'ha');
  await page.goto('/groups');
  // Tên người dùng hiện cạnh ảnh đại diện.
  const account = page
    .getByRole('banner')
    .getByRole('button', { name: 'Tài khoản: Nguyễn Thu Hà' });
  await expect(account.getByText('Nguyễn Thu Hà')).toBeVisible();

  // Logo và mũi tên tài khoản cách hai mép màn 40px, kể cả màn rộng hơn nội dung (1280px).
  const banner = page.getByRole('banner');
  for (const width of [1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const bar = await box(banner);
    near((await box(banner.getByRole('link').first())).x, bar.x + 40);
    const arrow = await box(account.locator('svg path'));
    near(arrow.x + arrow.width, bar.x + bar.width - 40);
  }

  // Màn hẹp dần: thanh đầu trang không tràn, tab không bị các nút bên phải đè.
  for (const width of [1024, 900, 768]) {
    await page.setViewportSize({ width, height: 900 });
    const tab = await box(
      page.getByRole('banner').getByRole('link', { name: 'Hoạt động' }),
    );
    const bell = await box(
      page.getByRole('banner').getByRole('button', { name: /Thông báo/ }),
    );
    expect(tab.x + tab.width).toBeLessThanOrEqual(bell.x);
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
