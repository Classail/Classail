#!/usr/bin/env node
// Kiểm tra chữ cứng tiếng Việt trong code web (F54, RB-96): mọi chữ hiện cho người dùng phải nằm ở
// apps/web/src/lib/i18n/messages/*.ts và lấy qua useT/tr. Script đọc AST (chuỗi, template, chữ trong JSX), bỏ
// qua chú thích, báo chuỗi có chữ cái riêng của tiếng Việt.
//
// Ngoại lệ có chủ đích (tên ngôn ngữ "Tiếng Việt", dữ liệu mẫu gửi lên máy chủ…): thêm chú thích
// `i18n-ignore` trên cùng dòng hoặc dòng ngay trên.
//
// Chạy: node apps/web/scripts/check-i18n.mjs   (thêm --list để in từng chuỗi)
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = fileURLToPath(new URL('..', import.meta.url));
const src = join(root, 'src');
const listAll = process.argv.includes('--list');

/** Thư mục, tệp không kiểm: chữ dịch, dữ liệu mẫu cũ của frontend (đặc tả sống, không hiện ở app thật). */
const SKIP = [
  'lib/i18n/messages/',
  'lib/i18n/errors.ts',
  'mock/',
  'app/global-error.tsx',
];

const VI =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (
      /\.(ts|tsx)$/.test(name) &&
      !name.endsWith('.d.ts') &&
      // Test không hiện cho người dùng; tên test viết tiếng Việt như bên api.
      !/\.test\.tsx?$/.test(name)
    )
      out.push(p);
  }
  return out;
}

function ignored(lines, line) {
  return (
    lines[line]?.includes('i18n-ignore') ||
    lines[line - 1]?.includes('i18n-ignore')
  );
}

let total = 0;
const perFile = [];
for (const file of walk(src)) {
  const rel = relative(src, file).split(sep).join('/');
  if (SKIP.some((s) => rel.startsWith(s) || rel === s)) continue;
  const text = readFileSync(file, 'utf8');
  if (!VI.test(text)) continue;
  const lines = text.split('\n');
  const sf = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const hits = [];
  const visit = (node) => {
    let value = null;
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    )
      value = node.text;
    else if (ts.isJsxText(node)) value = node.text.trim();
    if (value && VI.test(value)) {
      const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
      if (!ignored(lines, line)) hits.push({ line: line + 1, value });
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  if (hits.length) {
    total += hits.length;
    perFile.push({ rel, hits });
  }
}

if (total === 0) {
  console.log('Không còn chữ cứng tiếng Việt trong apps/web/src.');
  process.exit(0);
}
perFile.sort((a, b) => b.hits.length - a.hits.length);
for (const { rel, hits } of perFile) {
  console.log(`${hits.length.toString().padStart(4)}  ${rel}`);
  if (listAll)
    for (const h of hits)
      console.log(`        ${h.line}: ${h.value.slice(0, 100)}`);
}
console.error(
  `\n${total} chuỗi tiếng Việt viết cứng ở ${perFile.length} tệp. Đưa vào lib/i18n/messages và dùng useT/tr, hoặc ghi i18n-ignore nếu cố ý.`,
);
process.exit(1);
