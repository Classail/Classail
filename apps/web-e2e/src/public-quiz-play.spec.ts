// Chơi quiz công khai cùng bạn bè (BR-42, BR-43, AC-63, AC-64, AC-66): nút Chơi trên thẻ ở trang Quiz công khai, popup
// nhắc đăng nhập cho khách, tài khoản quản trị tổ chức không mở phòng, người học mở phòng từ quiz của giảng viên khác,
// đổi cài đặt trong sảnh rồi bắt đầu với một người tham gia.
import { expect, test, type Page } from '@playwright/test';
import { apiAs, loginAs, pageAs } from './support/fixtures';

/** Quiz "Cây AVL và cây đỏ-đen" của Hà (seed), đã xuất bản, công khai. */
const AVL_PUBLIC = '0c000000-0000-4000-8000-000000000001';
const AVL_TITLE = 'Cây AVL và cây đỏ-đen';
const playButton = `Chơi quiz ${AVL_TITLE} cùng bạn bè`;

/** Hai nút của thẻ chỉ hiện khi rê chuột vào thẻ (máy có chuột): rê vào thẻ quiz AVL rồi bấm Chơi. */
async function clickPlay(page: Page) {
  await page.locator('.quiz-card', { hasText: AVL_TITLE }).hover();
  const play = page.getByRole('button', { name: playButton });
  await expect(play).toBeVisible();
  await play.click();
}

test('khách bấm Chơi thấy popup đăng nhập, Esc đóng, chọn khách thì tự chơi (AC-64)', async ({
  page,
}) => {
  await page.goto('/explore/quizzes');
  await clickPlay(page);

  const dialog = page.getByRole('dialog', {
    name: 'Đăng nhập để mở phòng chơi cùng bạn bè',
  });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'Đăng nhập' })).toHaveAttribute(
    'href',
    `/login?returnTo=${encodeURIComponent(`/play/${AVL_PUBLIC}`)}`,
  );
  await expect(dialog.getByRole('link', { name: 'Đăng ký' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/explore\/quizzes$/);

  await clickPlay(page);
  await dialog
    .getByRole('link', { name: 'Tiếp tục với tư cách khách' })
    .click();
  await expect(page).toHaveURL(/\/practice\/cay-avl-va-cay-do-den$/);
});

test('tài khoản quản trị tổ chức bấm Chơi thấy thông báo, không có nút Đăng nhập (AC-64)', async ({
  context,
  page,
}) => {
  await loginAs(context, 'vinh');
  await page.goto('/explore/quizzes');
  await clickPlay(page);
  const dialog = page.getByRole('dialog', {
    name: 'Tài khoản này không mở được phòng live',
  });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'Tự chơi' })).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'Đăng nhập' })).toHaveCount(0);
});

test('người học bấm Chơi vào sảnh, đổi thời gian mỗi câu, bắt đầu với một người (AC-63, AC-66)', async ({
  browser,
  page: guest,
}) => {
  const host = await pageAs(browser, 'trang');
  const api = await apiAs('trang');
  let sessionId = '';
  try {
    await host.goto('/explore/quizzes');
    await clickPlay(host);
    await expect(host).toHaveURL(/\/host\/[0-9a-f-]{36}$/);
    sessionId = host.url().split('/host/')[1];

    await expect(host.getByText('Đang chờ người chơi…')).toBeVisible();
    await expect(
      host.getByRole('button', { name: 'Tham gia trên thiết bị này' }),
    ).toBeVisible();

    // Cài đặt lối chơi lưu ở máy chủ khi phòng còn CHỜ (RB-132).
    const duration = host.getByRole('textbox', {
      name: 'Thời gian mỗi câu (giây)',
    });
    await duration.fill('20');
    await duration.press('Enter');
    await expect
      .poll(async () => {
        const view = await (await api.get(`live-sessions/${sessionId}`)).json();
        return view.questionDuration;
      })
      .toBe(20);

    const view = await (await api.get(`live-sessions/${sessionId}`)).json();
    await guest.goto('/join');
    await guest.getByLabel('Mã PIN').fill(view.pin);
    await guest.getByLabel('Tên hiển thị').fill('Khách công khai');
    await guest.getByRole('button', { name: 'Vào phòng', exact: true }).click();
    await expect(guest).toHaveURL(new RegExp(`/room/${sessionId}`));

    await expect(
      host.getByRole('listitem').filter({ hasText: 'Khách công khai' }),
    ).toBeVisible();
    await host.getByRole('button', { name: 'Bắt đầu phiên' }).click();
    await expect(
      guest.getByRole('banner').getByText('Câu 1 / 4'),
    ).toBeVisible();
    // Màn chiếu T-06 chỉ có đồng hồ ở đầu trang: đếm từ 20 giây chứ không phải 30 mặc định.
    const clock = host.getByRole('timer');
    await expect(clock).toHaveAttribute('aria-label', /^Còn \d+ giây$/);
    const left = Number(
      (await clock.getAttribute('aria-label'))?.match(/\d+/)?.[0],
    );
    expect(left).toBeGreaterThan(0);
    expect(left).toBeLessThanOrEqual(20);
  } finally {
    if (sessionId) await api.post(`live-sessions/${sessionId}/end`);
    await api.dispose();
    await host.context().close();
  }
});
