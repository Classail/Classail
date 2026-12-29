// Chuông thông báo xổ danh sách tại chỗ, trang Thông báo không thanh bên (chốt 28/12/2026) và màn đồng ý điều khoản
// (RB-62). Phản hồi thông báo và hồ sơ do test dựng để không phụ thuộc dữ liệu của spec khác.
import { expect, test, type Page } from '@playwright/test';
import { API_URL, loginAs } from './support/fixtures';

const notice = (i: number, over: object = {}) => ({
  id: `0f000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
  kind: 'SYSTEM',
  title: `Thông báo số ${i}`,
  text: 'Nội dung thông báo.',
  memberId: null,
  read: true,
  createdAt: new Date(Date.now() - i * 60_000).toISOString(),
  ...over,
});

/** API thông báo giả, giữ trạng thái đã đọc như máy chủ. */
async function mockNotices(page: Page) {
  const list = [
    notice(1, { title: 'Bài đã đóng: Ôn tập CSC10004', read: false }),
    notice(2, { read: false }),
    ...[3, 4, 5, 6, 7].map((i) => notice(i)),
  ];
  await page.route(`${API_URL}/me/notifications**`, async (route) => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    if (method === 'OPTIONS') return route.fallback();
    if (url.pathname.endsWith('/mark-all-read')) {
      list.forEach((n) => (n.read = true));
      return route.fulfill({ status: 204 });
    }
    if (method === 'PATCH') {
      const found = list.find((n) => url.pathname.endsWith(n.id));
      if (found) found.read = true;
      return route.fulfill({ json: found });
    }
    const rows = url.searchParams.get('unread')
      ? list.filter((n) => !n.read)
      : list;
    const pageSize = Number(url.searchParams.get('pageSize') ?? 20);
    return route.fulfill({
      json: {
        data: rows.slice(0, pageSize),
        meta: { page: 1, pageSize, total: rows.length },
      },
    });
  });
}

const bell = (page: Page) => page.getByRole('button', { name: /^Thông báo/ });
const panel = (page: Page) => page.getByRole('dialog', { name: 'Thông báo' });

test('bấm chuông xổ 5 thông báo mới nhất tại chỗ, Esc đóng và trả focus về chuông', async ({
  context,
  page,
}) => {
  await loginAs(context, 'trang');
  await mockNotices(page);
  await page.goto('/groups');
  await bell(page).click();
  await expect(panel(page).getByRole('listitem')).toHaveCount(5);
  await expect(page).toHaveURL(/\/groups$/);

  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
  await expect(bell(page)).toBeFocused();
});

test('bấm một thông báo: đánh dấu đã đọc; có nơi liên quan thì mở nơi đó', async ({
  context,
  page,
}) => {
  await loginAs(context, 'trang');
  await mockNotices(page);
  await page.goto('/groups');
  await expect(bell(page)).toHaveAccessibleName('Thông báo, 2 mới');
  await bell(page).click();
  // Không có nơi liên quan: danh sách vẫn mở, địa chỉ không đổi.
  await panel(page)
    .getByRole('button', { name: /Thông báo số 2/ })
    .click();
  await expect(panel(page).getByText('Chưa đọc')).toHaveCount(1);
  await expect(page).toHaveURL(/\/groups$/);

  await panel(page)
    .getByRole('button', { name: /Bài đã đóng/ })
    .click();
  await expect(page).toHaveURL(/\/activities\?tab=joined$/);
  await expect(panel(page)).toBeHidden();
  await expect(bell(page)).toHaveAccessibleName('Thông báo');
});

test('Đọc tất cả đưa số trên chuông về 0', async ({ context, page }) => {
  await loginAs(context, 'ha');
  await mockNotices(page);
  // Trang bên trong cũng xổ tại chỗ.
  await page.goto('/teacher/subjects');
  await bell(page).click();
  await panel(page).getByRole('button', { name: 'Đọc tất cả' }).click();
  await expect(panel(page).getByText('Chưa đọc')).toHaveCount(0);
  await expect(
    panel(page).getByRole('button', { name: 'Đọc tất cả' }),
  ).toHaveCount(0);
  await expect(page).toHaveURL(/\/teacher\/subjects$/);
  await page.keyboard.press('Escape');
  await expect(bell(page)).toHaveAccessibleName('Thông báo');
});

test('tải lỗi thì có nút Thử lại', async ({ context, page }) => {
  await loginAs(context, 'trang');
  await mockNotices(page);
  let fail = true;
  await page.route(`${API_URL}/me/notifications?pageSize=5`, (route) =>
    fail ? route.fulfill({ status: 500, json: {} }) : route.fallback(),
  );
  await page.goto('/groups');
  await bell(page).click();
  await expect(panel(page).getByRole('alert')).toContainText(
    'Không tải được thông báo',
  );
  fail = false;
  await panel(page).getByRole('button', { name: 'Thử lại' }).click();
  await expect(panel(page).getByRole('listitem')).toHaveCount(5);
});

for (const who of ['ha', 'trang'] as const)
  test(`Xem tất cả sang trang Thông báo không thanh bên (${who})`, async ({
    context,
    page,
  }) => {
    await loginAs(context, who);
    await mockNotices(page);
    await page.goto('/groups');
    await bell(page).click();
    await panel(page)
      .getByRole('link', { name: 'Xem tất cả thông báo' })
      .click();
    await expect(page).toHaveURL(/\/notifications$/);
    await expect(panel(page)).toBeHidden();
    await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(7);
    // Chỉ còn điều hướng ở đầu trang.
    await expect(page.getByRole('navigation')).toHaveCount(1);
    await expect(
      page.getByRole('banner').getByRole('navigation'),
    ).toBeVisible();
  });

test('điện thoại: danh sách nằm gọn trong màn 360', async ({
  context,
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await loginAs(context, 'trang');
  await mockNotices(page);
  await page.goto('/groups');
  await bell(page).click();
  const box = await panel(page).boundingBox();
  expect(box?.x).toBeGreaterThanOrEqual(7);
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(353);
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(780);
  await expect(
    panel(page).getByRole('link', { name: 'Xem tất cả thông báo' }),
  ).toBeInViewport();
});

for (const size of [
  { width: 1280, height: 800 },
  { width: 360, height: 780 },
])
  test(`đồng ý điều khoản ${size.width}px: cuộn hết văn bản mới bấm được`, async ({
    context,
    page,
  }) => {
    await page.setViewportSize(size);
    await loginAs(context, 'trang');
    let accepted = false;
    await page.route(`${API_URL}/me`, async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      const response = await route.fetch();
      const me = await response.json();
      return route.fulfill({
        response,
        json: accepted
          ? me
          : { ...me, mustAcceptTerms: true, termsAcceptedVersion: '1.0' },
      });
    });
    await page.route(`${API_URL}/me/terms-acceptance`, (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      accepted = true;
      return route.fulfill({ json: {} });
    });
    await page.goto('/groups');
    await expect(
      page.getByRole('heading', { name: 'Điều khoản đã được cập nhật' }),
    ).toBeVisible();
    const accept = page.getByRole('button', { name: 'Tôi đã đọc và đồng ý' });
    await expect(accept).toBeInViewport();
    await expect(accept).toBeDisabled();

    // Chỉ dùng bàn phím: khung văn bản nhận focus, End tới cuối.
    const doc = page.getByRole('region', { name: /Điều khoản sử dụng và/ });
    await doc.focus();
    await page.keyboard.press('PageDown');
    await expect(accept).toBeDisabled();
    await page.keyboard.press('End');
    await expect(accept).toBeEnabled();
    await page.keyboard.press('Home');
    await expect(accept).toBeEnabled();

    await accept.click();
    await expect(accept).toBeHidden();
    await expect(page.getByRole('main')).toBeVisible();
  });
