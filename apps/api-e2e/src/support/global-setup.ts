import { waitForPortOpen } from '@nx/node/utils';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import {
  assertSafeDatabase,
  clearLiveSessionCache,
  e2eDatabaseUrl,
  withDb,
} from './db';
import { loadFixtures } from './fixtures';
import { CHECKS_FILE } from './http';

/* eslint-disable */
var __TEARDOWN_MESSAGE__: string;

module.exports = async function () {
  const host = process.env.HOST ?? 'localhost';
  const port = process.env.PORT ? Number(process.env.PORT) : 3333;
  await waitForPortOpen(port, { host });

  mkdirSync(dirname(CHECKS_FILE), { recursive: true });
  writeFileSync(CHECKS_FILE, '');

  // Có database tạm thì nạp fixtures (sau migrate và seed, docs/testing/e2e.md). Không có thì các bộ test cần
  // dữ liệu tự bỏ qua, chỉ chạy kiểm tra không cần database.
  const url = e2eDatabaseUrl();
  if (url) {
    assertSafeDatabase(url);
    await withDb(loadFixtures);
    await clearLiveSessionCache();
    console.log('\nĐã nạp fixtures e2e.\n');
  } else {
    console.log(
      '\nKhông có E2E_DATABASE_URL hay DATABASE_URL: bỏ qua các bộ test cần dữ liệu.\n',
    );
  }

  globalThis.__TEARDOWN_MESSAGE__ = '\nTearing down...\n';
};
