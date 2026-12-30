// Kiểm tra nhanh sau mỗi thay đổi web: trang công khai mở được, chưa đăng nhập thì về trang đăng nhập, chủ đề
// Sáng/Tối giữ sau khi tải lại (RB-97).
import { expect, test } from '@playwright/test';
import { apiAs, loginAs } from './support/fixtures';

test('trang công khai mở được, không lỗi trong console', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (const path of [
    '/',
    '/login',
    '/join',
    '/explore',
    '/explore/quizzes',
    '/terms',
  ]) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBeLessThan(400);
    await expect(page.locator('main')).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('chưa đăng nhập mở trang làm việc thì về trang đăng nhập', async ({
  page,
}) => {
  await page.goto('/quizzes');
  await expect(page).toHaveURL(/\/login/);
});

test('chủ đề Tối lưu vào tài khoản, giữ sau khi tải lại', async ({
  context,
  page,
}) => {
  const api = await apiAs('trang');
  const before = (await (await api.get('me')).json()).theme;
  try {
    await loginAs(context, 'trang');
    await page.goto('/?settings=appearance');
    const theme = page.getByRole('radiogroup', { name: 'Giao diện' });
    await theme.getByRole('radio', { name: 'Tối' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect
      .poll(async () => (await (await api.get('me')).json()).theme)
      .toBe('DARK');

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  } finally {
    await api.patch('me/preferences', { data: { theme: before } });
    await api.dispose();
  }
});
