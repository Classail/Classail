<!-- nx configuration start-->
<!-- Leave the start & end comments to automatically receive updates. -->

## General Guidelines for working with Nx

- For navigating/exploring the workspace, invoke the `nx-workspace` skill first - it has patterns for querying projects, targets, and dependencies
- When running tasks (for example build, lint, test, e2e, etc.), always prefer running the task through `nx` (i.e. `nx run`, `nx run-many`, `nx affected`) instead of using the underlying tooling directly
- Prefix nx commands with the workspace's package manager (e.g., `pnpm nx build`, `npm exec nx test`) - avoids using globally installed CLI
- You have access to the Nx MCP server and its tools, use them to help the user
- For Nx plugin best practices, check `node_modules/@nx/<plugin>/PLUGIN.md`. Not all plugins have this file - proceed without it if unavailable.
- NEVER guess CLI flags - always check nx_docs or `--help` first when unsure

## Scaffolding & Generators

- For scaffolding tasks (creating apps, libs, project structure, setup), ALWAYS invoke the `nx-generate` skill FIRST before exploring or calling MCP tools

## When to use nx_docs

- USE for: advanced config options, unfamiliar flags, migration guides, plugin configuration, edge cases
- DON'T USE for: basic generator syntax (`nx g @nx/react:app`), standard commands, things you already know
- The `nx-generate` skill handles generator discovery internally - don't call nx_docs just to look up generator syntax

<!-- nx configuration end-->

# Classail (IAP): quy tắc chung cho mọi agent

File này là nguồn quy tắc duy nhất cho Claude Code, Codex, Cursor và Antigravity. `.claude/CLAUDE.md` chỉ có dòng `@../AGENTS.md` để Claude Code import file này. Muốn đổi quy tắc thì sửa ở đây, không thêm quy tắc vào `.claude/CLAUDE.md` hay file riêng của từng công cụ. Các khối Nx (giữa hai dòng `nx configuration`) do `nx configure-ai-agents` cập nhật, không sửa tay.

## Đọc trước khi làm

- `docs/onboarding.md`: hiện trạng dự án (cái gì xong, cái gì còn TODO theo task Jira), cài đặt, quy trình làm một task, và bảng "cần gì thì đọc gì". Đọc tệp này khi bắt đầu phiên làm việc mới.
- Task backend: `apps/api/README.md` (mục "Làm một task" và "Quy tắc khi viết code"), JSDoc "Quy tắc" trong service, mục tương ứng ở `docs/backend/rest-api.md`.
- Hành vi mong đợi của một thao tác: JSDoc "Quy tắc" ở service và mục tương ứng ở `docs/backend/rest-api.md`. `apps/web/src/mock/store.ts` chỉ còn là bản đặc tả cũ, web không dùng dữ liệu mẫu nữa.

## Dự án

- Nền tảng quiz: quiz trực tiếp bằng PIN và bài tự làm theo lớp. Tên sản phẩm là **Classail** từ 16/12/2026 (tên cũ Aquora), tên miền `classail.live`. Từ 17/12/2026 tên kỹ thuật cũng là `classail`: gói `@classail/*`, repo `Classail/Classail`, image `classail-api`, dịch vụ hạ tầng. Chỉ còn chữ `aquora` ở migration đã áp, địa chỉ cũ không đổi được (`aquora-api-staging.onrender.com`, `aquora-dev.vercel.app`) và các chỗ đọc tên cũ để tương thích. Bản beta v0.0.1 lên production 23/12/2026; v1.0 là bản đích, kế hoạch ở `docs/plan/README.md`. Đặc tả nghiệp vụ: `docs/brd/IAP_BRD_MVP_v1.0.md` (mã BR, RB, AC, NFR; mục 7.7 là phạm vi v1.1); dẫn mã này khi giải thích quyết định.
- Monorepo Nx, pnpm 10, Node 24:
  - `apps/web`: Next.js App Router, chỉ là lớp giao diện, gọi API NestJS qua `@classail/web-core/api`, đăng nhập Supabase Auth. Thiết kế theo `DESIGN.md`.
  - `apps/admin`: trang quản trị Classail Next.js riêng cho đội vận hành (Quản trị nền tảng: hàng chờ duyệt, xem quiz, nhật ký), khác origin với web, có trang đăng nhập riêng. Quản trị tổ chức (thành viên, lời mời) vẫn ở web; web không có lối vào trang này. Hướng dẫn: `apps/admin/README.md`.
  - `apps/api`: NestJS, REST tiền tố `/api/v1`, Swagger ở `/api/docs`. Hướng dẫn: `apps/api/README.md`.
  - `libs/shared/contracts` (`@classail/contracts`): kiểu request/response, hằng số, mã lỗi dùng chung cho web và api.
  - `libs/shared/web-core` (`@classail/web-core`): gọi API, phiên, Supabase Auth, i18n, điều hướng dùng chung cho web và admin. `libs/shared/ui` (`@classail/ui`): thành phần giao diện, hình vẽ tay và CSS token dùng chung.
