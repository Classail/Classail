// Khả năng truy cập (NFR, DESIGN.md): quét axe-core các trang chính theo chuẩn WCAG 2.1 A, AA.
// Đỏ khi có vi phạm mức serious hoặc critical chưa có trong KNOWN; vi phạm nhẹ hơn chỉ đính kèm báo cáo (axe.json).
import AxeBuilder from '@axe-core/playwright';
import { type Page, type TestInfo, expect, test } from '@playwright/test';
import { type Who, loginAs } from './support/fixtures';

/**
 * Vi phạm đã biết, chờ sửa ở web: mã quy tắc axe và mẫu khớp HTML của phần tử (selector đổi giữa bản dev và bản
 * build nên so theo HTML). Sửa xong thì xoá dòng; vi phạm mới không khớp vẫn đỏ.
 * label-content-name-mismatch (WCAG 2.5.3): tên đọc được (aria-label) của logo, nút nhập PIN và nút tài khoản ở
 * thanh bên không chứa chữ hiện trên màn, nên người dùng điều khiển bằng giọng nói gọi theo chữ nhìn thấy không bấm được.
 */
const KNOWN: { rule: string; html: RegExp }[] = [
  {
    rule: 'label-content-name-mismatch',
    html: /aria-label="Về trang vào Classail"/,
  },
  { rule: 'label-content-name-mismatch', html: /class="side-pin"/ },
  { rule: 'label-content-name-mismatch', html: /aria-label="Tài khoản: / },
];
const isKnown = (rule: string, html: string) =>
  KNOWN.some((k) => k.rule === rule && k.html.test(html));

// Tắt chuyển động (khung trang đăng nhập, đăng ký trượt xuống khi vào trang): axe quét lúc khung còn nằm trên mép cửa
// sổ thì không đo được tương phản của phần chưa vào màn.
test.use({ reducedMotion: 'reduce' });

/** Trang quét, kèm tài khoản đăng nhập (null: khách). */
const PAGES: { path: string; who: Who | null }[] = [
  { path: '/', who: null },
  { path: '/login', who: null },
  { path: '/register', who: null },
  { path: '/join', who: null },
  { path: '/explore', who: null },
  { path: '/explore/quizzes', who: null },
  { path: '/quizzes', who: 'ha' },
  { path: '/', who: 'ha' },
  { path: '/', who: 'trang' },
  { path: '/groups', who: 'ha' },
  { path: '/groups', who: 'trang' },
  { path: '/groups/new', who: 'ha' },
  { path: '/quizzes?tab=library', who: 'ha' },
  { path: '/activities', who: 'ha' },
  { path: '/activities?tab=joined', who: 'trang' },
  { path: '/teacher/subjects', who: 'ha' },
  { path: '/learn/grades', who: 'trang' },
  { path: '/org/members', who: 'vinh' },
  { path: '/learn', who: 'trang' },
  { path: '/notifications', who: 'ha' },
];

async function seriousViolations(page: Page, info: TestInfo) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  await info.attach('axe.json', {
    body: JSON.stringify(result.violations, null, 2),
    contentType: 'application/json',
  });
  return result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => ({
      ...v,
      nodes: v.nodes.filter((n) => !isKnown(v.id, n.html)),
    }))
    .filter((v) => v.nodes.length > 0)
    .map(
      (v) =>
        `${v.id} (${v.impact}): ${v.nodes.length} chỗ, ví dụ ${v.nodes[0]?.target.join(' ')}`,
    );
}

for (const { path, who } of PAGES) {
  test(`a11y: ${path} (${who ?? 'khách'})`, async ({ context, page }, info) => {
    await loginAs(context, who);
    await page.goto(path);
    // Tiêu đề trang hiện là đã qua màn chờ tải.
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    expect(await seriousViolations(page, info)).toEqual([]);
  });
}

test('a11y: Cài đặt, mục Gói (ha)', async ({ context, page }, info) => {
  await loginAs(context, 'ha');
  await page.goto('/quizzes?settings=plan');
  // Hộp thoại mở thì trang phía sau bị ẩn khỏi cây trợ năng: chờ chữ trong hộp thoại.
  await expect(
    page.getByRole('dialog').getByText('Gói đang dùng'),
  ).toBeVisible();
  expect(await seriousViolations(page, info)).toEqual([]);
});

