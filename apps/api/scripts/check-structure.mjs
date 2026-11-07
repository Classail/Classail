#!/usr/bin/env node
// Khoá cấu trúc apps/api/src (ADR-0002 mục 5): so cây thư mục với apps/api/structure.json.
// Thêm hay xoá tệp mà không sửa structure.json thì lỗi (chạy trong CI).
//   pnpm nx run api:check-structure            kiểm tra
//   node apps/api/scripts/check-structure.mjs --update   ghi lại danh sách (chỉ chủ dự án, kèm PR được duyệt)
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const apiRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const srcRoot = join(apiRoot, 'src');
const lockFile = join(apiRoot, 'structure.json');
// Mã sinh tự động (Prisma Client) không nằm trong danh sách.
const IGNORED = ['generated'];

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    const rel = relative(srcRoot, full).split(sep).join('/');
    if (IGNORED.some((i) => rel === i || rel.startsWith(`${i}/`))) return [];
    if (name === '.DS_Store') return [];
    return statSync(full).isDirectory() ? walk(full) : [rel];
  });
}

const actual = walk(srcRoot).sort();

if (process.argv.includes('--update')) {
  const body = {
    $comment:
      'Danh sách tệp được phép trong apps/api/src (ADR-0002 mục 5). Chỉ chủ dự án sửa, qua PR được duyệt (CODEOWNERS).',
    files: actual,
  };
  writeFileSync(lockFile, `${JSON.stringify(body, null, 2)}\n`);
  console.log(`Đã ghi ${actual.length} tệp vào apps/api/structure.json`);
  process.exit(0);
}

const expected = JSON.parse(readFileSync(lockFile, 'utf8')).files;
const added = actual.filter((f) => !expected.includes(f));
const missing = expected.filter((f) => !actual.includes(f));

if (added.length || missing.length) {
  console.error('Cấu trúc apps/api/src khác với apps/api/structure.json.');
  if (added.length)
    console.error(
      `\nTệp mới không có trong danh sách:\n  + ${added.join('\n  + ')}`,
    );
  if (missing.length)
    console.error(
      `\nTệp trong danh sách bị xoá hoặc đổi tên:\n  - ${missing.join('\n  - ')}`,
    );
  console.error(
    '\nThành viên chỉ điền code vào tệp có sẵn. Cần thêm tệp thì hỏi chủ dự án để sửa structure.json (apps/api/README.md).',
  );
  process.exit(1);
}
console.log(
  `Cấu trúc apps/api/src khớp structure.json (${actual.length} tệp).`,
);
