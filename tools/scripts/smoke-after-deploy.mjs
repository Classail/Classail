#!/usr/bin/env node
// Smoke sau deploy (docs/testing/ci-cd.md mục 3): gọi API (và web nếu có địa chỉ) vừa deploy, chỉ bằng GET và
// OPTIONS, không ghi gì vào database. Chạy trong deploy-staging, deploy-production sau bước chờ /health; chạy tay:
//   API_URL=https://aquora-api-staging.onrender.com WEB_URL=https://aquora-dev.vercel.app node tools/scripts/smoke-after-deploy.mjs
// Chỉ dùng thư viện có sẵn của Node (fetch), không cần pnpm install.
import { appendFileSync } from 'node:fs';

const apiBase = (process.env.API_URL ?? '').replace(/\/+$/, '');
const webBase = (process.env.WEB_URL ?? '').replace(/\/+$/, '');
if (!apiBase) {
  console.error('Thiếu API_URL, ví dụ https://aquora-api-staging.onrender.com');
  process.exit(1);
}
const api = `${apiBase}/api/v1`;

const results = [];

async function check(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`✓ ${name}`);
  } catch (e) {
    results.push({ name, ok: false, detail: e.message });
    console.log(`✗ ${name}: ${e.message}`);
  }
}

async function get(url, init = {}) {
  const res = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(30_000),
  });
  const text = await res.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    // Không phải JSON (trang web): giữ text.
  }
  return { res, body, text };
}

function expect(cond, message) {
  if (!cond) throw new Error(message);
}

await check('API /health: status ok, database up', async () => {
  const { res, body } = await get(`${api}/health`);
  expect(res.status === 200, `HTTP ${res.status}`);
  expect(
    body?.status === 'ok' && body?.database === 'up',
    JSON.stringify(body),
  );
});

await check('Route mở: danh sách quiz công khai trả 200 có data', async () => {
  const { res, body } = await get(`${api}/public-quizzes?pageSize=1`);
  expect(res.status === 200, `HTTP ${res.status}`);
  expect(Array.isArray(body?.data), 'body không có mảng data (Paginated)');
});

await check(
  'Route mở không đọc database: danh sách nhân vật live',
  async () => {
    const { res, body } = await get(`${api}/live-avatars`);
    expect(res.status === 200, `HTTP ${res.status}`);
    expect(
      Array.isArray(body?.animals) && body.animals.length > 0,
      'không có animals',
    );
  },
);

await check(
  'Chưa đăng nhập vào route cần đăng nhập: 401 ProblemDetails',
  async () => {
    const { res, body } = await get(`${api}/me`);
    expect(res.status === 401, `HTTP ${res.status}, mong đợi 401`);
    expect(
      (res.headers.get('content-type') ?? '').includes(
        'application/problem+json',
      ),
      `content-type ${res.headers.get('content-type')}`,
    );
    expect(body?.code === 'UNAUTHENTICATED', `code ${body?.code}`);
  },
);

await check('PIN không có: 404, không lỗi 5xx', async () => {
  const { res } = await get(`${api}/live-rooms/000000`);
  expect(res.status === 404, `HTTP ${res.status}, mong đợi 404`);
});

if (webBase) {
  await check('CORS: API nhận origin của web', async () => {
    const res = await fetch(`${api}/me`, {
      method: 'OPTIONS',
      headers: {
        Origin: webBase,
        'Access-Control-Request-Method': 'GET',
        'Access-Control-Request-Headers': 'authorization',
      },
      signal: AbortSignal.timeout(30_000),
    });
    const allowed = res.headers.get('access-control-allow-origin');
    expect(
      allowed === webBase,
      `access-control-allow-origin: ${allowed ?? '(không có)'}; kiểm tra WEB_ORIGIN của API`,
    );
  });

  await check('Web: trang đăng nhập trả 200', async () => {
    const { res, text } = await get(`${webBase}/login`);
    expect(res.status === 200, `HTTP ${res.status}`);
    expect(/<html/i.test(text), 'không phải trang HTML');
  });
} else {
  console.log('- Không có WEB_URL: bỏ qua kiểm tra CORS và trang web.');
}

const failed = results.filter((r) => !r.ok);
if (process.env.GITHUB_STEP_SUMMARY) {
  const lines = [
    `### Smoke sau deploy: ${failed.length ? `${failed.length} lỗi` : 'đạt'}`,
    '',
    `API: ${apiBase}${webBase ? `, web: ${webBase}` : ''}`,
    '',
    ...results.map(
      (r) => `- ${r.ok ? '✅' : '❌'} ${r.name}${r.ok ? '' : `: ${r.detail}`}`,
    ),
    '',
  ];
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n'));
}
if (failed.length) {
  console.error(`\n${failed.length}/${results.length} kiểm tra lỗi.`);
  process.exit(1);
}
console.log(`\n${results.length}/${results.length} kiểm tra đạt.`);
