// Cho Claude Code dùng chung skill ở `.agents/skills/` (docs/agents.md).
//
// Codex, Cursor, Gemini CLI và Antigravity đọc thẳng `.agents/skills/`; Claude Code chỉ đọc
// `.claude/skills/`, nhưng chấp nhận mỗi thư mục skill ở đó là symlink tới chỗ khác. Script này
// tạo `.claude/skills/<tên>` trỏ về `.agents/skills/<tên>` (Windows dùng junction, không cần quyền
// admin) và gỡ các link cũ không còn nguồn. `.claude/skills/` đã gitignore: không viết skill ở đó.
//
// Chạy tự động sau `pnpm install` (postinstall) hoặc tay: `pnpm agents:link`.
// Không bao giờ làm hỏng lệnh install: lỗi chỉ in cảnh báo.
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readlinkSync,
  rmSync,
  symlinkSync,
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SOURCE = join(ROOT, '.agents/skills');
const TARGET = join(ROOT, '.claude/skills');

// Skill do `nx configure-ai-agents` sinh ra. Claude đã nhận các skill này qua plugin
// `nx@nx-claude-plugins` (`.claude/settings.json`), link thêm sẽ thành hai bản.
// Nx thêm skill mới không có tiền tố `nx-` thì bổ sung tên vào đây.
const FROM_NX_PLUGIN = new Set(['link-workspace-packages', 'monitor-ci']);
const isNxSkill = (name) => name.startsWith('nx-') || FROM_NX_PLUGIN.has(name);

function isLink(path) {
  try {
    return lstatSync(path).isSymbolicLink();
  } catch {
    return false;
  }
}

function main() {
  if (!existsSync(SOURCE)) return;
  const wanted = readdirSync(SOURCE, { withFileTypes: true })
    .filter(
      (d) => d.isDirectory() && existsSync(join(SOURCE, d.name, 'SKILL.md')),
    )
    .map((d) => d.name)
    .filter((name) => !isNxSkill(name));

  mkdirSync(TARGET, { recursive: true });
  const linked = [];
  const skipped = [];

  // Gỡ link cũ: nguồn đã xoá, đổi tên hoặc giờ là skill Nx. Thư mục thật thì giữ và cảnh báo.
  for (const name of readdirSync(TARGET)) {
    const path = join(TARGET, name);
    if (isLink(path)) {
      if (!wanted.includes(name)) rmSync(path, { force: true });
    } else if (wanted.includes(name)) {
      skipped.push(name);
    }
  }

  for (const name of wanted) {
    const path = join(TARGET, name);
    if (skipped.includes(name)) continue;
    const absolute = join(SOURCE, name);
    // Windows: junction cần đường dẫn tuyệt đối. macOS, Linux: link tương đối, đổi chỗ repo vẫn đúng.
    const target =
      process.platform === 'win32' ? absolute : relative(TARGET, absolute);
    if (isLink(path)) {
      if (
        readlinkSync(path) === target ||
        resolve(TARGET, readlinkSync(path)) === absolute
      )
        continue;
      rmSync(path, { force: true });
    }
    symlinkSync(
      target,
      path,
      process.platform === 'win32' ? 'junction' : 'dir',
    );
    linked.push(name);
  }

  if (linked.length)
    console.log(
      `agents:link: Claude Code dùng skill ${linked.join(', ')} từ .agents/skills`,
    );
  for (const name of skipped) {
    console.warn(
      `agents:link: .claude/skills/${name} là thư mục thật, không link. Chuyển nó sang .agents/skills/${name} rồi chạy lại pnpm agents:link.`,
    );
  }
}

try {
  main();
} catch (error) {
  console.warn(
    `agents:link: không tạo được link cho Claude Code (${error.message}). Xem docs/agents.md.`,
  );
}
