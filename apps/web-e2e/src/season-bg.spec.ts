// Nền bốn mùa (DESIGN.md §5): ô hoạ tiết icon theo mùa nằm dưới khung gốc nền trắng (`.page-bg`) ở giao diện Sáng;
// không có ở giao diện Tối và Phòng Live (nền sân khấu `.theme-stage`). Hoạ tiết là `::before` chỉ để trang trí, không
// có vai trò hay tên để tìm, nên test đọc kiểu tính toán của khung gốc theo class.
import { expect, test, type Page } from '@playwright/test';
import { QUIZ_CPP, apiAs, pageAs } from './support/fixtures';

/** Ô hoạ tiết là mặt nạ SVG nhúng trong CSS. */
const TILE = /^url\("data:image\/svg\+xml/;

/** Khung gốc của màn khớp `selector`; test đọc lớp hoạ tiết `::before` của nó. */
const rootOf = (page: Page, selector = '.page-bg') =>
  page.locator(selector).first();

test('Sáng: trang nền trắng có ô hoạ tiết theo mùa đặt trên <html>', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Vào phòng' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute(
    'data-season',
    /^(xuan|ha|thu|dong)$/,
  );
  await expect(rootOf(page)).toHaveCSS('mask-image', TILE, {
    pseudo: 'before',
  });
  await expect(rootOf(page)).toHaveCSS('opacity', '0.09', {
    pseudo: 'before',
  });
});

test.describe('Tối', () => {
  test.use({ colorScheme: 'dark' });

  test('không có hoạ tiết', async ({ page }) => {
    await page.goto('/');
    await expect(
      page.getByRole('heading', { name: 'Vào phòng' }),
    ).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(rootOf(page)).toHaveCSS('content', 'none', {
      pseudo: 'before',
    });
    await expect(rootOf(page)).toHaveCSS('mask-image', 'none', {
      pseudo: 'before',
    });
  });
});

test('Phòng Live: màn chiếu của giáo viên và màn vào phòng của khách không có hoạ tiết', async ({
  browser,
  page: guest,
}) => {
  const api = await apiAs('ha');
  const created = await api.post('live-sessions', {
    data: { quizId: QUIZ_CPP, kind: 'OPEN', questionDuration: 120 },
  });
  expect(created.status()).toBe(201);
  const session = await created.json();

  try {
    const host = await pageAs(browser, 'ha');
    await host.goto(`/host/${session.id}`);
    await expect(
      host.getByText('Cần ít nhất một người để bắt đầu'),
    ).toBeVisible();
    await expect(rootOf(host, '.theme-stage.page-bg')).toHaveCSS(
      'content',
      'none',
      { pseudo: 'before' },
    );

    await guest.goto('/join');
    await expect(
      guest.getByRole('heading', { name: 'Vào phòng' }),
    ).toBeVisible();
    await expect(rootOf(guest, '.theme-stage.page-bg')).toHaveCSS(
      'content',
      'none',
      { pseudo: 'before' },
    );
  } finally {
    await api.post(`live-sessions/${session.id}/end`);
    await api.dispose();
  }
});
