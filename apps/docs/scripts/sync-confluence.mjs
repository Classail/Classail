// Đồng bộ một chiều tài liệu trong repo lên Confluence để đọc cho dễ (docs/confluence.md).
//
// Repo vẫn là nguồn sự thật. Script chỉ đọc các file khai báo trong TREE, chuyển Markdown sang
// storage format của Confluence rồi tạo hoặc cập nhật trang dưới trang gốc ROOT_PAGE_ID. Trang
// nào nội dung không đổi thì bỏ qua (so mã băm ghi trong version message).
//
// Dùng:
//   node scripts/sync-confluence.mjs --dry-run   chỉ sinh HTML vào dist/confluence, không gọi mạng
//   node scripts/sync-confluence.mjs             đồng bộ thật, cần CONFLUENCE_EMAIL, CONFLUENCE_API_TOKEN
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Marked } from 'marked';
import { REPO_URL } from '../site.config.mjs';

const APP_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO_ROOT = resolve(APP_ROOT, '../..');
const OUT_DIR = join(APP_ROOT, 'dist/confluence');

// Không phải secret: địa chỉ site và mã trang công khai với mọi thành viên của site.
const BASE_URL =
  process.env.CONFLUENCE_BASE_URL ?? 'https://project-datn.atlassian.net';
const SPACE_ID = process.env.CONFLUENCE_SPACE_ID ?? '66046';
const ROOT_PAGE_ID = process.env.CONFLUENCE_ROOT_PAGE_ID ?? '9338885';
const WHITEBOARD_URL = `${BASE_URL}/wiki/spaces/MO/whiteboard/9371678`;

// Cây trang dưới trang gốc. `src` là file trong repo; thiếu `title` thì lấy dòng `# ` đầu tiên.
// Trang không có `src` là trang nhóm, chỉ liệt kê trang con. Đổi `title` sẽ tạo trang mới (trang
// cũ giữ nguyên, xoá tay trên Confluence).
const TREE = [
  { title: 'Thành viên mới (onboarding)', src: 'docs/onboarding.md' },
  {
    title: 'Quy trình làm việc',
    children: [
      { title: 'Git workflow', src: 'docs/git-workflow.md' },
      { title: 'Quy trình xử lý lỗi', src: 'docs/bug-workflow.md' },
      { title: 'Cấu hình GitHub', src: 'docs/github-setup.md' },
      { title: 'Chạy bằng Docker', src: 'docs/docker.md' },
      { title: 'Bản đọc trên Confluence', src: 'docs/confluence.md' },
    ],
  },
  { title: 'BRD v1.0 (hiện hành)', src: 'docs/brd/IAP_BRD_MVP_v1.0.md' },
  {
    title: 'Kế hoạch Sprint 3 và 4',
    src: 'docs/plan/README.md',
    children: [
      { src: 'docs/plan/sprint-3.md' },
      { src: 'docs/plan/sprint-4.md' },
      { src: 'docs/research/tinh-nang-sprint-3-4.md' },
    ],
  },
  {
    title: 'Kiến trúc',
    src: 'docs/architecture/README.md',
    children: [
      { src: 'docs/architecture/ban-do-mo-dun.md' },
      { title: 'Các quyết định kiến trúc', src: 'docs/adr/README.md' },
      { src: 'docs/adr/0001-stack-do-an.md' },
      { src: 'docs/adr/0002-kien-truc-backend.md' },
      { src: 'docs/adr/0003-realtime-live.md' },
      { src: 'docs/adr/0004-docs-site-github-pages.md' },
      { src: 'docs/adr/0005-nhan-dang-phieu-o-api.md' },
    ],
  },
  {
    title: 'Backend',
    children: [
      { title: 'REST API', src: 'docs/backend/rest-api.md' },
      { title: 'Dạng câu hỏi', src: 'docs/backend/question-types.md' },
      { title: 'Kiểm tra giấy', src: 'docs/backend/paper-exams.md' },
      { title: 'Kết nối Supabase', src: 'docs/backend/supabase.md' },
      {
        title: 'Ba database: dev, staging, production',
        src: 'docs/backend/databases.md',
      },
      {
        title: 'Mô hình dữ liệu (schema.prisma)',
        schema: 'apps/api/prisma/schema.prisma',
      },
    ],
  },
  {
    title: 'Kiểm thử',
    src: 'docs/testing/README.md',
    children: [
      { src: 'docs/testing/e2e.md' },
      { src: 'docs/testing/network-and-clock.md' },
      { src: 'docs/testing/load-test.md' },
      { src: 'docs/testing/user-trial.md' },
    ],
  },
  {
    title: 'Vận hành',
    src: 'docs/operations/README.md',
    children: [
      { src: 'docs/operations/runbook.md' },
      { src: 'docs/operations/data-policy.md' },
      { src: 'docs/operations/email.md' },
      { src: 'docs/operations/cloudflare.md' },
    ],
  },
];

