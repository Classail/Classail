# Bắt đầu cho thành viên mới

Đọc tệp này trước khi làm việc trong repo. Agent AI cũng được `AGENTS.md` dẫn tới đây để có đủ ngữ cảnh: dự án là gì, đang ở đâu, cài đặt thế nào, làm một task ra sao và cần gì thì đọc tài liệu nào.

Tệp này đăng công khai trên site tài liệu: không ghi secret, mật khẩu hay dữ liệu thật.

## 1. Dự án

- **Aquora (Intelligent Assessment Platform)**: nền tảng quiz cho lớp học. Hai chế độ chính: **quiz trực tiếp** (giáo viên mở phòng, người chơi vào bằng PIN, timer từng câu, leaderboard) và **bài tự làm** giao theo lớp (lưu tiến độ, nộp một lần, giáo viên đóng bài và công bố). Thêm: tổ chức (trường đăng ký gói Enterprise, mời thành viên, gán vai trò), quiz công khai (ai cũng tự chơi, người soạn quiz nhân bản được).
- Đồ án capstone. **MVP hoàn thiện trong 09/11 đến 13/11/2026** (Sprint 0 trên Jira, dự án `SCRUM`).
- Nguồn sự thật, theo thứ tự ưu tiên khi mâu thuẫn: BRD v1.0 (`docs/brd/IAP_BRD_MVP_v1.0.md`, mã BR, RB, AC, NFR) → các ADR trong `docs/adr` → `DESIGN.md` → code.

## 2. Hiện trạng (cập nhật 21/11/2026, Sprint 1)

Cập nhật bảng này khi xong một mốc.

| Phần                         | Trạng thái                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Backend `apps/api`           | Khung cho bản phát hành v1.0 (BRD v0.8, v0.9) đã dựng; còn thân hàm `TODO(SCRUM-xx)` của các task Sprint 1, 2 (tìm `TODO(SCRUM-` trong `apps/api/src`). Đã xong: kiểm tra giấy nhận dạng phiếu, tự luận và gợi ý điểm bằng Gemini, app giảng viên. Lượt soát nghiệp vụ 21/11 và việc cần sửa: `docs/testing/soat-nghiep-vu-2026-11-21.md`. |
| Frontend `apps/web`          | Đăng ký, đăng nhập (Supabase Auth) và các màn live (vào phòng, phòng chờ, câu hỏi, màn giáo viên) đã gọi API thật; màn live hỏi lại REST mỗi 2 giây, chưa nối Socket.IO. Lớp, soạn quiz, bài tự làm, báo cáo, tổ chức vẫn chạy dữ liệu mẫu (`src/mock`, bật bằng `NEXT_PUBLIC_USE_MOCK`). Do chủ dự án làm.                                |
| Hợp đồng `@aquora/contracts` | Đủ kiểu request/response cho mọi endpoint, mã lỗi, trạng thái nghiệp vụ, hằng số Socket.IO (`LIVE_SOCKET`).                                                                                                                                                                                                                                |
| Database                     | Supabase dev **dùng chung cả nhóm** (Singapore): đã áp mọi migration tới `20261121220000`, đã seed dữ liệu mẫu HCMUS (tài khoản, tổ chức, quiz, lớp CSC10004 · Nhóm 2).                                                                                                                                                                    |
| Realtime cho live            | Đã chốt (ADR-0003): Socket.IO trong NestJS chỉ báo hiệu `live.changed`, máy khách gọi lại REST. Gateway phía backend đã có (`live.gateway.ts`).                                                                                                                                                                                            |
| Kiểm thử                     | Unit test cho mọi service; e2e chạy trong CI với `E2E_STRICT=true` (`docs/testing/e2e.md`). Kiểm thử mất mạng, lệch đồng hồ lần 1 trên máy: `docs/testing/network-and-clock.md` mục 5.                                                                                                                                                     |
| Gọi thử API                  | Request mẫu cho mọi endpoint ở `apps/api/http/*.http` (extension REST Client).                                                                                                                                                                                                                                                             |
| CI và quy trình              | CI chạy format, kiểm tra cấu trúc backend, `nx affected -t lint test build typecheck e2e`. `main` chỉ nhận PR qua squash, CI xanh, không cần cập nhật nhánh theo `main`. Khi PR merge, task có key trong tiêu đề PR được chuyển sang Testing; CI `main` đỏ thì Jira tự tạo Bug.                                                            |
| Site tài liệu                | https://namdin05.github.io/Aquora/, build từ `docs/` mỗi khi `main` đổi (ADR-0004); bản đọc trên Confluence (`docs/confluence.md`).                                                                                                                                                                                                        |

Việc còn lại tới bản phát hành v1.0 (25/12/2026; xem Jira để biết người nhận và sprint):

