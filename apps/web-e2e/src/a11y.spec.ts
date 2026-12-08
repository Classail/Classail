// Khả năng truy cập (NFR, DESIGN.md): quét axe-core các trang chính theo chuẩn WCAG 2.1 A, AA.
// Đỏ khi có vi phạm mức serious hoặc critical chưa có trong KNOWN; vi phạm nhẹ hơn chỉ đính kèm báo cáo (axe.json).
import AxeBuilder from '@axe-core/playwright';
import { type Page, type TestInfo, expect, test } from '@playwright/test';
import { type Who, loginAs } from './support/fixtures';

/**
 * Vi phạm đã biết, chờ sửa ở web: mã quy tắc axe và mẫu khớp HTML của phần tử (selector đổi giữa bản dev và bản
 * build nên so theo HTML). Sửa xong thì xoá dòng; vi phạm mới không khớp vẫn đỏ.
 * label-content-name-mismatch (WCAG 2.5.3): tên đọc được (aria-label) của logo, nút nhập PIN và nút tài khoản ở
 * thanh bên không chứa chữ hiện trên màn, nên người dùng điều khiển bằng giọng nói gọi theo chữ nhìn thấy không bấm được.
 */
const KNOWN: { rule: string; html: RegExp }[] = [
  {
    rule: 'label-content-name-mismatch',
    html: /aria-label="Về trang vào Aquora"/,
  },
  { rule: 'label-content-name-mismatch', html: /class="side-pin"/ },
  { rule: 'label-content-name-mismatch', html: /aria-label="Tài khoản: / },
];
const isKnown = (rule: string, html: string) =>
  KNOWN.some((k) => k.rule === rule && k.html.test(html));

/** Trang quét, kèm tài khoản đăng nhập (null: khách). */
const PAGES: { path: string; who: Who | null }[] = [
  { path: '/', who: null },
  { path: '/login', who: null },
  { path: '/join', who: null },
  { path: '/explore', who: null },
  { path: '/quizzes', who: 'ha' },
  { path: '/learn', who: 'trang' },
];

async function seriousViolations(page: Page, info: TestInfo) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  await info.attach('axe.json', {
    body: JSON.stringify(result.violations, null, 2),
    contentType: 'application/json',
  });
  return result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => ({
      ...v,
      nodes: v.nodes.filter((n) => !isKnown(v.id, n.html)),
    }))
    .filter((v) => v.nodes.length > 0)
    .map(
      (v) =>
        `${v.id} (${v.impact}): ${v.nodes.length} chỗ, ví dụ ${v.nodes[0]?.target.join(' ')}`,
    );
}

for (const { path, who } of PAGES) {
  test(`a11y: ${path} (${who ?? 'khách'})`, async ({ context, page }, info) => {
    await loginAs(context, who);
    await page.goto(path);
    // Tiêu đề trang hiện là đã qua màn chờ tải.
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    expect(await seriousViolations(page, info)).toEqual([]);
  });
}
