// Gọi API trong e2e với danh tính cụ thể và kiểm tra mã trả về.
// Đăng nhập bằng header X-Dev-Account-Id (API chạy với AUTH_DEV_BYPASS=true trên database tạm), khách live bằng
// X-Participant-Token, giống cách frontend gọi.
//
// Endpoint còn TODO(SCRUM-xx) trả 501. Khi đó kiểm tra được ghi là "đang chờ endpoint" thay vì đỏ, để bộ test
// chạy được trên CI ngay từ bây giờ; endpoint nào được cài xong thì kiểm tra của nó tự có hiệu lực.
// E2E_STRICT=true coi 501 là lỗi (dùng khi nghiệm thu, lúc mọi endpoint phải xong).
import axios, { type AxiosInstance, type AxiosResponse } from 'axios';
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { ACCOUNTS, type Who } from './data';

const host = process.env['HOST'] ?? 'localhost';
const port = process.env['PORT'] ?? '3333';
const baseURL = `http://${host}:${port}/api/v1`;

const STRICT = process.env['E2E_STRICT'] === 'true';
/** Mỗi dòng một kiểm tra đã gọi (mã HTTP, mô tả, chi tiết nếu 501), cách nhau bằng tab. global-teardown tổng hợp. */
export const CHECKS_FILE = join(__dirname, '../../test-output/e2e-checks.tsv');

function client(headers: Record<string, string>): AxiosInstance {
  return axios.create({
    baseURL,
    headers,
    // Tự kiểm tra mã trả về bằng expectStatus(); axios không ném lỗi với 4xx, 5xx.
    validateStatus: () => true,
  });
}

/** Gọi API như tài khoản có id này, cho tài khoản test tự tạo ngoài ACCOUNTS. */
export const asAccount = (accountId: string): AxiosInstance =>
  client({ 'X-Dev-Account-Id': accountId });

/** Gọi API như tài khoản `who` đang đăng nhập. */
export const as = (who: Who): AxiosInstance => asAccount(ACCOUNTS[who]);

/** Gọi API như người tham gia live đang giữ participantToken. */
export const participant = (token: string): AxiosInstance =>
  client({ 'X-Participant-Token': token });

/** Gọi API không đăng nhập. */
export const anon = (): AxiosInstance => client({});

/**
 * Kiểm tra mã trả về thuộc `allowed`. Trả true nếu đã kiểm tra, false nếu endpoint còn TODO (501) và được ghi
 * là đang chờ; dùng giá trị trả về để bỏ qua các kiểm tra tiếp theo dựa trên body.
 */
export function expectStatus(
  res: AxiosResponse,
  allowed: number[],
  what: string,
): boolean {
  const pending = res.status === 501 && !STRICT;
  const detail = pending ? String(res.data?.detail ?? 'TODO') : '';
  appendFileSync(CHECKS_FILE, `${res.status}\t${what}\t${detail}\n`);
  if (pending) return false;
  if (!allowed.includes(res.status)) {
    const body = JSON.stringify(res.data)?.slice(0, 400);
    throw new Error(
      `${what}: mong đợi HTTP ${allowed.join(' hoặc ')}, nhận ${res.status}. Body: ${body}`,
    );
  }
  return true;
}

/** Bị từ chối vì không có quyền hoặc không thấy tài nguyên (RB-19: không lộ việc tài nguyên có tồn tại). */
export const DENIED = [403, 404];
