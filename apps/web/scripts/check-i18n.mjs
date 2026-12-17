#!/usr/bin/env node
// Kiểm tra chữ cứng tiếng Việt trong code frontend (F54, RB-96): mọi chữ hiện cho người dùng phải nằm trong các tệp
// chữ (`lib/i18n/messages/*.ts` của web, `messages/*.ts` của admin, `i18n/messages/*.ts` của @classail/web-core) và lấy
// qua useT/tr. Script đọc AST (chuỗi, template, chữ trong JSX), bỏ qua chú thích, báo chuỗi có chữ cái riêng của
// tiếng Việt.
//
// Ngoại lệ có chủ đích (tên ngôn ngữ "Tiếng Việt", dữ liệu mẫu gửi lên máy chủ…): thêm chú thích
// `i18n-ignore` trên cùng dòng hoặc dòng ngay trên.
//
// Chạy: node apps/web/scripts/check-i18n.mjs [thư mục src…]   (mặc định apps/web/src; thêm --list để in từng chuỗi)
// Mỗi project frontend có target check-i18n gọi script này với thư mục src của mình (pnpm nx run-many -t check-i18n).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const repo = fileURLToPath(new URL('../../..', import.meta.url));
const listAll = process.argv.includes('--list');
const dirs = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const roots = (dirs.length ? dirs : ['apps/web/src']).map((d) =>
  resolve(repo, d),
);

/**
 * Thư mục, tệp không kiểm (tính từ thư mục src): chữ dịch, dữ liệu mẫu cũ của web (đặc tả sống, không hiện ở app
 * thật), trang lỗi gốc (thay cả layout nên không có i18n).
 */
const SKIP = [
  'lib/i18n/messages/',
  'i18n/messages/',
  'messages/',
  'i18n/errors.ts',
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
for (const src of roots)
  for (const file of walk(src)) {
    const rel = relative(src, file).split(sep).join('/');
    if (SKIP.some((s) => rel.startsWith(s) || rel === s)) continue;
    const shown = relative(repo, file).split(sep).join('/');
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
      perFile.push({ rel: shown, hits });
    }
  }

if (total === 0) {
  console.log(
    `Không còn chữ cứng tiếng Việt trong ${roots.map((r) => relative(repo, r)).join(', ')}.`,
  );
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
  `\n${total} chuỗi tiếng Việt viết cứng ở ${perFile.length} tệp. Đưa vào tệp chữ (messages) và dùng useT/tr, hoặc ghi i18n-ignore nếu cố ý.`,
);
process.exit(1);