const esc = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
const cdata = (s) =>
  `<![CDATA[${String(s).replace(/]]>/g, ']]]]><![CDATA[>')}]]>`;
const macro = (name, params = {}, body = '') =>
  `<ac:structured-macro ac:name="${name}">` +
  Object.entries(params)
    .map(([k, v]) => `<ac:parameter ac:name="${k}">${esc(v)}</ac:parameter>`)
    .join('') +
  body +
  `</ac:structured-macro>`;
const infoPanel = (html) =>
  macro('info', {}, `<ac:rich-text-body>${html}</ac:rich-text-body>`);

function lastCommit(path) {
  try {
    const out = execFileSync(
      'git',
      ['-C', REPO_ROOT, 'log', '-1', '--format=%h %cs', '--', path],
      {
        encoding: 'utf8',
      },
    ).trim();
    if (out) return out.split(' ');
  } catch {
    // không có git: bỏ mã commit
  }
  return null;
}

function banner(path) {
  const c = lastCommit(path);
  const when = c ? ` (sửa lần cuối ở commit ${c[0]}, ${c[1]})` : '';
  return infoPanel(
    `<p><strong>Bản để đọc, sửa ở repo.</strong> Nguồn: <a href="${esc(`${REPO_URL}/blob/main/${path}`)}">${esc(path)}</a>${when}. ` +
      `Trang này được workflow Confluence ghi đè sau mỗi lần merge vào main: sửa trực tiếp ở đây sẽ mất.</p>`,
  );
}

// ---------- Markdown → storage format ----------

const CODE_LANG = {
  bash: 'bash',
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  console: 'bash',
  ts: 'typescript',
  typescript: 'typescript',
  tsx: 'typescript',
  js: 'javascript',
  javascript: 'javascript',
  mjs: 'javascript',
  json: 'json',
  yaml: 'yaml',
  yml: 'yaml',
  sql: 'sql',
  diff: 'diff',
  html: 'html',
  xml: 'xml',
  css: 'css',
  dockerfile: 'text',
};

const titleOfSrc = new Map();