- App giảng viên (Expo, chấm bài kiểm tra giấy) ở repo riêng `Classail/classail-mobile` từ 28/12/2026 (ADR-0018, `docs/mobile.md`). App chép `@classail/contracts` theo commit và bản đã cài trên máy có thể cũ hơn API: không xoá, đổi tên hay đổi nghĩa trường của các endpoint app dùng (bài kiểm tra giấy, tự luận, lớp, `/me`) khi bản app đang phát hành còn dùng.
- Kiến trúc đã chốt: `docs/adr/0001-stack-do-an.md`, `0002-kien-truc-backend.md`, `0003-realtime-live.md`; app di động: `0006-app-giang-vien-expo.md`, `0018-tach-repo-app-giang-vien.md`. Database là Supabase Postgres qua Prisma 7; realtime dùng Socket.IO trong NestJS, chỉ báo hiệu, dữ liệu lấy qua REST.

## Quy tắc bắt buộc

- Mọi quy tắc nghiệp vụ và kiểm tra quyền nằm ở NestJS. Next.js không dùng Route Handlers hay Server Actions cho nghiệp vụ, không đọc ghi database; Supabase ở frontend chỉ dùng cho Auth.
- Backend có khung cố định: chỉ điền thân các hàm đánh dấu `TODO(SCRUM-xx)` trong `apps/api/src`, không tạo, xoá hay đổi tên tệp. CI chặn bằng `pnpm nx run api:check-structure`. Cần tệp mới thì báo chủ dự án (`apps/api/README.md`, mục "Cần thêm tệp, đổi schema hay hợp đồng API").
- Đổi request/response: sửa `libs/shared/contracts` và `docs/backend/rest-api.md` trong cùng PR. Thêm hay đổi endpoint thì sửa request mẫu trong `apps/api/http/*.http`.
- Đổi schema database: thêm migration mới trong `apps/api/prisma/migrations`, không sửa migration đã áp.
- Database Supabase dev dùng chung cả nhóm: hỏi người dùng trước khi chạy lệnh ghi lên đó (migration, `db-seed`, request tạo, sửa, xoá).
- Dữ liệu mẫu, ví dụ và test chỉ dùng HCMUS (Trường Đại học Khoa học Tự nhiên, ĐHQG TP.HCM): email `@hcmus.edu.vn`, mã môn `CSC…`. Không dùng dữ liệu của trường khác.
- Không commit `.env`, khoá `sb_secret_…`, mật khẩu database hay token. Khoá secret chỉ dùng ở máy chủ, không đưa vào frontend.
- Tài liệu, chú thích code và thông báo lỗi cho người dùng viết tiếng Việt; tên biến, hàm, tệp viết tiếng Anh.
- Các trang dưới "Tài liệu Classail (bản đọc từ repo)" trên Confluence do workflow `Confluence` sinh từ repo: sửa tài liệu trong repo, không sửa các trang đó qua Atlassian MCP (`docs/confluence.md`).

## Git, Jira và lỗi

