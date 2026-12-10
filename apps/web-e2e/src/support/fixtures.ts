// Đăng nhập và gọi API cho test giao diện.
// Web chạy với NEXT_PUBLIC_AUTH_DEV_BYPASS=true: đặt id tài khoản seed vào localStorage `aq-dev-account` trước khi
// trang tải là đã đăng nhập, mọi request gửi X-Dev-Account-Id. Dữ liệu chỉ dùng tài khoản và quiz HCMUS của seed
// (apps/api/prisma/seed.ts). Test tự tạo dữ liệu mình cần qua API (phiên live, bài giao, quiz) để chạy lại được.
import {
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  type Page,
  request,
} from '@playwright/test';

const seedAccount = (i: number) =>
  `0b000000-0000-4000-8000-${String(i).padStart(12, '0')}`;

export const ACCOUNTS = {
  /** Nguyễn Thu Hà, Giảng viên HCMUS: chủ quiz C++, lớp CSC10004. */
  ha: seedAccount(1),
  /** Lê Quang Vinh, Quản trị tổ chức HCMUS (trang Thành viên). */
  vinh: seedAccount(2),
  /** Người học HCMUS (trang.lt@hcmus.edu.vn). */
  trang: seedAccount(6),
} as const;
export type Who = keyof typeof ACCOUNTS;

/** Quiz "Lập trình C++" của Hà (seed), đã xuất bản, riêng tư, 4 câu một đáp án; câu 1 đáp án đúng là A. */
export const QUIZ_CPP = '0c000000-0000-4000-8000-000000000003';

export const API_URL = process.env['API_URL'] ?? 'http://localhost:3333/api/v1';

/** Đăng nhập cả context như tài khoản `who` (mọi trang mở sau đó); null giữ là khách. */
export async function loginAs(context: BrowserContext, who: Who | null) {
  if (!who) return;
  await context.addInitScript(
    (id) => localStorage.setItem('aq-dev-account', id),
    ACCOUNTS[who],
  );
}

/** Gọi API như tài khoản `who`, dùng để chuẩn bị dữ liệu. */
export function apiAs(who: Who): Promise<APIRequestContext> {
  return request.newContext({
    baseURL: `${API_URL}/`,
    extraHTTPHeaders: { 'X-Dev-Account-Id': ACCOUNTS[who] },
  });
}

/** Trang đã đăng nhập như `who`, trong context riêng. */
export async function pageAs(browser: Browser, who: Who): Promise<Page> {
  const context = await browser.newContext();
  await loginAs(context, who);
  return context.newPage();
}