function prepareMarkdown(markdown) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  let inFence = false;
  const headings = [];
  lines.forEach((l, i) => {
    if (/^\s*(```|~~~)/.test(l)) inFence = !inFence;
    else if (!inFence && /^#{1,6}\s/.test(l)) headings.push(i);
  });
  const h1 = headings.filter((i) => /^#\s/.test(lines[i]));
  let firstH1 = null;
  if (h1.length === 1) {
    // Một H1: là tên trang, bỏ khỏi thân bài.
    firstH1 = lines[h1[0]]
      .replace(/^#\s+/, '')
      .replace(/\*\*|__|`/g, '')
      .trim();
    lines[h1[0]] = null;
  } else if (h1.length > 1) {
    // Nhiều H1 (BRD chuyển từ Word): hạ mọi heading một cấp.
    for (const i of headings)
      if (!/^######\s/.test(lines[i])) lines[i] = `#${lines[i]}`;
  }
  // Bỏ mục lục tĩnh có số trang; Confluence dùng macro mục lục.
  const toc = lines.findIndex(
    (l) => l !== null && /^#{1,3}\s+(\*\*)?Mục lục(\*\*)?\s*$/.test(l),
  );
  if (toc !== -1) {
    const level = lines[toc].match(/^#+/)[0].length;
    let end = lines.findIndex(
      (l, i) =>
        i > toc && l !== null && new RegExp(`^#{1,${level}}\\s`).test(l),
    );
    if (end === -1) end = lines.length;
    for (let i = toc; i < end; i++) lines[i] = null;
  }
  return { body: lines.filter((l) => l !== null).join('\n'), firstH1 };
}

function renderMarkdown(src) {
  const { body } = prepareMarkdown(readFileSync(join(REPO_ROOT, src), 'utf8'));
  const dir = posix.dirname(src);
  const blocks = [];
  const marked = new Marked({ gfm: true });
  marked.use({
    renderer: {
      code({ text, lang }) {
        const l = (lang || '').split(/\s/)[0].toLowerCase();
        let html = '';
        if (l === 'mermaid')
          html += `<p><em>Sơ đồ Mermaid: xem bản vẽ trên site tài liệu, dưới đây là mã nguồn.</em></p>`;
        html += macro(
          'code',
          { language: CODE_LANG[l] ?? 'text' },
          `<ac:plain-text-body>${cdata(text)}</ac:plain-text-body>`,
        );
        blocks.push(html);
        return `\uE000${blocks.length - 1}\uE000`;
      },
      link({ href, tokens }) {
        const inner = this.parser.parseInline(tokens);
        if (/^(https?:|mailto:)/i.test(href))
          return `<a href="${esc(href)}">${inner}</a>`;
        if (href.startsWith('#')) return inner;
        const [path] = href.split('#');
        const repoPath = posix.normalize(posix.join(dir, decodeURI(path)));
        if (titleOfSrc.has(repoPath))
          return `<ac:link><ri:page ri:content-title="${esc(titleOfSrc.get(repoPath))}" /><ac:link-body>${inner}</ac:link-body></ac:link>`;
        if (existsSync(join(REPO_ROOT, repoPath)))
          return `<a href="${esc(`${REPO_URL}/blob/main/${repoPath}`)}">${inner}</a>`;
        return inner;
      },
      // Chỉ giữ thẻ HTML quen thuộc; chữ dạng `<sha>`, `<môi trường>` trong văn bản là chữ thường.
      html({ text }) {
        return /^\s*(<!--|<\/?(br|hr|sup|sub|kbd|details|summary|div|span|p|b|i|em|strong|code|ul|ol|li|a)\b)/i.test(
          text,
        )
          ? text
          : esc(text);
      },
      image({ href, text }) {
        return `<a href="${esc(href)}">${esc(text || href)}</a>`;
      },
    },
  });
  let html = marked.parse(body);
  // Storage format là XHTML: thẻ rỗng phải tự đóng, &nbsp; không phải thực thể XML.
  html = html
    .replace(/<(br|hr|img|input|col|wbr)\b([^>]*?)\s*\/?>/gi, '<$1$2 />')
    .replace(/&nbsp;/g, '&#160;')
    .replace(/<!--[\s\S]*?-->/g, '');
  html = html.replace(/\uE000(\d+)\uE000/g, (_, i) => blocks[Number(i)]);
  return banner(src) + html;
}

// ---------- schema.prisma → trang mô hình dữ liệu ----------

function parseSchema(text) {
  const models = [];
  const enums = [];
  let doc = [];
  let cur = null;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('///')) {
      doc.push(line.slice(3).trim());
      continue;
    }
    const block = line.match(/^(model|enum)\s+(\w+)\s*\{/);
    if (block) {
      cur = {
        kind: block[1],
        name: block[2],
        doc: doc.join(' '),
        fields: [],
        attrs: [],
        values: [],
      };
      (block[1] === 'model' ? models : enums).push(cur);
      doc = [];
      continue;
    }
    if (line === '}') {
      cur = null;
      doc = [];
      continue;
    }
    if (!cur) {
      if (!line.startsWith('//')) doc = [];
      continue;
    }
    if (!line || line.startsWith('//')) continue;
    const blockDoc = line.match(/^\/\*\*(.*)\*\/$/);
    if (blockDoc) {
      doc.push(blockDoc[1].trim());
      continue;
    }
    if (cur.kind === 'enum') {
      cur.values.push(line.split(/\s/)[0]);
      doc = [];
      continue;
    }
    if (line.startsWith('@@')) {
      cur.attrs.push(line);
      continue;
    }
    const f = line.match(/^(\w+)\s+(\w+)(\[\])?(\?)?\s*(.*)$/);
    if (f)
      cur.fields.push({
        name: f[1],
        type: f[2],
        list: !!f[3],
        optional: !!f[4],
        rest: f[5],
        doc: doc.join(' '),
      });
    doc = [];
  }
  return { models, enums };
}

function renderSchema(path) {
  const { models, enums } = parseSchema(
    readFileSync(join(REPO_ROOT, path), 'utf8'),
  );
  const modelNames = new Set(models.map((m) => m.name));
  const enumNames = new Set(enums.map((e) => e.name));
  const tableOf = Object.fromEntries(
    models.map((m) => [
      m.name,
      (m.attrs.find((a) => a.startsWith('@@map'))?.match(/"(.+)"/) ?? [])[1] ??
        m.name,
    ]),
  );
  const colOf = (m, name) =>
    (m.fields.find((x) => x.name === name)?.rest.match(/@map\("([^"]+)"\)/) ??
      [])[1] ?? name;
  const relations = [];
  for (const m of models)
    for (const f of m.fields) {
      const rel = f.rest.match(/@relation\(([^)]*)\)/);
      if (!modelNames.has(f.type) || !rel || !/fields:/.test(rel[1])) continue;
      const cols = rel[1]
        .match(/fields:\s*\[([^\]]+)\]/)[1]
        .split(',')
        .map((s) => s.trim());
      relations.push({
        model: m,
        field: f,
        cols,
        onDelete: (rel[1].match(/onDelete:\s*(\w+)/) ?? [])[1] ?? '(mặc định)',
      });
    }

  const row = (cells, tag = 'td') =>
    `<tr>${cells.map((c) => `<${tag}>${c}</${tag}>`).join('')}</tr>`;
  const table = (head, rows) =>
    `<table><thead>${row(head, 'th')}</thead><tbody>${rows.map((r) => row(r)).join('')}</tbody></table>`;
  const code = (s) => `<code>${esc(s)}</code>`;

  let html = banner(path);
  html +=
    `<p>Trang sinh tự động từ <code>schema.prisma</code>. Mỗi bảng liệt kê các cột thật trong Postgres; ` +
    `quan hệ ngược (danh sách con) không phải cột nên ghi ở dòng "Được tham chiếu bởi".</p>` +
    `<p>Sơ đồ quan hệ: <a href="${esc(WHITEBOARD_URL)}">whiteboard Sơ đồ quan hệ dữ liệu</a> (vẽ tay, ghi commit schema đã dùng ở tiêu đề phụ).</p>` +
    macro('toc', { maxLevel: '2' });
  html +=
    `<h2>Tổng quan quan hệ</h2>` +
    table(
      ['Bảng', 'Cột khoá ngoại', 'Trỏ tới', 'Khi bản ghi cha bị xoá'],
      relations.map((r) => [
        code(tableOf[r.model.name]),
        code(r.cols.map((c) => colOf(r.model, c)).join(', ')),
        code(tableOf[r.field.type]),
        esc(r.onDelete),
      ]),
    );
  for (const m of models) {
    html += `<h2>${esc(tableOf[m.name])} (${esc(m.name)})</h2>`;
    if (m.doc) html += `<p>${esc(m.doc)}</p>`;
    const rows = [];
    const referencedBy = new Set();
    for (const f of m.fields) {
      if (modelNames.has(f.type)) {
        if (f.list || !/fields:/.test(f.rest))
          referencedBy.add(tableOf[f.type]);
        continue;
      }
      const dbType = (f.rest.match(/@db\.(\w+(\([^)]*\))?)/) ?? [])[1];
      let type = enumNames.has(f.type)
        ? `enum ${f.type}`
        : f.type + (f.list ? '[]' : '');
      if (dbType) type += ` (${dbType})`;
      const cons = [];
      if (/@id\b/.test(f.rest)) cons.push('khoá chính');
      if (/@unique\b/.test(f.rest)) cons.push('duy nhất');
      const def = f.rest.match(/@default\(((?:[^()]|\([^)]*\))*)\)/);
      if (def) cons.push(`mặc định ${def[1]}`);
      if (/@updatedAt/.test(f.rest)) cons.push('tự cập nhật khi sửa');
      const fk = relations.find(
        (r) => r.model === m && r.cols.includes(f.name),
      );
      if (fk) cons.push(`khoá ngoại → ${tableOf[fk.field.type]}`);
      rows.push([
        code(colOf(m, f.name)),
        esc(type),
        f.optional ? 'không' : 'có',
        esc(cons.join('; ')),
        esc(f.doc),
      ]);
    }
    html += table(['Cột', 'Kiểu', 'Bắt buộc', 'Ràng buộc', 'Ghi chú'], rows);
    const extra = m.attrs.filter((a) => !a.startsWith('@@map'));
    if (extra.length)
      html += `<p><strong>Khoá và chỉ mục</strong></p><ul>${extra.map((a) => `<li>${code(a)}</li>`).join('')}</ul>`;
    if (referencedBy.size)
      html += `<p><strong>Được tham chiếu bởi:</strong> ${[...referencedBy].map(code).join(', ')}</p>`;
  }
  html +=
    `<h2>Enum</h2>` +
    table(
      ['Enum', 'Giá trị', 'Ý nghĩa'],
      enums.map((e) => [
        code(e.name),
        e.values.map(code).join(', '),
        esc(e.doc),
      ]),
    );
  return html;
}

