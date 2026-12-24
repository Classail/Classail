// Chủ đề Phòng Live (BRD mục 7.11, AC-74): chủ phòng chọn chủ đề ở sảnh, màn người tham gia đổi theo không cần tải lại,
// bắt đầu phiên thì chủ đề giữ nguyên ở màn câu hỏi.
import { expect, test } from '@playwright/test';
import { QUIZ_CPP, apiAs, pageAs } from './support/fixtures';

test('chủ phòng đổi chủ đề, cả phòng đổi theo', async ({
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
    await guest.goto(`/join?pin=${session.pin}`);
    await guest.getByLabel('Tên hiển thị').fill('Khách E2E');
    await guest.getByRole('button', { name: 'Vào phòng', exact: true }).click();
    await expect(
      guest.getByRole('heading', { name: 'Đã vào phòng' }),
    ).toBeVisible();

    const host = await pageAs(browser, 'ha');
    await host.goto(`/host/${session.id}`);
    await host.getByRole('button', { name: /^Chủ đề: / }).click();
    const dialog = host.getByRole('dialog', { name: 'Chủ đề' });
    await expect(
      dialog.getByRole('radio', { name: /Tự động theo ngày/ }),
    ).toBeChecked();
    // Ô radio ẩn dưới nhãn, bấm vào tên chủ đề như người dùng.
    await dialog.getByText('Tết Nguyên đán', { exact: true }).click();
    await expect(
      dialog.getByRole('radio', { name: 'Tết Nguyên đán' }),
    ).toBeChecked();
    await dialog.getByRole('button', { name: 'Đóng' }).click();
    await expect(
      host.getByRole('button', { name: /^Chủ đề: Tết Nguyên đán/ }),
    ).toBeVisible();

    const root = (page: typeof guest) =>
      page.locator('.page-bg[data-live-theme]');
    await expect(root(guest)).toHaveAttribute('data-live-theme', 'TET');
    await expect(root(guest)).toHaveCSS('background-color', 'rgb(75, 8, 16)');

    await host.getByRole('button', { name: 'Bắt đầu phiên' }).click();
    await expect(guest.getByRole('timer')).toContainText('giây');
    for (const page of [host, guest])
      await expect(root(page)).toHaveAttribute('data-live-theme', 'TET');
    // Lớp icon không chặn thao tác: chọn đáp án vẫn được.
    await guest.getByRole('button', { name: 'A const' }).click();
    await expect(
      guest.getByRole('button', { name: 'A const' }),
    ).toHaveAttribute('aria-pressed', 'true');
  } finally {
    await api.post(`live-sessions/${session.id}/end`);
    await api.dispose();
  }
});
