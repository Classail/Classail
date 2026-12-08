// Kiểm thử giao diện web bằng Playwright (docs/testing/web-e2e.md). Chạy trên API thật với database tạm, đăng nhập
// bằng tài khoản seed qua chế độ dev (AUTH_DEV_BYPASS), chỉ Chromium.
// - Trên máy: tự bật `nx serve api` và `next dev` nếu chưa chạy (dùng lại server đang chạy ở cổng 3333, 3000).
// - CI (biến CI): API đã build (`node apps/api/dist/main.js`), web đã `next build` ở bước trước, chạy `next start`.
// Database: API đọc DATABASE_URL như api-e2e (Postgres tạm, docs/testing/e2e.md). Không trỏ vào Supabase dùng chung.
import { defineConfig, devices } from '@playwright/test';
import { nxE2EPreset } from '@nx/playwright/preset';
import { workspaceRoot } from '@nx/devkit';

const CI = !!process.env['CI'];
const webURL = process.env['BASE_URL'] ?? 'http://localhost:3000';
const apiURL = process.env['API_URL'] ?? 'http://localhost:3333/api/v1';

export default defineConfig({
  ...nxE2EPreset(import.meta.dirname, { testDir: './src' }),
  // Các bộ test dùng chung database và tài khoản seed: chạy lần lượt cho dễ đọc lỗi.
  workers: 1,
  fullyParallel: false,
  retries: CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: webURL,
    locale: 'vi-VN',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: [
    {
      command: CI ? 'node apps/api/dist/main.js' : 'pnpm nx run api:serve',
      url: `${apiURL}/health`,
      reuseExistingServer: !CI,
      cwd: workspaceRoot,
      timeout: 180_000,
      env: { AUTH_DEV_BYPASS: 'true' },
    },
    {
      command: CI
        ? 'pnpm --dir apps/web exec next start -p 3000'
        : 'pnpm --dir apps/web exec next dev -p 3000',
      url: `${webURL}/login`,
      reuseExistingServer: !CI,
      cwd: workspaceRoot,
      timeout: 300_000,
      env: {
        NEXT_PUBLIC_AUTH_DEV_BYPASS: 'true',
        NEXT_PUBLIC_API_URL: apiURL,
      },
    },
  ],
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
