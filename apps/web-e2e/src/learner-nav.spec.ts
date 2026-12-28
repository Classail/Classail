// Mọi màn của tài khoản thường dùng một khung có đầu trang năm tab (RB-149, DESIGN.md §3b): trang bên trong (Điểm của
// tôi, Kết quả bài, Môn học…) không còn thanh bên, tab của mục cha được đánh dấu; điện thoại mở các mục bằng ☰. Địa chỉ
// cũ của Lịch sử mở mục Tôi tham gia ở Hoạt động. Các trang chính xem public-nav.spec.ts.
import { expect, test } from '@playwright/test';
import { loginAs } from './support/fixtures';

test.describe('điện thoại: drawer ☰ ở trang bên trong', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('mở drawer rồi sang Hoạt động; mục đang mở được đánh dấu', async ({
    context,
    page,
  }) => {
    await loginAs(context, 'trang');
    await page.goto('/learn/grades');
    await expect(page.getByRole('navigation')).toHaveCount(0);

    const burger = page.getByRole('button', { name: 'Mở menu' });
    await expect(burger).toHaveAttribute('aria-haspopup', 'dialog');
    await expect(burger).toHaveAttribute('aria-expanded', 'false');
    await burger.click();
    const drawer = page.getByRole('dialog', { name: 'Menu' });
    await expect(drawer).toBeVisible();
    await expect(burger).toHaveAttribute('aria-expanded', 'true');
    await expect(
      drawer.getByRole('link', { name: 'Trang chủ' }),
    ).toHaveAttribute('aria-current', 'page');

    await drawer.getByRole('link', { name: 'Hoạt động' }).click();
    await expect(page).toHaveURL(/\/activities$/);
    await expect(drawer).toBeHidden();

    await page.getByRole('button', { name: 'Mở menu' }).click();
    await expect(
      drawer.getByRole('link', { name: 'Hoạt động' }),
    ).toHaveAttribute('aria-current', 'page');
  });

  test('bàn phím: focus trong drawer, Esc, lớp phủ, nút Đóng trả focus về ☰', async ({
    context,
    page,
  }) => {
    await loginAs(context, 'trang');
    await page.goto('/learn/grades');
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

  test('Cài đặt trong drawer mở hộp Cài đặt, drawer đóng', async ({
    context,
    page,
  }) => {
    await loginAs(context, 'trang');
    await page.goto('/learn/grades');
    await page.getByRole('button', { name: 'Mở menu' }).click();
    await page
      .getByRole('dialog', { name: 'Menu' })
      .getByRole('button', { name: 'Cài đặt', exact: true })
      .click();
    const settings = page.getByRole('dialog', { name: 'Cài đặt' });
    await expect(settings).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Menu' })).toBeHidden();
    // Focus vào hộp Cài đặt, không bị drawer kéo về nút ☰.
    await expect(settings.locator(':focus')).toHaveCount(1);
  });

  test('Thông báo, Kết quả bài, vào nhóm bằng mã đều có ☰', async ({
    context,
    page,
  }) => {
    await loginAs(context, 'trang');
    const burger = page.getByRole('button', { name: 'Mở menu' });
    await page.goto('/notifications');
    await expect(burger).toBeVisible();

    // Bài CSC10001 của seed đã chốt, người học xem được kết quả.
    await page.goto('/learn');
    await page.getByText('Xem kết quả').first().click();
    await expect(page).toHaveURL(/\/result$/);
    await expect(burger).toBeVisible();

    await page.goto('/learn/join-class');
    await expect(burger).toBeVisible();
  });
});

test('địa chỉ Lịch sử cũ mở mục Tôi tham gia; đổi qua lại hai mục', async ({
  context,
  page,
}) => {
  await loginAs(context, 'trang');
  await page.goto('/learn/history');
  await expect(page).toHaveURL(/\/activities\?tab=joined$/);
  const joined = page.getByRole('tab', { name: 'Tôi tham gia' });
  await expect(joined).toHaveAttribute('aria-selected', 'true');
  await expect(
    page.getByRole('link', { name: /CSC10001/ }).first(),
  ).toBeVisible();

  await page.getByRole('tab', { name: 'Tôi tổ chức' }).click();
  await expect(page).toHaveURL(/\/activities$/);
  await page.goBack();
  await expect(page).not.toHaveURL(/\/learn\/history/);
});

test('máy tính: trang bên trong giữ năm tab, đánh dấu mục cha, không thanh bên', async ({
  context,
  page,
}) => {
  await loginAs(context, 'ha');
  for (const [path, tab] of [
    ['/teacher/subjects', 'Nhóm'],
    ['/learn/grades', 'Trang chủ'],
    ['/activities', 'Hoạt động'],
  ] as const) {
    await page.goto(path);
    const nav = page
      .getByRole('banner')
      .getByRole('navigation', { name: 'Điều hướng' });
    await expect(nav.getByRole('link')).toHaveCount(5);
    await expect(nav.getByRole('link', { name: tab })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.locator('.teacher-side')).toHaveCount(0);
  }
});

test('không còn mục chuyển giao diện ở menu tài khoản', async ({
  context,
  page,
}) => {
  await loginAs(context, 'ha');
  await page.goto('/teacher/subjects');
  await page.getByRole('button', { name: /^Tài khoản: / }).click();
  await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText([
    'Cài đặt',
    'Trợ giúp',
    'Đăng xuất',
  ]);
});

// Mục đang chọn (DESIGN.md §2b): viên có viền đều bốn cạnh, không vạch trái; hộp Cài đặt nền trắng nên viên nền cát.
// Thanh bên chỉ còn ở tài khoản quản trị tổ chức.
test('máy tính: mục đang chọn là viên trắng ở thanh bên, viên cát ở hộp Cài đặt', async ({
  context,
  page,
}) => {
  await loginAs(context, 'vinh');
  await page.goto('/org/members');
  const active = page.locator('.teacher-side [aria-current="page"]');
  await expect(active).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(active).toHaveCSS(
    'box-shadow',
    'rgb(232, 217, 188) 0px 0px 0px 1.5px inset',
  );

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