- Quy ước nhánh, commit, PR: `docs/git-workflow.md`. Jira dự án `SCRUM`; nhánh có key: `feat/SCRUM-123-mo-ta`, `fix/SCRUM-123-mo-ta`. Commit theo Conventional Commits kèm key, ví dụ `fix(live): chặn đáp án sau hạn [SCRUM-123]`. Tiêu đề PR có key, điền `.github/pull_request_template.md`. Chỉ key trong tiêu đề PR quyết định task nào chuyển trạng thái; mô tả PR và commit không ghi key của task khác (CI chặn, `docs/git-workflow.md` mục 5).
- Không ai push thẳng `main`; mọi thay đổi qua PR, CI xanh, merge bằng Squash and merge (`docs/github-setup.md`).
- Từ 14/12/2026, agent tự review (`/code-review`), sửa và merge mọi PR, cả PR của thành viên, theo `docs/git-workflow.md` mục 7. Chỉ PR dựng khung hay đổi giao diện (màn mới, bố cục, hình thức hiển thị; người review phải xem ảnh mới duyệt được) thì gắn nhãn `needs-owner-review`, đính ảnh và chờ chủ dự án duyệt, merge. PR chỉ sửa logic, chữ hay hành vi trong `apps/web`, `apps/admin` mà không đổi giao diện thì agent merge.
- Agent: không commit, push hay mở PR khi người dùng chưa yêu cầu; không bao giờ push lên `main`, bật auto-merge, force-push nhánh của người khác, bỏ qua hook (`--no-verify`) hay sửa cấu hình branch protection/ruleset; chỉ merge PR theo đúng `docs/git-workflow.md` mục 7. Đang ở `main` mà cần commit thì tạo nhánh mới trước.
- Không ghi công agent trên repo: commit không có dòng `Co-authored-by` của Claude, Codex, Cursor hay công cụ AI nào (email `noreply@anthropic.com`…), mô tả PR không có dòng kiểu "Generated with Claude Code". Tài khoản GitHub của công cụ sẽ hiện trong Contributors nếu commit có dòng đó. `.claude/settings.json` đã tắt ghi công của Claude Code; công cụ khác thì tắt trong cài đặt của công cụ. CI chặn PR vi phạm (`docs/git-workflow.md` mục 5).
- Quy trình ghi và sửa lỗi: `docs/bug-workflow.md` (sửa lỗi phải có test tái hiện).

## Lệnh thường dùng

- Chạy: `pnpm nx dev @classail/web` (cổng 3000), `pnpm nx dev @classail/admin` (cổng 3001), `pnpm nx serve api` (cổng 3333). Docker: `docs/docker.md`.
- Trước khi đẩy code: `pnpm nx affected -t lint test typecheck build`, `pnpm nx format:check`, `pnpm nx run api:check-structure`.
- Database: `pnpm nx run api:db-migrate`, `api:db-seed`, `api:db-studio`; cấu hình `apps/api/.env` theo `docs/backend/supabase.md`.
- Gọi thử API: REST Client với các tệp trong `apps/api/http/` (`apps/api/README.md`).
- Kiểm thử: e2e API `pnpm nx run api-e2e:e2e` (`docs/testing/e2e.md`), giao diện web `pnpm nx e2e web-e2e` (Playwright, `docs/testing/web-e2e.md`); cả hai chạy trên Postgres tạm, không chạy lên Supabase dev.

## Cấu hình agent

- Quy tắc: `AGENTS.md` (file này). Claude Code đọc qua dòng `@../AGENTS.md` trong `.claude/CLAUDE.md`; Codex, Cursor, Antigravity đọc trực tiếp.
- Skill: chỉ viết ở `.agents/skills/` (Codex, Cursor, Antigravity đọc trực tiếp). Claude Code đọc qua link trong `.claude/skills/` do `pnpm agents:link` tạo (tự chạy sau `pnpm install`); skill Nx thì Claude nhận qua plugin trong `.claude/settings.json`. Không viết skill hay quy tắc vào `.claude/`, `.codex/`, `.cursor/`. Hướng dẫn đầy đủ: `docs/agents.md`.
- MCP mỗi công cụ một tệp: `.claude/settings.json`, `.codex/config.toml`. Cursor và Antigravity cấu hình MCP trong ứng dụng (Nx Console).
- Làm mới khối Nx, skill Nx và MCP: `pnpm nx configure-ai-agents --agents codex cursor` (không thêm `claude`: Claude nhận skill và MCP của Nx qua plugin, thêm `claude` thì Nx tạo lại `CLAUDE.md` ở gốc repo).