- Các feature BRD v0.7 đến v0.9 đang mở (Sprint 1, 2) và các lỗi từ lượt soát nghiệp vụ 21/11 (`docs/testing/soat-nghiep-vu-2026-11-21.md`, mục "Cần xử lý trước").
- Nối các màn frontend còn chạy dữ liệu mẫu với API.
- Staging và deploy tự động, đo tải, sao lưu và thử khôi phục: làm khi dựng staging.
- Buổi thử với giáo viên và người học (`docs/testing/user-trial.md`): chờ frontend nối API đủ hai chế độ.
- Trước pilot: duyệt chính sách dữ liệu (`docs/operations/data-policy.md`), nhật ký thao tác quan trọng (`docs/operations/runbook.md` mục 7), chạy lại kiểm thử mất mạng trên thiết bị thật.

## 3. Cài đặt lần đầu

1. **Xin quyền** từ chủ dự án (GitHub `namdin05`): collaborator của repo `namdin05/Aquora`, thành viên dự án Jira `SCRUM`, và các giá trị bí mật cho `apps/api/.env` (bước 4).
2. **Clone và chọn cách chạy:** Node 24 (`.nvmrc`) và pnpm 10 cài trên máy, hoặc Docker (`docs/docker.md`).

   ```bash
   git clone https://github.com/namdin05/Aquora.git
   ```

   ```bash
   pnpm install
   ```

   `pnpm install` tự sinh Prisma Client (`apps/api/src/generated/prisma`, không commit).

3. **Mở bằng VS Code:** cài các extension được gợi ý (`.vscode/extensions.json`), trong đó có REST Client.
4. **Biến môi trường backend:**

   ```bash
   cp apps/api/.env.example apps/api/.env
   ```

   - `SUPABASE_URL` lấy theo `supabaseUrl` trong `.vscode/settings.json`; `SUPABASE_JWKS_URL` là `SUPABASE_URL` thêm `/auth/v1/.well-known/jwks.json`.
   - `DATABASE_URL`, `DIRECT_URL`, `SUPABASE_SECRET_KEY`: xin chủ dự án qua trình quản lý mật khẩu của nhóm, không gửi qua chat công khai.
   - Không cần chạy migrate hay seed: database dùng chung đã có schema và dữ liệu mẫu.
   - Frontend: `cp apps/web/.env.example apps/web/.env.local`. `NEXT_PUBLIC_API_URL=http://localhost:3333/api/v1`; `NEXT_PUBLIC_SUPABASE_URL` giống `SUPABASE_URL` ở trên; `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` là khoá `sb_publishable_…` (khoá công khai, xin chủ dự án hoặc xem Supabase → Settings → API Keys). Bỏ trống ba biến này và đặt `NEXT_PUBLIC_USE_MOCK=true` thì web chạy hoàn toàn bằng dữ liệu mẫu.
   - Không muốn đụng database dùng chung (thử migration, chạy e2e, thử kịch bản ghi nhiều): dùng Postgres Docker trên máy theo `docs/testing/e2e.md` mục 2 và đặt `AUTH_DEV_BYPASS=true`.

5. **Chạy:**

   ```bash
   pnpm nx serve api
   ```

   ```bash
   pnpm nx dev @aquora/web
   ```

   Mở http://localhost:3333/api/v1/health: đúng là `{"status":"ok","database":"up","supabaseAdmin":"configured"}`. Swagger ở http://localhost:3333/api/docs, frontend ở http://localhost:3000.

6. **Gọi thử API:** mở một tệp trong `apps/api/http/`, chọn môi trường `local`, chạy request đăng nhập ở đầu tệp trước. Tài khoản mẫu và mật khẩu: `apps/api/README.md`, mục "Gọi thử API bằng REST Client".

## 4. Làm một task

1. Trên Jira, nhận task và chuyển sang **In Progress**.
2. Tạo nhánh từ `main` mới nhất, tên có key Jira:

   ```bash
   git switch main && git pull && git switch -c feat/SCRUM-91-quizzes-create
   ```

3. Backend: làm theo `apps/api/README.md`, mục "Làm một task". Chỉ điền thân các hàm `TODO(SCRUM-xx)` của mình, viết test trước (`it.todo` thành test thật), không tạo, xoá hay đổi tên tệp trong `apps/api/src`.
4. Commit theo Conventional Commits kèm key, ví dụ `feat(quizzes): tạo và sửa nháp quiz [SCRUM-91]`.
5. Trước khi push:

   ```bash
   pnpm nx affected -t lint test typecheck build
   ```

   ```bash
   pnpm nx format:check && pnpm nx run api:check-structure
   ```

6. Mở PR, tiêu đề có key, điền mẫu PR. Chỉ key trong tiêu đề quyết định task; mô tả và commit không ghi key task khác (`docs/git-workflow.md` mục 5). CI phải xanh (không cần cập nhật nhánh theo `main`, trừ khi có xung đột); chủ dự án duyệt và merge (squash). Khi merge, task theo key trong tiêu đề được chuyển sang **Testing**; người review thử lại trên `main` rồi chuyển **Done** theo Definition of Done (`docs/git-workflow.md` mục 6).
7. Gặp lỗi: ghi Bug và sửa theo `docs/bug-workflow.md` (sửa lỗi phải có test tái hiện).

