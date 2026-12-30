// Đồng bộ tài liệu Markdown của repo vào content collection của Starlight.
//
// Nguồn sự thật vẫn là `docs/` và `DESIGN.md` ở gốc repo; script này chỉ chép
// sang `src/content/docs/` (đã gitignore), thêm frontmatter và sửa link.
// Chỉ các file trong danh sách ROUTES / thư mục DOC_DIRS được đọc, nên file
// .env hay mã nguồn không bao giờ lọt vào site.
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, posix, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE, REPO_URL } from '../site.config.mjs';

const APP_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO_ROOT = resolve(APP_ROOT, '../..');
const OUT_DIR = join(APP_ROOT, 'src/content/docs');
const KEEP = new Set(['index.mdx']); // trang viết tay trong apps/docs

// File lẻ: nguồn → đích (đường dẫn tính từ gốc repo / OUT_DIR).
const ROUTES = [
  { src: 'README.md', dest: 'getting-started.md', title: 'Bắt đầu', order: 0 },
  {
    src: 'docs/onboarding.md',
    dest: 'process/onboarding.md',
    title: 'Thành viên mới',
    order: 0,
  },
  {
    src: 'DESIGN.md',
    dest: 'design/foundations.md',
    title: 'Design foundations (DESIGN.md)',
    order: 0,
  },
  {
    src: 'docs/git-workflow.md',
    dest: 'process/git-workflow.md',
    title: 'Git workflow',
    order: 1,
  },
  {
    src: 'docs/agents.md',
    dest: 'process/agents.md',
    title: 'Cấu hình agent AI',
    order: 1,
  },
  {
    src: 'docs/github-setup.md',
    dest: 'process/github-setup.md',
    title: 'Cấu hình GitHub',
    order: 2,
  },
  {
    src: 'docs/bug-workflow.md',
    dest: 'process/bug-workflow.md',
    title: 'Quy trình xử lý lỗi',
    order: 3,
  },
  {
    src: 'docs/docker.md',
    dest: 'process/docker.md',
    title: 'Chạy bằng Docker',
    order: 4,
  },
  {
    src: 'docs/confluence.md',
    dest: 'process/confluence.md',
    title: 'Bản đọc trên Confluence',
    order: 5,
  },
  {
    src: 'docs/staging.md',
    dest: 'process/staging.md',
    title: 'Môi trường staging',
    order: 6,
  },
  {
    src: 'docs/production.md',
    dest: 'process/production.md',
    title: 'Môi trường production',
    order: 7,
  },
  // Hướng dẫn từng ứng dụng trong monorepo.
  {
    src: 'apps/api/README.md',
    dest: 'apps/api.md',
    title: 'Backend NestJS (apps/api)',
    order: 1,
  },
  {
    src: 'apps/admin/README.md',
    dest: 'apps/admin.md',
    title: 'Trang quản trị (apps/admin)',
    order: 2,
  },
  {
    src: 'docs/mobile.md',
    dest: 'mobile/index.md',
    title: 'App giảng viên',
    order: 0,
  },
];

// Thư mục con của docs/ được chép nguyên cấu trúc. README.md → trang index của mục.
const DOC_DIRS = [
  'brd',
  'srs',
  'features',
  'architecture',
  'patterns',
  'backend',
  'adr',
  'plan',
  'research',
  'design',
  'testing',
  'operations',
];

// Ghi đè tiêu đề/thứ tự cho file không có H1 phù hợp.
const OVERRIDES = {
  // Mục System Design: quy ước REST và dữ liệu lên đầu.
  'docs/backend/rest-api.md': { order: 1 },
  'docs/backend/databases.md': { order: 2 },
  'docs/backend/supabase.md': { order: 3 },
  'docs/backend/question-types.md': { order: 4 },
  // Mục Giao diện: tài liệu đang dùng lên trước, tài liệu cũ xuống cuối.
  'docs/design/README.md': { order: 1 },
  'docs/design/components.md': { order: 3 },
  'docs/design/06-ai-screen-guide.md': { order: 4 },
  'docs/design/nhat-ky-quyet-dinh.md': { order: 5 },
  'docs/design/02-mvp-design-restructure.md': {
    title: 'Kế hoạch tái cấu trúc design cho MVP (lưu trữ)',
    order: 10,
  },
  'docs/design/05-claude-design-v2.md': {
    title: 'Bản dựng Design v2 trên canvas (lưu trữ)',
    order: 11,
  },
  'docs/design/07-design-v2-review.md': {
    title: 'Review và chốt Design v2 (lưu trữ)',
    order: 12,
  },
  // Hướng dẫn dùng app giảng viên nằm ở mục Mobile thay vì Vận hành.
  'docs/operations/huong-dan-app-giang-vien.md': {
    dest: 'mobile/huong-dan-app-giang-vien.md',
    order: 1,
  },
  'docs/brd/IAP_BRD_MVP_v1.0.md': {
    title: 'BRD v1.0 (hiện hành)',
    order: 1,
  },
  'docs/brd/IAP_BRD_MVP_v0.9.md': { title: 'BRD v0.9 (lưu trữ)', order: 2 },
  'docs/brd/IAP_BRD_MVP_v0.8.md': { title: 'BRD v0.8 (lưu trữ)', order: 3 },
  'docs/brd/IAP_BRD_MVP_v0.7.md': { title: 'BRD MVP v0.7 (lưu trữ)', order: 4 },
  'docs/brd/IAP_BRD_MVP_v0.6.md': { title: 'BRD MVP v0.6 (lưu trữ)', order: 5 },
  'docs/brd/IAP_BRD_MVP_v0.5.md': { title: 'BRD MVP v0.5 (lưu trữ)', order: 6 },
  'docs/brd/IAP_BRD_MVP_v0.4.md': { title: 'BRD MVP v0.4 (lưu trữ)', order: 7 },
  'docs/brd/IAP_BRD_MVP_v0.3.md': { title: 'BRD MVP v0.3 (lưu trữ)', order: 8 },
};

