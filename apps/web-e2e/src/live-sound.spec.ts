// Âm thanh live (SCRUM-344): màn chiếu mặc định bật, có thanh âm lượng; máy người học mặc định tắt, bật được, lựa chọn
// giữ sau khi tải lại. Máy không có thiết bị âm thanh (AudioContext lỗi) vẫn chạy trọn phiên, không lỗi JavaScript.
import { expect, test, type Page } from '@playwright/test';
import { QUIZ_CPP, apiAs, pageAs } from './support/fixtures';

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

test('nút âm thanh trên màn chiếu và máy người học, máy không có thiết bị âm thanh vẫn chạy', async ({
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
    const hostErrors = collectErrors(host);
    await host.goto(`/host/${session.id}`);
    const hostSound = host.getByRole('button', {
      name: 'Âm thanh',
      exact: true,
    });
    await expect(hostSound).toHaveAttribute('aria-pressed', 'true');
    await expect(host.getByRole('slider', { name: 'Âm lượng' })).toBeEnabled();

    // Máy người học giả lập không có thiết bị âm thanh: tạo AudioContext là lỗi.
    await guest.addInitScript(() => {
      const broken = class {
        constructor() {
          throw new Error('Không có thiết bị âm thanh');
        }
      };
      Object.defineProperty(globalThis, 'AudioContext', { value: broken });
    });
    const guestErrors = collectErrors(guest);
    await guest.goto('/join');
    const guestSound = guest.getByRole('button', {
      name: 'Âm thanh',
      exact: true,
    });
    await expect(guestSound).toHaveAttribute('aria-pressed', 'false');
    await guestSound.click();
    await expect(guestSound).toHaveAttribute('aria-pressed', 'true');

    await guest.getByLabel('Mã PIN').fill(session.pin);
    await guest.getByLabel('Tên hiển thị').fill('Khách âm thanh');
    await guest.getByRole('button', { name: 'Vào phòng', exact: true }).click();
    await expect(guest).toHaveURL(new RegExp(`/room/${session.id}`));
    // Lựa chọn lưu theo máy nên màn trong phòng vẫn bật.
    await expect(
      guest.getByRole('button', { name: 'Âm thanh', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');

    await expect(
      host.getByRole('listitem').filter({ hasText: 'Khách âm thanh' }),
    ).toBeVisible();
    await host.getByRole('button', { name: 'Bắt đầu phiên' }).click();
    await expect(
      guest.getByRole('banner').getByText('Câu 1 / 4'),
    ).toBeVisible();
    await guest.getByRole('button', { name: 'A const' }).click();
    await guest.getByRole('button', { name: 'Gửi đáp án' }).click();
    await expect(host.getByText('1/1 đã trả lời')).toBeVisible();

    // Giảng viên tắt tiếng: thanh âm lượng khoá, tải lại trang vẫn tắt.
    await hostSound.click();
    await expect(hostSound).toHaveAttribute('aria-pressed', 'false');
    await expect(host.getByRole('slider', { name: 'Âm lượng' })).toBeDisabled();
    await host.reload();
    await expect(
      host.getByRole('button', { name: 'Âm thanh', exact: true }),
    ).toHaveAttribute('aria-pressed', 'false');

    expect(hostErrors).toEqual([]);
    expect(guestErrors).toEqual([]);
  } finally {
    await api.post(`live-sessions/${session.id}/end`);
    await api.dispose();
  }
});
