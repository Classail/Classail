// Bài tự làm (BR-LRN, AC-04, AC-05, AC-07): người học mở bài giao qua link, bắt đầu, trả lời, nộp bài.
// Mỗi lần chạy Hà giao một bài mới bằng link nên chạy lại được (mỗi tài khoản một lượt mỗi bài).
import { expect, test } from '@playwright/test';
import { QUIZ_CPP, apiAs, loginAs } from './support/fixtures';

test('người học làm và nộp bài giao qua link', async ({ context, page }) => {
  const api = await apiAs('ha');
  const created = await api.post('assignments', {
    data: { quizId: QUIZ_CPP, classId: null, timeLimitMinutes: 15 },
  });
  expect(created.status()).toBe(201);
  const assignment = await created.json();

  try {
    await loginAs(context, 'trang');
    await page.goto(`/learn/assignments/${assignment.id}`);
    await expect(page.getByText('Chưa bắt đầu')).toBeVisible();
    // Bài qua link chưa có trong danh sách của tôi: vẫn báo tên bài và giới hạn giờ trước khi bắt đầu (SCRUM-415).
    await expect(
      page.getByRole('heading', { name: assignment.title }).first(),
    ).toBeVisible();
    await expect(page.getByText('Giới hạn 15 phút')).toBeVisible();
    await page.getByRole('button', { name: 'Bắt đầu làm bài' }).click();
    await expect(page).toHaveURL(/\/attempt$/);

    await page.getByRole('button', { name: 'A const' }).click();
    await expect(
      page.getByRole('button', { name: /^Câu 1, đã trả lời/ }),
    ).toBeVisible();

    // Tải lại giữa chừng: câu đã chọn vẫn còn (RB-13).
    await page.reload();
    await expect(
      page.getByRole('button', { name: /^Câu 1, đã trả lời/ }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Nộp bài' }).click();
    const dialog = page.getByRole('alertdialog').or(page.getByRole('dialog'));
    await dialog.getByRole('button', { name: /Nộp/ }).click();
    await expect(page.getByText(/Đã nộp/).first()).toBeVisible();
  } finally {
    await api.post(`assignments/${assignment.id}/close`);
    await api.dispose();
  }
});