const toPosix = (p) => p.split('\\').join('/');
const slugify = (name) =>
  name
    .replace(/\.mdx?$/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

// 1. Lập bảng nguồn → đích.
const entries = [];
for (const r of ROUTES) {
  if (existsSync(join(REPO_ROOT, r.src))) entries.push({ ...r });
}
for (const dir of DOC_DIRS) {
  const abs = join(REPO_ROOT, 'docs', dir);
  if (!existsSync(abs)) continue;
  for (const file of walk(abs).filter((f) => /\.mdx?$/i.test(f))) {
    const src = toPosix(relative(REPO_ROOT, file));
    const rel = toPosix(relative(abs, file));
    const parts = rel.split('/');
    const base = parts.pop();
    const destName = /^readme\.md$/i.test(base)
      ? 'index.md'
      : `${slugify(base)}.md`;
    entries.push({
      src,
      dest: [dir, ...parts.map(slugify), destName].join('/'),
      ...OVERRIDES[src],
    });
  }
}

const urlFor = (dest) => {
  const slug = dest.replace(/(^|\/)index\.md$/, '').replace(/\.md$/, '');
  return `${BASE}/${slug ? `${slug}/` : ''}`;
};
const routeMap = new Map(entries.map((e) => [e.src, urlFor(e.dest)]));

// 2. Biến đổi nội dung.
const cleanHeading = (text) =>
  text
    .replace(/\*\*|__|`/g, '')
    .replace(/(^|\s)[*_](\S)/g, '$1$2')
    .replace(/(\S)[*_](\s|$)/g, '$1$2')
    .replace(/\s+/g, ' ')
    .trim();

function transform(markdown, entry) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  let inFence = false;
  const isFence = (l) => /^\s*(```|~~~)/.test(l);
  const headingIdx = [];
  lines.forEach((l, i) => {
    if (isFence(l)) inFence = !inFence;
    else if (!inFence && /^#{1,6}\s/.test(l)) headingIdx.push(i);
  });
  const h1 = headingIdx.filter((i) => /^#\s/.test(lines[i]));

  let title = entry.title;
  if (h1.length === 1) {
    // Một H1: dùng làm tiêu đề trang, bỏ khỏi thân bài (Starlight tự hiển thị).
    title ??= cleanHeading(lines[h1[0]].replace(/^#\s+/, ''));
    lines[h1[0]] = null;
  } else if (h1.length > 1) {
    // Nhiều H1 (tài liệu chuyển từ Word như BRD): hạ mọi heading một cấp.
    for (const i of headingIdx)
      if (!/^######\s/.test(lines[i])) lines[i] = `#${lines[i]}`;
  }
  for (const i of headingIdx) {
    if (lines[i] === null) continue;
    const [, hashes, text] = lines[i].match(/^(#+)\s+(.*)$/);
    lines[i] = `${hashes} ${cleanHeading(text)}`;
  }

  // Bỏ mục lục tĩnh có số trang (Starlight đã có mục lục bên phải).
  const tocStart = lines.findIndex(
    (l) => l !== null && /^#{1,3} Mục lục\s*$/.test(l),
  );
  if (tocStart !== -1) {
    const level = lines[tocStart].match(/^#+/)[0].length;
    let end = lines.findIndex(
      (l, i) =>
        i > tocStart && l !== null && new RegExp(`^#{1,${level}}\\s`).test(l),
    );
    if (end === -1) end = lines.length;
    for (let i = tocStart; i < end; i++) lines[i] = null;
  }

  let body = lines
    .filter((l) => l !== null)
    .join('\n')
    .trim();

  // Sửa link tương đối: tới trang khác trên site, hoặc tới file trên GitHub.
  const srcDir = posix.dirname(entry.src);
  body = body.replace(
    /\]\((?!https?:|mailto:|#)([^)\s]+?)(#[^)\s]*)?\)/g,
    (match, target, hash = '') => {
      const repoPath = posix.normalize(posix.join(srcDir, decodeURI(target)));
      if (routeMap.has(repoPath)) return `](${routeMap.get(repoPath)}${hash})`;
      if (existsSync(join(REPO_ROOT, repoPath)))
        return `](${REPO_URL}/blob/main/${repoPath}${hash})`;
      return match;
    },
  );

  title ??= posix.basename(entry.src).replace(/\.mdx?$/i, '');
  const fm = [
    `title: ${JSON.stringify(title)}`,
    `editUrl: ${JSON.stringify(`${REPO_URL}/edit/main/${entry.src}`)}`,
  ];
  if (entry.order !== undefined) fm.push('sidebar:', `  order: ${entry.order}`);
  return `---\n${fm.join('\n')}\n---\n\n${body}\n`;
}

// 3. Ghi ra OUT_DIR (xoá bản sinh cũ, giữ trang viết tay).
mkdirSync(OUT_DIR, { recursive: true });
for (const name of readdirSync(OUT_DIR)) {
  if (!KEEP.has(name))
    rmSync(join(OUT_DIR, name), { recursive: true, force: true });
}
for (const entry of entries) {
  const out = join(OUT_DIR, entry.dest);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(
    out,
    transform(readFileSync(join(REPO_ROOT, entry.src), 'utf8'), entry),
  );
}
console.log(
  `sync-docs: ${entries.length} trang → ${toPosix(relative(REPO_ROOT, OUT_DIR))}`,
);