function renderGroup() {
  return (
    infoPanel(
      `<p>Trang nhóm do workflow Confluence tạo từ repo. Nội dung nằm ở các trang con.</p>`,
    ) + macro('children', { all: 'true' })
  );
}

// ---------- Lập danh sách trang ----------

function flatten(nodes, parent = null, out = []) {
  for (const node of nodes) {
    for (const file of [node.src, node.schema].filter(Boolean))
      if (!existsSync(join(REPO_ROOT, file)))
        throw new Error(`Không thấy ${file}`);
    let title = node.title;
    if (!title && node.src)
      title = prepareMarkdown(
        readFileSync(join(REPO_ROOT, node.src), 'utf8'),
      ).firstH1;
    if (!title)
      throw new Error(`Thiếu tiêu đề cho ${node.src ?? 'trang nhóm'}`);
    const page = { ...node, title, parent };
    if (node.src) titleOfSrc.set(node.src, title);
    out.push(page);
    if (node.children) flatten(node.children, page, out);
  }
  return out;
}

const pages = flatten(TREE);
const dupes = pages
  .map((p) => p.title)
  .filter((t, i, all) => all.indexOf(t) !== i);
if (dupes.length) throw new Error(`Trùng tiêu đề: ${dupes.join(', ')}`);

rmSync(OUT_DIR, { recursive: true, force: true });
mkdirSync(OUT_DIR, { recursive: true });
for (const [i, p] of pages.entries()) {
  p.body = p.schema
    ? renderSchema(p.schema)
    : p.src
      ? renderMarkdown(p.src)
      : renderGroup();
  p.hash = createHash('sha256')
    .update(`${p.title}\n${p.body}`)
    .digest('hex')
    .slice(0, 16);
  writeFileSync(join(OUT_DIR, `${String(i).padStart(2, '0')}.html`), p.body);
}
writeFileSync(
  join(OUT_DIR, 'pages.json'),
  JSON.stringify(
    pages.map((p, i) => ({
      file: `${String(i).padStart(2, '0')}.html`,
      title: p.title,
      parent: p.parent?.title ?? null,
      src: p.src ?? p.schema ?? null,
      hash: p.hash,
    })),
    null,
    2,
  ),
);
console.log(
  `sync-confluence: sinh ${pages.length} trang vào apps/docs/dist/confluence`,
);

