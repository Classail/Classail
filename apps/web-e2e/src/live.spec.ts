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
      guest.getByRole('banner').getByText('Câu 1 / 4'),
    ).toBeVisible();
    await expect(guest.getByRole('timer')).toContainText('giây');
    // Chọn rồi bấm Gửi đáp án (G-03): chạm vào ô chưa gửi ngay.
    await guest.getByRole('button', { name: 'A const' }).click();
    await expect(
      guest.getByRole('button', { name: 'A const' }),
    ).toHaveAttribute('aria-pressed', 'true');
    await guest.getByRole('button', { name: 'Gửi đáp án' }).click();

    await expect(host.getByText('1/1 đã trả lời')).toBeVisible();
  } finally {
    await api.post(`live-sessions/${session.id}/end`);
    await api.dispose();
  }
});

test('câu khoá: mỗi máy người học thấy mình đúng hay sai và đáp án đúng (AC-58)', async ({
  browser,
  page: right,
}) => {
  test.setTimeout(60_000);
  const api = await apiAs('ha');
  // Thời lượng ngắn nhất cho phép (RB-25) để câu khoá trong lúc chạy test.
  const created = await api.post('live-sessions', {
    data: {
      quizId: QUIZ_CPP,
      kind: 'OPEN',
      advanceMode: 'TEACHER',
      questionDuration: 10,
    },
  });
  expect(created.status()).toBe(201);
  const session = await created.json();
  const other = await browser.newContext();
  const wrong = await other.newPage();

  try {
    for (const [page, name] of [
      [right, 'Minh Anh'],
      [wrong, 'Bảo Ngọc'],
    ] as const) {
      await page.goto('/join');
      await page.getByLabel('Mã PIN').fill(session.pin);
      await page.getByLabel('Tên hiển thị').fill(name);
      await page
        .getByRole('button', { name: 'Vào phòng', exact: true })
        .click();
      await expect(
        page.getByRole('heading', { name: 'Đã vào phòng' }),
      ).toBeVisible();
    }
    expect((await api.post(`live-sessions/${session.id}/start`)).status()).toBe(
      200,
    );

    // Câu 1 đáp án đúng là A (fixtures CPP_QUESTIONS).
    await right.getByRole('button', { name: 'A const' }).click();
    await right.getByRole('button', { name: 'Gửi đáp án' }).click();
    await wrong.getByRole('button', { name: 'C static' }).click();
    await wrong.getByRole('button', { name: 'Gửi đáp án' }).click();
    // Trước khi khoá: chỉ báo đã ghi nhận, chưa có đúng sai.
    await expect(right.getByText('Đã ghi nhận đáp án.')).toBeVisible();
    await expect(right.getByTestId('live-outcome')).toHaveCount(0);

    const rightOutcome = right.getByTestId('live-outcome');
    await expect(rightOutcome).toBeVisible({ timeout: 20_000 });
    await expect(rightOutcome).toHaveAttribute('data-outcome', 'right');
    await expect(rightOutcome).toContainText('Đúng');
    await expect(rightOutcome).toContainText('Đáp án đúng: A. const');

    const wrongOutcome = wrong.getByTestId('live-outcome');
    await expect(wrongOutcome).toBeVisible({ timeout: 20_000 });
    await expect(wrongOutcome).toHaveAttribute('data-outcome', 'wrong');
    await expect(wrongOutcome).toContainText('Sai');
    await expect(wrongOutcome).toContainText('Đáp án đúng: A. const');
    // Không báo điểm hay hạng giữa chừng (RB-28, RB-29).
    await expect(wrong.getByText('Điểm')).toHaveCount(0);

    // Chủ phiên chuyển câu: câu mới mở, khối kết quả biến mất.
    expect(
      (
        await api.post(`live-sessions/${session.id}/next-question`, {
          data: { fromIndex: 0 },
        })
      ).status(),
    ).toBe(200);
    await expect(
      right.getByRole('banner').getByText('Câu 2 / 4'),
    ).toBeVisible();
    await expect(right.getByTestId('live-outcome')).toHaveCount(0);
  } finally {
    await api.post(`live-sessions/${session.id}/end`);
    await api.dispose();
    await other.close();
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

test('gạt cài đặt ở sảnh chờ: nút đổi ngay, các nút khác không bị khoá trong lúc lưu', async ({
  browser,
}) => {
  const api = await apiAs('ha');
  const created = await api.post('live-sessions', {
    data: { quizId: QUIZ_CPP, kind: 'OPEN' },
  });
  expect(created.status()).toBe(201);
  const session = await created.json();

  try {
    const host = await pageAs(browser, 'ha');
    await host.goto(`/host/${session.id}`);
    const speed = host.getByRole('switch', {
      name: 'Tính điểm theo tốc độ trả lời',
    });
    const avatars = host.getByRole('switch', {
      name: 'Hiện nhân vật trên màn chiếu',
    });
    await expect(speed).toHaveAttribute('aria-checked', 'false');

    // Giữ yêu cầu lưu lại để xem màn trong lúc chờ máy chủ.
    let release: (() => void) | undefined;
    const held = new Promise<void>((resolve) => (release = resolve));
    await host.route(`**/live-sessions/${session.id}`, async (route) => {
      if (route.request().method() === 'PATCH') await held;
      await route.continue();
    });
    await speed.click();
    await expect(speed).toHaveAttribute('aria-checked', 'true', {
      timeout: 2_000,
    });
    await expect(avatars).toBeEnabled();
    await avatars.click();
    await expect(avatars).toHaveAttribute('aria-checked', 'false', {
      timeout: 2_000,
    });
    release?.();

    // Cả hai lần gạt đều tới máy chủ.
    await expect
      .poll(async () => {
        const saved = await (
          await api.get(`live-sessions/${session.id}`)
        ).json();
        return [saved.speedScoring, saved.hideAvatars];
      })
      .toEqual([true, true]);
    await expect(speed).toHaveAttribute('aria-checked', 'true');
  } finally {
    await api.post(`live-sessions/${session.id}/end`);
    await api.dispose();
  }
});

test('sảnh chờ: nút giải thích mở chú thích, bố cục không đè chữ và không tràn ngang', async ({
  browser,
}) => {
  const api = await apiAs('ha');
  const created = await api.post('live-sessions', {
    data: { quizId: QUIZ_CPP, kind: 'OPEN' },
  });
  expect(created.status()).toBe(201);
  const session = await created.json();

  try {
    const host = await pageAs(browser, 'ha');
    await host.setViewportSize({ width: 1366, height: 768 });
    await host.goto(`/host/${session.id}`);

    // Laptop: thẻ Người tham gia thấp, hình thuyền phải thu lại chứ không đè lên chữ.
    const waiting = host.getByText('Đang chờ người chơi…');
    await expect(waiting).toBeVisible();
    const boat = waiting.locator('xpath=preceding-sibling::*[1]');
    const boatBox = await boat.boundingBox();
    const textBox = await waiting.boundingBox();
    expect(boatBox && textBox).toBeTruthy();
    if (boatBox && textBox)
      expect(boatBox.y + boatBox.height).toBeLessThanOrEqual(textBox.y);

    const speedInfo = host.getByRole('button', {
      name: 'Giải thích: Tính điểm theo tốc độ trả lời',
    });
    await speedInfo.click();
    await expect(host.getByRole('tooltip')).toHaveText(
      'Câu đúng trả lời nhanh được nhiều điểm hơn (50 đến 100).',
    );
    await host.keyboard.press('Escape');
    await expect(host.getByRole('tooltip')).toHaveCount(0);

    // Điện thoại: tiêu đề ẩn trong hộp thoại không được rộng hơn màn. Esc đóng chú thích trước, hộp thoại còn mở.
    await host.setViewportSize({ width: 390, height: 844 });
    await host.getByRole('button', { name: 'Đổi lối chơi' }).click();
    const legend = host.getByRole('dialog').locator('legend').first();
    expect((await legend.boundingBox())?.width).toBeLessThanOrEqual(1);
    await speedInfo.click();
    await expect(host.getByRole('tooltip')).toBeVisible();
    await host.keyboard.press('Escape');
    await expect(host.getByRole('tooltip')).toHaveCount(0);
    await expect(host.getByRole('dialog')).toBeVisible();
  } finally {
    await api.post(`live-sessions/${session.id}/end`);
    await api.dispose();
  }
});

test('lưu cài đặt lỗi thì Bắt đầu phiên dừng lại, phòng còn CHỜ với cài đặt cũ', async ({
  browser,
  page: guest,
}) => {
  const api = await apiAs('ha');
  const created = await api.post('live-sessions', {
    data: { quizId: QUIZ_CPP, kind: 'OPEN', questionDuration: 30 },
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
    const start = host.getByRole('button', { name: 'Bắt đầu phiên' });
    await expect(start).toBeEnabled();

    let fail: (() => void) | undefined;
    const held = new Promise<void>((resolve) => (fail = resolve));
    await host.route(`**/live-sessions/${session.id}`, async (route) => {
      if (route.request().method() !== 'PATCH') return route.continue();
      await held;
      return route.abort();
    });
    let started = false;
    host.on('request', (request) => {
      if (request.url().endsWith(`/live-sessions/${session.id}/start`))
        started = true;
    });

    const duration = host.getByRole('textbox', {
      name: 'Thời gian mỗi câu (giây)',
    });
    await duration.fill('60');
    await start.click();
    await expect(start).toBeDisabled();
    fail?.();

    // Ô trở về giá trị máy chủ khi lượt lưu đã xong.
    await expect(duration).toHaveValue('30');
    await host.waitForTimeout(500);
    expect(started).toBe(false);
    const saved = await (await api.get(`live-sessions/${session.id}`)).json();
    expect([saved.status, saved.questionDuration]).toEqual(['WAITING', 30]);
  } finally {
    await api.post(`live-sessions/${session.id}/end`);
    await api.dispose();
  }
});
