// Phòng Live với nội dung dài và màn hẹp (DESIGN.md §5): câu hỏi tới 500 ký tự và đáp án tới 200 ký tự phải đọc được
// hết, trên màn chiếu 1280×720 (co chữ, không dưới 20px) lẫn điện thoại người chơi (cuộn dọc); màn đang chạy của chủ
// phiên trên điện thoại không chồng nút, không tràn mép, không cuộn ngang.
/// <reference lib="dom" />
// Các hàm đo bên dưới chạy trong trang (Locator.evaluate), cần kiểu DOM mà tsconfig của bộ test không nạp sẵn.
import {
  type APIRequestContext,
  type Locator,
  type Page,
  expect,
  test,
} from '@playwright/test';
import { apiAs, pageAs } from './support/fixtures';

const QUESTION =
  'Trong học phần CSC10004 Cấu trúc dữ liệu và giải thuật, khi cài đặt bảng băm địa chỉ mở với phương pháp dò tuyến tính trên mảng có kích thước m và hệ số tải α tiến gần tới 1, phát biểu nào dưới đây mô tả đúng nhất số lần dò trung bình của một phép tìm kiếm không thành công, và vì sao khi đó cần băm lại toàn bộ bảng sang một mảng lớn hơn thay vì chỉ xoá bớt phần tử?';
/** Tên dài gần giới hạn 120 ký tự: trên màn chiếu phải cắt "…" một dòng, không đẩy đầu trang thành hai hàng. */
const QUIZ_TITLE =
  'CSC10004 · Cấu trúc dữ liệu và giải thuật · Bảng băm địa chỉ mở, dò tuyến tính và băm lại (kiểm thử nội dung dài)';
const OPTIONS = [
  'Số lần dò tăng xấp xỉ theo 1/(1−α)² nên hiệu năng suy giảm rất nhanh; cần băm lại sang bảng lớn hơn để đưa hệ số tải về dưới ngưỡng an toàn, thường là 0,5 đến 0,75',
  'Số lần dò luôn là hằng số O(1) bất kể hệ số tải',
  'Số lần dò tăng tuyến tính theo m nhưng không phụ thuộc α, vì vậy băm lại không giúp cải thiện gì cho phép tìm kiếm không thành công trong bảng băm địa chỉ mở',
  'Không xác định được',
];

/**
 * Số px chữ của phần tử bị cắt mà không cuộn tới được: phần nằm ngoài một tổ tiên ẩn tràn (overflow hidden, clip),
 * hoặc phần tràn của chính nó khi nó ẩn tràn. Gặp tổ tiên cuộn được thì dừng: phần đó người dùng cuộn tới được.
 */
const hiddenPx = (target: Locator) =>
  target.evaluate((el) => {
    const hides = (node: Element) =>
      /(hidden|clip)/.test(getComputedStyle(node).overflowY);
    const scrolls = (node: Element) =>
      /(auto|scroll)/.test(getComputedStyle(node).overflowY);
    let cut = hides(el) ? el.scrollHeight - el.clientHeight : 0;
    const box = el.getBoundingClientRect();
    for (
      let p = el.parentElement;
      p && p !== document.body;
      p = p.parentElement
    ) {
      if (scrolls(p)) break;
      if (!hides(p)) continue;
      const outer = p.getBoundingClientRect();
      cut = Math.max(cut, outer.top - box.top, box.bottom - outer.bottom);
    }
    return Math.max(0, Math.round(cut));
  });

const fontPx = (target: Locator) =>
  target.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));

/** Khung của một phần tử đang hiện; không có thì test dừng ở đây với lời báo rõ. */
async function boxOf(target: Locator) {
  const box = await target.boundingBox();
  if (!box) throw new Error('Phần tử không hiện trên màn');
  return box;
}

/**
 * Id quiz một câu có câu hỏi và đáp án dài của tài khoản Hà. Quiz đã mở phiên live thì API không cho xoá
 * (QUIZ_HAS_ACTIVITIES), nên dùng lại quiz theo tên cố định, chưa có mới tạo và xuất bản.
 */
async function longContentQuiz(api: APIRequestContext): Promise<string> {
  const listed = await api.get('quizzes', {
    // `q` nhận tối đa 100 ký tự: tìm theo đoạn cuối của tên rồi so khớp cả tên.
    params: { q: 'kiểm thử nội dung dài', pageSize: 50 },
  });
  if (!listed.ok())
    throw new Error(`Không đọc được danh sách quiz: ${listed.status()}`);
  const items = (await listed.json()).data as {
    id: string;
    title: string;
    status: string;
  }[];
  const existing = items.find(
    (item) => item.title === QUIZ_TITLE && item.status === 'PUBLISHED',
  );
  if (existing) return existing.id;
  const quiz = await (await api.post('quizzes')).json();
  const saved = await api.put(`quizzes/${quiz.id}`, {
    data: {
      title: QUIZ_TITLE,
      description: 'Quiz của bộ kiểm thử giao diện: nội dung dài.',
      questions: [{ text: QUESTION, options: OPTIONS, correctIndex: 0 }],
      version: quiz.version,
    },
  });
  if (!saved.ok()) throw new Error(`Không lưu được quiz: ${saved.status()}`);
  const published = await api.post(`quizzes/${quiz.id}/publish`, {
    data: { visibility: 'PRIVATE' },
  });
  if (!published.ok())
    throw new Error(`Không xuất bản được quiz: ${published.status()}`);
  return quiz.id as string;
}

const horizontalScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test('câu hỏi và đáp án dài: màn chiếu co chữ cho vừa, máy người chơi cuộn được; chủ phiên trên điện thoại không vỡ', async ({
  browser,
}) => {
  const api = await apiAs('ha');
  const quizId = await longContentQuiz(api);
  const created = await api.post('live-sessions', {
    data: { quizId, kind: 'OPEN', questionDuration: 120 },
  });
  expect(created.status()).toBe(201);
  const session = await created.json();

  try {
    // Người chơi trên điện thoại 375×812 vào bằng PIN.
    const guestContext = await browser.newContext({
      viewport: { width: 375, height: 812 },
    });
    const guest = await guestContext.newPage();
    await guest.goto('/join');
    await guest.getByLabel('Mã PIN').fill(session.pin);
    await guest.getByLabel('Tên hiển thị').fill('Khách E2E');
    await guest.getByRole('button', { name: 'Vào phòng', exact: true }).click();
    await expect(
      guest.getByRole('heading', { name: 'Đã vào phòng' }),
    ).toBeVisible();

    // Màn chiếu ở khung chuẩn 1280×720.
    const projector = await pageAs(browser, 'ha');
    await projector.setViewportSize({ width: 1280, height: 720 });
    await projector.goto(`/host/${session.id}`);
    await projector.getByRole('button', { name: 'Bắt đầu phiên' }).click();

    const projected = projector.getByRole('heading', { name: QUESTION });
    await expect(projected).toBeVisible();
    // Chữ co lại sau lượt đo đầu: chờ tới khi không còn phần nào bị cắt. useFitText chấp nhận lệch 1px do trình
    // duyệt làm tròn, nên ngưỡng ở đây là 2px (trước khi sửa câu này bị cắt gần 100px).
    await expect.poll(() => hiddenPx(projected)).toBeLessThanOrEqual(2);
    expect(await fontPx(projected)).toBeGreaterThanOrEqual(20);
    for (const option of OPTIONS) {
      const text = projector.getByText(option, { exact: true });
      await expect.poll(() => hiddenPx(text)).toBeLessThanOrEqual(2);
      expect(await fontPx(text)).toBeGreaterThanOrEqual(20);
    }
    // Nội dung này phải vừa khung nhờ co chữ, không rơi vào nhánh dự phòng "tràn ở cỡ nhỏ nhất thì cuộn".
    await expect(projector.locator('[data-fit-overflow]')).toHaveCount(0);
    // Tên quiz dài không đẩy đầu trang thành hai hàng (đầu trang một hàng cao 68px).
    expect(
      (await projector.getByRole('banner').boundingBox())?.height,
    ).toBeLessThanOrEqual(76);

    // Máy người chơi: không chữ nào bị cắt; cuộn tới cuối vẫn thấy đồng hồ và nút Gửi đáp án.
    const asked = guest.getByRole('heading', { name: QUESTION });
    await expect(asked).toBeVisible();
    expect(await hiddenPx(asked)).toBe(0);
    for (const option of OPTIONS)
      expect(await hiddenPx(guest.getByText(option, { exact: true }))).toBe(0);
    await guest.getByText(OPTIONS[3], { exact: true }).scrollIntoViewIfNeeded();
    await expect(guest.getByRole('timer')).toBeInViewport();
    await expect(
      guest.getByRole('button', { name: 'Gửi đáp án' }),
    ).toBeInViewport();
    expect(await horizontalScroll(guest)).toBe(0);

    // Chủ phiên cầm điện thoại 375×812, cùng phiên đang chạy.
    const phone = await pageAs(browser, 'ha');
    await phone.setViewportSize({ width: 375, height: 812 });
    await phone.goto(`/host/${session.id}`);
    const end = phone.getByRole('button', { name: 'Kết thúc phiên' });
    const next = phone.getByRole('button', { name: 'Chuyển câu' });
    const answered = phone.getByText('đã trả lời');
    await expect(next).toBeVisible();
    const [endBox, nextBox, answeredBox] = await Promise.all([
      boxOf(end),
      boxOf(next),
      boxOf(answered),
    ]);
    // Hai nút cùng hàng, không chồng nhau, nằm trọn trong màn, không đè lên dòng số đã trả lời.
    expect(endBox.x).toBeGreaterThanOrEqual(0);
    expect(nextBox.x + nextBox.width).toBeLessThanOrEqual(375);
    expect(endBox.x + endBox.width).toBeLessThanOrEqual(nextBox.x);
    expect(answeredBox.y + answeredBox.height).toBeLessThanOrEqual(endBox.y);
    expect(await horizontalScroll(phone)).toBe(0);
    // Câu hỏi đọc được hết (cột câu hỏi cuộn dọc).
    expect(await hiddenPx(phone.getByRole('heading', { name: QUESTION }))).toBe(
      0,
    );

    // Mở rồi huỷ hộp "Chuyển câu sớm?": màn không bị trượt ngang.
    await next.click();
    await phone.getByRole('button', { name: /^(Hủy|Huỷ)$/ }).click();
    expect(
      await phone.getByRole('banner').evaluate((el) => {
        let left = 0;
        for (let p = el.parentElement; p; p = p.parentElement)
          left = Math.max(left, p.scrollLeft);
        return left;
      }),
    ).toBe(0);

    // Mở cột Người tham gia: danh sách thay chỗ câu hỏi và rộng gần hết màn.
    await phone.getByRole('button', { name: /người tham gia/i }).click();
    const people = phone.getByRole('complementary', { name: 'Người tham gia' });
    await expect(people).toBeVisible();
    expect((await people.boundingBox())?.width).toBeGreaterThan(300);
    await expect(people.getByText('Khách E2E')).toBeVisible();
  } finally {
    await api.post(`live-sessions/${session.id}/end`);
    await api.dispose();
  }
});
