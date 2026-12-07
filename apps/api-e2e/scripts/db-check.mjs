// Kiểm tra database trên Postgres tạm (docs/testing/e2e.md mục 5), chạy sau `api:db-migrate` và `api:db-seed`,
// trước e2e:
// 1. Migration khớp schema.prisma: áp hết migration rồi so database với schema, khác nhau là lỗi. Bắt trường hợp
//    sửa schema mà quên migration, hay migration viết tay tạo thứ schema không khai báo (lần `migrate dev` sau sẽ
//    sinh migration xoá nó).
// 2. Seed chạy lại được: chạy seed lần nữa, số dòng mọi bảng không đổi.
// Chỉ chạy trên localhost hoặc service `postgres` của CI. Không chạy lên Supabase dùng chung.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const apiDir = join(dirname(fileURLToPath(import.meta.url)), '../../api');
const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!url)
  fail(
    'Thiếu DIRECT_URL hoặc DATABASE_URL trỏ vào Postgres tạm (docs/testing/e2e.md).',
  );
const host = new URL(url).hostname;
if (!['localhost', '127.0.0.1', '::1', 'postgres'].includes(host))
  fail(
    `Không kiểm tra trên database ${host}: bước này chạy lại seed. Dùng Postgres tạm (docs/testing/e2e.md).`,
  );

// Seed không tạo người dùng Supabase Auth: để trống hai biến này thì dotenv không nạp giá trị từ apps/api/.env.
const env = {
  ...process.env,
  DIRECT_URL: url,
  DATABASE_URL: url,
  SUPABASE_URL: '',
  SUPABASE_SECRET_KEY: '',
};

function fail(message) {
  console.error(`\n✗ ${message}\n`);
  process.exit(1);
}

function prisma(args) {
  return spawnSync('pnpm', ['exec', 'prisma', ...args], {
    cwd: apiDir,
    env,
    encoding: 'utf8',
  });
}

async function rowCounts() {
  const db = new pg.Client({ connectionString: url });
  await db.connect();
  try {
    const tables = await db.query(
      `select table_name from information_schema.tables
       where table_schema = 'public' and table_type = 'BASE TABLE' and table_name <> '_prisma_migrations'
       order by table_name`,
    );
    const counts = {};
    for (const { table_name } of tables.rows) {
      const res = await db.query(
        `select count(*)::int as n from "${table_name}"`,
      );
      counts[table_name] = res.rows[0].n;
    }
    return counts;
  } finally {
    await db.end();
  }
}

// 1. Migration khớp schema.
const diff = prisma([
  'migrate',
  'diff',
  '--from-config-datasource',
  '--to-schema',
  'prisma/schema.prisma',
  '--exit-code',
]);
if (diff.status === 2)
  fail(
    'Database sau khi áp migration khác schema.prisma. Thêm migration mới cho phần schema đã đổi, hoặc khai báo ' +
      'trong schema thứ migration đã tạo (index có điều kiện dùng `where: raw(...)`).\n\n' +
      diff.stdout,
  );
if (diff.status !== 0)
  fail(`prisma migrate diff lỗi:\n${diff.stdout}\n${diff.stderr}`);
console.log('✓ Migration khớp schema.prisma.');

// 2. Seed chạy lại được.
const before = await rowCounts();
const seed = prisma(['db', 'seed']);
if (seed.status !== 0)
  fail(`Chạy lại seed lỗi:\n${seed.stdout}\n${seed.stderr}`);
const after = await rowCounts();
const changed = Object.keys({ ...before, ...after }).filter(
  (t) => before[t] !== after[t],
);
if (changed.length)
  fail(
    'Chạy lại seed làm đổi số dòng (seed phải upsert theo id cố định):\n' +
      changed
        .map((t) => `  ${t}: ${before[t] ?? 0} → ${after[t] ?? 0}`)
        .join('\n'),
  );
console.log(
  `✓ Chạy lại seed không đổi số dòng của ${Object.keys(after).length} bảng.`,
);