test('a11y: Cài đặt, mục Tích hợp LMS (ha)', async ({
  context,
  page,
}, info) => {
  await loginAs(context, 'ha');
  await page.goto('/quizzes?settings=lms');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Địa chỉ của Classail')).toBeVisible();
  expect(await seriousViolations(page, info)).toEqual([]);
  await dialog.getByRole('button', { name: 'Thêm LMS' }).click();
  await expect(dialog.getByLabel('Platform ID')).toBeVisible();
  expect(await seriousViolations(page, info)).toEqual([]);
});

// Menu, tab và drawer ☰ dựng trên React Aria (ADR-0011): đi được bằng bàn phím, Esc trả con trỏ về nút mở, quét axe
// cả lúc menu, drawer đang mở (bảng nổi gắn ở cuối trang nên lần quét trang đóng không thấy).
test.describe('bàn phím: menu, tab và drawer', () => {
  test('menu tài khoản: mũi tên, Home, End, Esc trả con trỏ về nút mở', async ({
    context,
    page,
  }, info) => {
    await loginAs(context, 'ha');
    await page.goto('/quizzes');
    const trigger = page.getByRole('button', { name: /^Tài khoản: / });
    await trigger.focus();
    await page.keyboard.press('Enter');

    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const items = menu.getByRole('menuitem');
    await expect(items.first()).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(items.nth(1)).toBeFocused();
    await page.keyboard.press('End');
    await expect(
      menu.getByRole('menuitem', { name: 'Đăng xuất' }),
    ).toBeFocused();
    await page.keyboard.press('Home');
    await expect(items.first()).toBeFocused();

    expect(await seriousViolations(page, info)).toEqual([]);

    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test('menu dòng ở Thành viên: mở bằng bàn phím, Esc đóng', async ({
    context,
    page,
  }, info) => {
    await loginAs(context, 'vinh');
    await page.goto('/org/members');
    const trigger = page
      .getByRole('button', { name: /^Thêm hành động cho / })
      .first();
    await trigger.focus();
    await page.keyboard.press('Enter');

    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('menuitem')).toHaveCount(2);

    expect(await seriousViolations(page, info)).toEqual([]);

    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test('drawer ☰ ở điện thoại: quét axe lúc đang mở, Esc trả con trỏ về nút ☰', async ({
    context,
    page,
  }, info) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await loginAs(context, 'trang');
    await page.goto('/learn');
    const burger = page.getByRole('button', { name: 'Mở menu' });
    await burger.focus();
    await page.keyboard.press('Enter');
    const drawer = page.getByRole('dialog', { name: 'Menu' });
    await expect(drawer).toBeVisible();
    await expect(
      drawer.getByRole('link', { name: 'Trang chủ' }),
    ).toHaveAttribute('aria-current', 'page');
    // Chờ drawer trượt vào xong: giữa chừng chữ còn mờ, axe báo sai tương phản.
    await page.waitForFunction(`document
      .getAnimations()
      .every((a) => a.playState !== 'running' || !a.effect?.target?.querySelector?.('[role="dialog"]'))`);

    expect(await seriousViolations(page, info)).toEqual([]);

    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(burger).toBeFocused();
  });

  test('tab: mũi tên chọn tab, Home, End; nội dung nối với tab đang chọn', async ({
    context,
    page,
  }, info) => {
    await loginAs(context, 'ha');
    await page.goto('/quizzes/import-format');
    const list = page.getByRole('tablist', { name: 'Loại file' });
    const csv = list.getByRole('tab', { name: 'CSV' });
    await expect(csv).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tabpanel', { name: 'CSV' })).toBeVisible();

    await csv.focus();
    await page.keyboard.press('ArrowRight');
    const excel = list.getByRole('tab', { name: 'Excel' });
    await expect(excel).toBeFocused();
    await expect(excel).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tabpanel', { name: 'Excel' })).toBeVisible();
    await page.keyboard.press('End');
    await expect(list.getByRole('tab', { name: 'JSON' })).toBeFocused();
    await page.keyboard.press('Home');
    await expect(csv).toBeFocused();

    expect(await seriousViolations(page, info)).toEqual([]);
  });
});
