import { killPort } from '@nx/node/utils';
import { existsSync, readFileSync } from 'node:fs';
import { CHECKS_FILE } from './http';

/**
 * Tổng hợp các kiểm tra đã gọi: bao nhiêu kiểm tra chạy trên endpoint thật, bao nhiêu đang chờ endpoint (501),
 * nhóm theo task Jira. Chi tiết từng kiểm tra ở apps/api-e2e/test-output/e2e-checks.tsv.
 */
function report() {
  if (!existsSync(CHECKS_FILE)) return;
  const rows = readFileSync(CHECKS_FILE, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\t'));
  if (rows.length === 0) return;
  const pending = rows.filter(([status]) => status === '501');
  console.log(
    `\nKiểm tra e2e: ${rows.length - pending.length} chạy trên endpoint thật, ${pending.length} đang chờ endpoint (501).`,
  );
  if (pending.length === 0) return;
  const byTask = new Map<string, number>();
  for (const [, , detail] of pending) {
    const task = /SCRUM-\d+/.exec(detail ?? '')?.[0] ?? 'TODO';
    byTask.set(task, (byTask.get(task) ?? 0) + 1);
  }
  console.log('Endpoint xong thì kiểm tra tự có hiệu lực:');
  for (const [task, n] of [...byTask].sort())
    console.log(`  ${task}: ${n} kiểm tra`);
}

module.exports = async function () {
  report();
  const port = process.env.PORT ? Number(process.env.PORT) : 3333;
  await killPort(port);
  console.log(globalThis.__TEARDOWN_MESSAGE__);
};