Những điều dễ sai:

- **Database dùng chung:** request tạo, sửa, xoá trong tệp `.http` hay trên Swagger đổi dữ liệu của mọi người. Đặt tên dữ liệu thử dễ nhận ra.
- **Đổi request hoặc response:** sửa `libs/shared/contracts`, `docs/backend/rest-api.md` và request mẫu trong `apps/api/http` trong cùng PR.
- **Cần tệp mới, đổi schema hay chữ ký đã khai báo:** báo chủ dự án trước (`apps/api/README.md`, mục "Cần thêm tệp, đổi schema hay hợp đồng API").
- **Dữ liệu mẫu và test** chỉ dùng HCMUS: email `@hcmus.edu.vn`, mã môn `CSC…`.
- **Hành vi mong đợi** của một thao tác chưa rõ thì xem hàm cùng tên trong `apps/web/src/mock/store.ts`: đó là đặc tả sống mà frontend đang dùng.

## 5. Cần gì thì đọc gì

| Cần                                                  | Đọc                                                                                   |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Nghiệp vụ, mã BR, RB, AC, NFR                        | `docs/brd/IAP_BRD_MVP_v1.0.md` (v0.3 đến v0.9 chỉ để đối chiếu)                       |
| Vì sao chọn NestJS, Next.js, Nx                      | `docs/adr/0001-stack-do-an.md`                                                        |
| Kiến trúc backend, 12 design pattern, cấu trúc 9 tệp | `docs/adr/0002-kien-truc-backend.md`, `apps/api/README.md`, `docs/patterns/README.md` |
| Danh sách endpoint, quy ước REST, định dạng lỗi      | `docs/backend/rest-api.md`, `libs/shared/contracts/src/lib/*.ts`                      |
| Live và realtime                                     | `docs/adr/0003-realtime-live.md`, `libs/shared/contracts/src/lib/live.ts`             |
| Database, biến môi trường, Supabase                  | `docs/backend/supabase.md`, `apps/api/prisma/schema.prisma`                           |
| Ba database dev, staging, production                 | `docs/backend/databases.md`                                                           |
| Tổng quan kiến trúc                                  | `docs/architecture/README.md`                                                         |
| Giao diện, token, thêm màn hình mới                  | `DESIGN.md`, `docs/design/06-ai-screen-guide.md`, `apps/web/README.md`                |
| Nhánh, commit, PR, quy tắc cho agent                 | `docs/git-workflow.md`, `AGENTS.md`                                                   |
| Cấu hình agent: quy tắc, skill, MCP ở đâu            | `docs/agents.md`                                                                      |
| Bảo vệ nhánh `main`, cách owner merge                | `docs/github-setup.md`                                                                |
| Ghi và sửa lỗi, Jira và GitHub                       | `docs/bug-workflow.md`                                                                |
| Chạy bằng Docker, Dev Container                      | `docs/docker.md`                                                                      |
| Kiểm thử e2e, bảng đối chiếu AC                      | `docs/testing/e2e.md`, `apps/api-e2e`                                                 |
| Vận hành, xem log, sự cố, chính sách dữ liệu pilot   | `docs/operations/runbook.md`, `docs/operations/data-policy.md`                        |
| Môi trường staging, deploy, quay lại bản cũ          | `docs/staging.md`                                                                     |
| Production, phát hành một bản, quay lại bản cũ       | `docs/production.md`                                                                  |
| Site tài liệu                                        | `docs/adr/0004-docs-site-github-pages.md`, `apps/docs`                                |
| Bản đọc trên Confluence                              | `docs/confluence.md`                                                                  |

## 6. Dùng agent AI

- Quy tắc chung nằm ở `AGENTS.md`. Codex, Cursor, Antigravity và Gemini CLI đọc trực tiếp; Claude Code đọc qua `CLAUDE.md`. Không viết quy tắc riêng cho từng công cụ.
- Mở đầu phiên làm task bằng một câu như: _"Đọc AGENTS.md và docs/onboarding.md, rồi làm SCRUM-91: hàm `create` trong `quizzes.service.ts`"_. Agent sẽ tự tìm đến JSDoc "Quy tắc" ở service, mục tương ứng trong `rest-api.md` và BRD.
- Skill của mọi công cụ chỉ viết ở `.agents/skills/`; Claude Code đọc qua link do `pnpm agents:link` tạo. MCP của Nx khai báo ở `.codex/config.toml`, `.gemini/settings.json` và plugin Nx trong `.claude/settings.json`. Jira và Supabase MCP không cấu hình trong repo: ai cần thì tự kết nối bằng tài khoản của mình. Muốn thêm gì thì sửa ở đâu: `docs/agents.md`.
- Agent không commit, push hay mở PR khi chưa được yêu cầu, không merge PR, không đổi cấu hình bảo vệ nhánh, không đưa secret vào code hay tài liệu, và hỏi trước khi chạy lệnh ghi lên database dùng chung (migration, seed, xoá dữ liệu).
