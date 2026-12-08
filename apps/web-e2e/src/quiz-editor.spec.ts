// Soạn quiz (BR-TEA-02, AC-01): giảng viên tạo quiz, soạn một câu, lưu tự động; tải lại vẫn còn nội dung.
// Quiz tạo ra bị xoá cuối test.
import { expect, test } from '@playwright/test';
import { apiAs, loginAs } from './support/fixtures';

test('giảng viên tạo quiz, soạn câu và lưu tự động', async ({
  context,
  page,
}) => {
  await loginAs(context, 'ha');
  await page.goto('/quizzes');
  await page.getByRole('button', { name: 'Tạo quiz' }).click();
  await expect(page).toHaveURL(/\/quizzes\/[0-9a-f-]{36}$/);
  const quizId = page.url().split('/').pop() as string;

  try {
    await page
      .getByLabel('Nội dung câu hỏi')
      .fill('CSC10002: Độ phức tạp của tìm kiếm nhị phân?');
    await page.getByLabel('Lựa chọn A', { exact: true }).fill('O(log n)');
    await page.getByLabel('Lựa chọn B', { exact: true }).fill('O(n)');
    await page
      .getByRole('radio', { name: 'Lựa chọn A là đáp án đúng' })
      .check();
    await expect(page.getByText(/^Đã lưu/)).toBeVisible();

    await page.reload();
    await expect(page.getByLabel('Nội dung câu hỏi')).toHaveValue(
      'CSC10002: Độ phức tạp của tìm kiếm nhị phân?',
    );
    await expect(page.getByLabel('Lựa chọn A', { exact: true })).toHaveValue(
      'O(log n)',
    );
  } finally {
    const api = await apiAs('ha');
    await api.delete(`quizzes/${quizId}`);
    await api.dispose();
  }
});
