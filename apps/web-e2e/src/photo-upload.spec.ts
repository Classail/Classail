/// <reference lib="dom" />
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { apiAs, loginAs } from './support/fixtures';

/**
 * Ảnh iPhone (HEIC) cho ảnh đại diện và ảnh bìa quiz (RB-101, RB-151). Chromium không tự mở được HEIC nên test chạy qua
 * bộ giải mã thật. Ảnh mẫu 640×480: nửa trái đỏ, nửa phải xanh.
 */
const IPHONE = join(__dirname, 'fixtures/iphone.heic');

/** Postgres tạm không có kho ảnh: chặn request tải ảnh, giữ lại JPEG đã gửi. */
async function catchUpload(page: Page, url: string, json: unknown) {
  const sent: { jpeg: Buffer } = { jpeg: Buffer.alloc(0) };
  await page.route(url, async (route) => {
    if (route.request().method() !== 'PUT') return route.fallback();
    const body = route.request().postDataBuffer() ?? Buffer.alloc(0);
    sent.jpeg = body.subarray(
      body.indexOf(Buffer.from('ffd8ff', 'hex')),
      body.lastIndexOf(Buffer.from('ffd9', 'hex')) + 2,
    );
    await route.fulfill({
      headers: {
        'access-control-allow-origin': new URL(page.url()).origin,
        'access-control-allow-credentials': 'true',
      },
      json,
    });
  });
  return sent;
}

/** Cỡ ảnh và màu ở giữa nửa trái, nửa phải. */
const look = (page: Page, jpeg: Buffer) =>
  page.evaluate(
    async (src) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      const canvas = document.createElement('canvas');
      const { naturalWidth: w, naturalHeight: h } = image;
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('canvas');
      ctx.drawImage(image, 0, 0);
      const side = (x: number) => {
        const [r, , b] = ctx.getImageData(x, h / 2, 1, 1).data;
        return r > b ? 'đỏ' : 'xanh';
      };
      return { w, h, left: side(w / 4), right: side((w * 3) / 4) };
    },
    `data:image/jpeg;base64,${jpeg.toString('base64')}`,
  );

test('ảnh bìa quiz: chọn ảnh HEIC thì gửi JPEG', async ({ context, page }) => {
  const api = await apiAs('ha');
  const quiz = await (await api.post('quizzes')).json();
  try {
    const sent = await catchUpload(page, `**/quizzes/${quiz.id}/cover`, quiz);
    await loginAs(context, 'ha');
    await page.goto(`/quizzes/${quiz.id}`);
    await page.getByRole('button', { name: 'Cài đặt', exact: true }).click();
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Tải ảnh bìa' }).click();
    await (await chooser).setFiles(IPHONE);
    await expect(page.getByText('Đã cập nhật ảnh bìa.')).toBeVisible();
    expect(await look(page, sent.jpeg)).toEqual({
      w: 640,
      h: 480,
      left: 'đỏ',
      right: 'xanh',
    });
  } finally {
    await api.delete(`quizzes/${quiz.id}`);
    await api.dispose();
  }
});

test('ảnh đại diện: chọn ảnh HEIC thì chỉnh khung rồi gửi JPEG 512 px', async ({
  context,
  page,
}) => {
  const api = await apiAs('ha');
  const me = await (await api.get('me')).json();
  await api.dispose();
  const sent = await catchUpload(page, '**/me/avatar/image?*', me);
  await loginAs(context, 'ha');
  await page.goto('/?settings=account');
  await page.getByRole('button', { name: 'Đổi ảnh', exact: true }).click();
  await page.getByTestId('avatar-file').setInputFiles(IPHONE);
  await expect(
    page.getByRole('dialog', { name: 'Chỉnh khung ảnh' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Lưu ảnh' }).click();
  await expect(page.getByText('Đã đổi ảnh đại diện')).toBeVisible();
  expect(await look(page, sent.jpeg)).toEqual({
    w: 512,
    h: 512,
    left: 'đỏ',
    right: 'xanh',
  });
});
