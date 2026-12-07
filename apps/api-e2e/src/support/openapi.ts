// Đọc danh sách endpoint từ hai nguồn để so khớp: Swagger của API đang chạy (/api/docs-json) và các bảng endpoint
// ở docs/backend/rest-api.md (dòng `| GET | `/me` | Quyền | ... |`).
import axios from 'axios';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface Endpoint {
  method: HttpMethod;
  /** Đường dẫn sau /api/v1, tham số dạng `{orgId}`. */
  path: string;
  /** Cột Quyền ở rest-api.md (chỉ có với endpoint đọc từ tài liệu). */
  access?: string;
}

const METHODS: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
const host = process.env['HOST'] ?? 'localhost';
const port = process.env['PORT'] ?? '3333';
export const REST_API_DOC = join(
  __dirname,
  '../../../../docs/backend/rest-api.md',
);

/** Khoá so khớp: bỏ tên tham số vì tài liệu và code có thể đặt tên khác nhau (`{id}` và `{quizId}`). */
export const endpointKey = (e: Endpoint) =>
  `${e.method} ${e.path.replace(/\{[^}]+\}/g, '{}')}`;

export async function openApiEndpoints(): Promise<Endpoint[]> {
  const res = await axios.get(`http://${host}:${port}/api/docs-json`);
  const paths = res.data.paths as Record<string, Record<string, unknown>>;
  const out: Endpoint[] = [];
  for (const [full, ops] of Object.entries(paths)) {
    const path = full.replace(/^\/api\/v1/, '') || '/';
    for (const m of Object.keys(ops)) {
      const method = m.toUpperCase() as HttpMethod;
      if (METHODS.includes(method)) out.push({ method, path });
    }
  }
  return out;
}

export function docEndpoints(): Endpoint[] {
  const out: Endpoint[] = [];
  const row =
    /^\|\s*(GET|POST|PUT|PATCH|DELETE)\s*\|\s*`([^`]+)`\s*\|([^|]*)\|/;
  for (const line of readFileSync(REST_API_DOC, 'utf8').split('\n')) {
    const m = row.exec(line);
    if (!m) continue;
    out.push({
      method: m[1] as HttpMethod,
      path: m[2].split('?')[0].trim(),
      access: m[3].trim(),
    });
  }
  return out;
}

/** Thay tham số đường dẫn bằng giá trị giả: id dạng UUID không tồn tại, tham số khác một chuỗi ngắn. */
export function fillPath(path: string): string {
  return path.replace(/\{([^}]+)\}/g, (_, name: string) =>
    /id$/i.test(name) ? '00000000-0000-4000-8000-000000000000' : 'x',
  );
}
