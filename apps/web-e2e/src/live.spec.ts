// Live bằng PIN trên trình duyệt (BR-GST-01, AC-02, AC-13): khách vào phòng, giáo viên thấy người vào ngay qua
// Socket.IO, bắt đầu phiên, khách thấy câu hỏi và trả lời, giáo viên thấy số người đã trả lời.
import { expect, test } from '@playwright/test';
import { QUIZ_CPP, apiAs, pageAs } from './support/fixtures';

test('khách vào bằng PIN, giáo viên bắt đầu, khách trả lời', async ({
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

    await guest.goto('/join');
    await guest.getByLabel('Mã PIN').fill(session.pin);
    await guest.getByLabel('Tên hiển thị').fill('Khách E2E');
    await guest.getByRole('button', { name: 'Vào phòng', exact: true }).click();
    await expect(guest).toHaveURL(new RegExp(`/room/${session.id}`));
    await expect(
      guest.getByRole('heading', { name: 'Đã vào phòng' }),
    ).toBeVisible();

    // Không tải lại trang: danh sách của giáo viên cập nhật theo tín hiệu realtime.
    const people = host.getByRole('heading', { name: 'Người tham gia' });
    await expect(people).toBeVisible();
    await expect(
      host.getByRole('listitem').filter({ hasText: 'Khách E2E' }),
    ).toBeVisible();

    await host.getByRole('button', { name: 'Bắt đầu phiên' }).click();
    await expect(
      guest.getByRole('heading', { name: 'Câu 1 / 4' }),
    ).toBeVisible();
    await expect(guest.getByRole('timer')).toContainText('giây');
    await guest.getByRole('button', { name: 'A const' }).click();

    await expect(host.getByText('1/1 đã trả lời')).toBeVisible();
  } finally {
    await api.post(`live-sessions/${session.id}/end`);
    await api.dispose();
  }
});

test('PIN không có thì báo lỗi, không vào phòng', async ({ page }) => {
  await page.goto('/join');
  await page.getByLabel('Mã PIN').fill('000000');
  await page.getByLabel('Tên hiển thị').fill('Khách E2E');
  await page.getByRole('button', { name: 'Vào phòng', exact: true }).click();
  await expect(page).toHaveURL(/\/join/);
  await expect(
    page.getByText('Không tìm thấy phòng với PIN này.'),
  ).toBeVisible();
});
