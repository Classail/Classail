# Cấu hình agent AI

Repo dùng chung cho bốn công cụ: Claude Code, Codex, Cursor và Antigravity. Mọi thứ viết tay cho agent nằm ở **hai chỗ**:

- **Quy tắc:** `AGENTS.md` ở gốc repo.
- **Skill:** `.agents/skills/<tên>/SKILL.md`.

Các thư mục `.claude/`, `.codex/`, `.cursor/` chỉ còn phần riêng mà từng công cụ bắt buộc phải đọc ở chỗ của nó (cài đặt, MCP, lệnh do Nx sinh). Không viết quy tắc hay skill vào đó.

## 1. Mỗi công cụ đọc gì

| Công cụ     | Quy tắc                                         | Skill                                                 | Phần riêng                                                          |
| ----------- | ----------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------- |
| Claude Code | `.claude/CLAUDE.md`, tệp này import `AGENTS.md` | `.claude/skills/`: link tới `.agents/skills/` (mục 3) | `.claude/settings.json`: plugin Nx (skill và MCP của Nx), sandbox   |
| Codex       | `AGENTS.md`                                     | `.agents/skills/`                                     | `.codex/config.toml` (MCP Nx), `.codex/agents/`                     |
| Cursor      | `AGENTS.md`                                     | `.agents/skills/`                                     | `.cursor/agents/`, `.cursor/commands/`; MCP cấu hình trong ứng dụng |
| Antigravity | `AGENTS.md`                                     | `.agents/skills/`                                     | MCP cấu hình trong ứng dụng                                         |

`AGENTS.md` phải nằm ở gốc repo vì các công cụ chỉ tìm nó ở đó. `.claude/CLAUDE.md` chỉ có dòng `@../AGENTS.md` (đường dẫn tính từ thư mục của tệp), không thêm quy tắc. Claude Code đọc `CLAUDE.md` ở gốc repo hoặc trong `.claude/`; repo để trong `.claude/` cho gốc gọn.

Antigravity còn đọc `.agents/rules/` và bản cũ `.agent/` (không có "s"). Repo không dùng hai chỗ này: quy tắc chỉ viết ở `AGENTS.md`.

## 2. Muốn thêm gì thì sửa ở đâu

| Muốn                                   | Sửa ở                                                                                                                   |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Thêm hoặc đổi quy tắc cho mọi agent    | `AGENTS.md`                                                                                                             |
| Thêm skill cho mọi agent               | Tạo `.agents/skills/<tên>/SKILL.md`, rồi chạy `pnpm agents:link`                                                        |
| Sửa skill có sẵn                       | `.agents/skills/<tên>/`; Claude Code thấy ngay qua link                                                                 |
| Đổi skill, MCP hoặc lệnh của Nx        | Không sửa tay. Chạy `pnpm nx configure-ai-agents` (mục 4)                                                               |
| Thêm MCP cho cả nhóm                   | Mỗi công cụ một tệp: `.mcp.json` (Claude), `.codex/config.toml`; Cursor, Antigravity trong ứng dụng. Bàn với nhóm trước |
| MCP cá nhân (Jira, Supabase…)          | Cấu hình trên máy mình, không commit                                                                                    |
| Cài đặt riêng của mình cho Claude Code | `.claude/settings.local.json` (đã gitignore)                                                                            |

Skill tự viết của nhóm: `frontend-design` (thiết kế giao diện), `bug-report` (ghi Bug lên Jira theo `docs/bug-workflow.md`, cần MCP Atlassian cá nhân), `competitor-research` (thu thập góp ý người dùng từ app đối thủ lên trang Confluence để phiên điều phối tạo task; cần MCP Atlassian), `release` (soạn bản nháp GitHub Release gom mọi PR từ bản trước, theo `docs/production.md` mục 2; chủ dự án tự Publish và Approve).

Skill bên ngoài, chép nguyên văn (xem `NOTICE.md` trong thư mục skill): `impeccable` ([pbakaus/impeccable](https://github.com/pbakaus/impeccable), Apache-2.0) để soát và chỉnh giao diện (`critique`, `audit`, `polish`, `quieter`, `distill`…). Khi dùng:

- Không bật hook của skill (`impeccable hooks on`): hook chạy sau mỗi lần sửa tệp và ghi vào cấu hình của từng công cụ.
- Không để skill viết lại `DESIGN.md` hay tạo `PRODUCT.md` (lệnh `document`, `init`, hướng làm lại toàn bộ hình ảnh): đổi hướng hình ảnh vẫn đi canvas → `DESIGN.md` → code. Thư mục `.impeccable/` skill tạo ở gốc repo thì xem trước khi commit; tệp tạm đã gitignore.
- Lần đầu chạy, `scripts/impeccable` tải engine (đã ghim mã SHA-256) từ GitHub về `~/.impeccable`; không tải được thì skill tự đọc `DESIGN.md`.

Skill viết theo chuẩn Agent Skills: thư mục mang tên skill, trong có `SKILL.md` với frontmatter `name` và `description`. Viết bằng tiếng Việt như các tài liệu khác.

## 3. Claude Code dùng chung skill thế nào

Claude Code chưa đọc `.agents/skills/`, nhưng chấp nhận mỗi thư mục trong `.claude/skills/` là một symlink. Script [`.agents/scripts/link-claude-skills.mjs`](../.agents/scripts/link-claude-skills.mjs) tạo các link đó:

- Chạy tự động sau `pnpm install`. Chạy tay: `pnpm agents:link` (sau khi thêm, xoá hay đổi tên skill).
- Mỗi skill trong `.agents/skills/` có một link `.claude/skills/<tên>`. Link cũ không còn nguồn bị gỡ.
- macOS, Linux dùng symlink tương đối; Windows dùng junction, không cần quyền admin hay Developer Mode.
- Bỏ qua skill của Nx (`nx-*`, `link-workspace-packages`, `monitor-ci`): Claude đã nhận chúng qua plugin `nx@nx-claude-plugins`, link thêm sẽ thành hai bản.
- `.claude/skills/` đã gitignore. Gặp thư mục thật ở đó, script không đụng vào và in cảnh báo: chuyển nó sang `.agents/skills/` rồi chạy lại.

Mở Claude Code sau khi link (hoặc gõ `/skills`) để thấy skill mới.

## 4. Làm mới phần do Nx sinh

```bash
pnpm nx configure-ai-agents --agents codex cursor
```

Lệnh này cập nhật khối Nx trong `AGENTS.md` (giữa hai dòng `nx configuration`), skill Nx trong `.agents/skills/`, MCP và lệnh trong `.codex/`, `.cursor/`. Kiểm tra mà không sửa gì: thêm `--check`.

Không thêm `claude` vào lệnh: Claude Code đã nhận skill và MCP của Nx qua plugin `nx@nx-claude-plugins` trong `.claude/settings.json`, và Nx sẽ tạo lại `CLAUDE.md` ở gốc repo.

Sau khi chạy, xem `git status`: skill tự viết (ví dụ `frontend-design`) phải còn nguyên. Nx thêm skill mới không có tiền tố `nx-` thì bổ sung tên vào `FROM_NX_PLUGIN` trong script ở mục 3.
