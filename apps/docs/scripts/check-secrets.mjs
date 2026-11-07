// Chặn deploy nếu bản build có thứ trông giống secret (key Supabase, JWT, token…).
// Chạy sau `astro build`; thoát mã 1 nếu phát hiện.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = resolve(dirname(fileURLToPath(import.meta.url)), '../dist');
const TEXT_EXT = new Set([
  '.html',
  '.js',
  '.mjs',
  '.css',
  '.json',
  '.xml',
  '.txt',
  '.md',
  '.svg',
  '.map',
]);

const PATTERNS = [
  [
    'JWT (vd. Supabase anon/service_role key)',
    /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
  ],
  ['Supabase secret key', /sb_secret_[A-Za-z0-9_-]{10,}/],
  ['Private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['GitHub token', /\bgh[pousr]_[A-Za-z0-9]{30,}/],
  ['Anthropic/OpenAI key', /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{32,}/],
  ['AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
  ['Postgres URL có mật khẩu', /postgres(?:ql)?:\/\/[^:\s/]+:[^@\s]{6,}@/],
  [
    'Biến môi trường chứa secret',
    /\b[A-Z0-9_]*(?:SECRET|SERVICE_ROLE|PASSWORD|PRIVATE_KEY|API_KEY|ACCESS_TOKEN)[A-Z0-9_]*\s*=\s*['"]?([^\s'"<]{8,})/,
  ],
];
// Giá trị mẫu trong tài liệu không tính: SUPABASE_SERVICE_ROLE_KEY=your-key, sb_secret_…,
// postgresql://postgres.{project-ref}:{db-password}@…, và mật khẩu mặc định `postgres` của
// Supabase chạy trên máy (postgresql://postgres:postgres@127.0.0.1).
const PLACEHOLDER =
  /your|example|changeme|placeholder|xxx|\.\.\.|…|<|\{|\*\*\*|:\/\/postgres:postgres@/i;

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const findings = [];
for (const file of walk(DIST).filter((f) => TEXT_EXT.has(extname(f)))) {
  const text = readFileSync(file, 'utf8');
  for (const [label, re] of PATTERNS) {
    const g = new RegExp(re.source, 'g');
    for (const m of text.matchAll(g)) {
      const value = m[1] ?? m[0];
      if (PLACEHOLDER.test(value)) continue;
      findings.push(`${relative(DIST, file)}: ${label}: ${m[0].slice(0, 12)}…`);
    }
  }
}

if (findings.length) {
  console.error(
    `check-secrets: phát hiện ${findings.length} chuỗi giống secret trong dist/:\n- ${findings.join('\n- ')}`,
  );
  process.exit(1);
}
console.log('check-secrets: không phát hiện secret trong dist/');