if (process.argv.includes('--dry-run')) process.exit(0);

// ---------- Gọi Confluence REST API v2 ----------

const { CONFLUENCE_EMAIL, CONFLUENCE_API_TOKEN } = process.env;
if (!CONFLUENCE_EMAIL || !CONFLUENCE_API_TOKEN) {
  console.error(
    'Thiếu CONFLUENCE_EMAIL hoặc CONFLUENCE_API_TOKEN (docs/confluence.md mục 3).',
  );
  process.exit(1);
}
const AUTH = `Basic ${Buffer.from(`${CONFLUENCE_EMAIL}:${CONFLUENCE_API_TOKEN}`).toString('base64')}`;

async function api(method, path, body) {
  const res = await fetch(`${BASE_URL}/wiki/api/v2${path}`, {
    method,
    headers: {
      Authorization: AUTH,
      Accept: 'application/json',
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
  });
  if (!res.ok)
    throw new Error(
      `${method} ${path}: HTTP ${res.status} ${(await res.text()).slice(0, 500)}`,
    );
  return res.status === 204 ? null : res.json();
}

async function findPage(title) {
  const q = new URLSearchParams({
    'space-id': SPACE_ID,
    title,
    status: 'current',
    limit: '5',
  });
  const { results } = await api('GET', `/pages?${q}`);
  if (!results.length) return null;
  const page = await api('GET', `/pages/${results[0].id}`);
  // Chỉ đụng tới trang nằm trong cây đồng bộ, không ghi đè trang trùng tên của người khác.
  const { results: ancestors } = await api(
    'GET',
    `/pages/${page.id}/ancestors`,
  );
  if (!ancestors.some((a) => String(a.id) === ROOT_PAGE_ID))
    throw new Error(
      `Trang "${title}" (id ${page.id}) đã có nhưng nằm ngoài cây đồng bộ; đổi tiêu đề trong TREE.`,
    );
  return page;
}

const sha = (process.env.GITHUB_SHA ?? '').slice(0, 7) || 'local';
let created = 0;
let updated = 0;
let skipped = 0;
for (const p of pages) {
  const parentId = p.parent ? p.parent.id : ROOT_PAGE_ID;
  const message = `repo-sync ${p.hash} (${sha})`;
  const existing = await findPage(p.title);
  const storage = { representation: 'storage', value: p.body };
  if (!existing) {
    const res = await api('POST', '/pages', {
      spaceId: SPACE_ID,
      status: 'current',
      title: p.title,
      parentId,
      body: storage,
    });
    p.id = res.id;
    created++;
    console.log(`+ ${p.title}`);
    continue;
  }
  p.id = existing.id;
  if (
    existing.version?.message?.startsWith(`repo-sync ${p.hash}`) &&
    String(existing.parentId) === String(parentId)
  ) {
    skipped++;
    continue;
  }
  await api('PUT', `/pages/${existing.id}`, {
    id: existing.id,
    status: 'current',
    title: p.title,
    parentId,
    body: storage,
    version: { number: existing.version.number + 1, message },
  });
  updated++;
  console.log(`~ ${p.title}`);
}
console.log(
  `sync-confluence: tạo ${created}, cập nhật ${updated}, giữ nguyên ${skipped}`,
);
