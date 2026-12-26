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

test('chọn nền mẫu làm ảnh bìa: gửi PNG 1600×900 rồi hiện ảnh', async ({
  context,
  page,
}) => {
  const api = await apiAs('ha');
  const quiz = await (await api.post('quizzes')).json();
  try {
    // Postgres tạm không có kho ảnh: chặn request tải ảnh, giữ lại tệp và trả đúng ảnh đó làm ảnh bìa.
    let png: Buffer = Buffer.alloc(0);
    await page.route(`**/quizzes/${quiz.id}/cover`, async (route) => {
      if (route.request().method() !== 'PUT') return route.fallback();
      const body = route.request().postDataBuffer() ?? Buffer.alloc(0);
      png = body.subarray(
        body.indexOf(Buffer.from('89504e470d0a1a0a', 'hex')),
        body.lastIndexOf('IEND') + 8,
      );
      await route.fulfill({
        headers: {
          'access-control-allow-origin': new URL(page.url()).origin,
          'access-control-allow-credentials': 'true',
        },
        json: {
          ...quiz,
          coverImageUrl: `data:image/png;base64,${png.toString('base64')}`,
        },
      });
    });
    await loginAs(context, 'ha');
    await page.goto(`/quizzes/${quiz.id}`);
    await page.getByRole('button', { name: 'Cài đặt', exact: true }).click();
    await page.getByRole('button', { name: 'Chọn nền mẫu' }).click();
    const dialog = page.getByRole('dialog', { name: 'Chọn nền mẫu' });
    await dialog.getByRole('button', { name: 'Cồn cát' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('img', { name: quiz.title })).toBeVisible();
    // Cỡ ảnh ở khối IHDR của PNG; giới hạn 2 MB như API (RB-101).
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1600, 900]);
    expect(png.length).toBeLessThan(2 * 1024 * 1024);
  } finally {
    await api.delete(`quizzes/${quiz.id}`);
    await api.dispose();
  }
});
