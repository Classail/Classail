# Bắt đầu cho thành viên mới

Đọc tệp này trước khi làm việc trong repo. Agent AI cũng được `AGENTS.md` dẫn tới đây để có đủ ngữ cảnh: dự án là gì, đang ở đâu, cài đặt thế nào, làm một task ra sao và cần gì thì đọc tài liệu nào.

Tệp này đăng công khai trên site tài liệu: không ghi secret, mật khẩu hay dữ liệu thật.

## 1. Dự án

- **Aquora (Intelligent Assessment Platform)**: nền tảng quiz cho lớp học. Hai chế độ chính: **quiz trực tiếp** (giáo viên mở phòng, người chơi vào bằng PIN, timer từng câu, leaderboard) và **bài tự làm** giao theo lớp (lưu tiến độ, nộp một lần, giáo viên đóng bài và công bố). Thêm: tổ chức (trường đăng ký gói Enterprise, mời thành viên, gán vai trò), quiz công khai (ai cũng tự chơi, người soạn quiz nhân bản được).
- Đồ án capstone. **MVP hoàn thiện trong 09/11 đến 13/11/2026** (Sprint 0 trên Jira, dự án `SCRUM`).
- Nguồn sự thật, theo thứ tự ưu tiên khi mâu thuẫn: BRD v0.6 (`docs/brd/IAP_BRD_MVP_v0.6.md`, mã BR, RB, AC, NFR) → các ADR trong `docs/adr` → `DESIGN.md` → code.

## 2. Hiện trạng (08/11/2026)

Cập nhật bảng này khi xong một mốc.

| Phần                         | Trạng thái                                                                                                                                                                                                                                |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend `apps/web`          | Đủ màn hình dựng từ canvas Design v2, chạy bằng dữ liệu mẫu (`src/mock`, lưu ở localStorage). **Chưa gọi API, chưa nối Supabase Auth.** Do chủ dự án làm.                                                                                 |
| Backend `apps/api`           | Khung đủ 10 mô-đun, 79 endpoint đã khai báo trên Swagger. `health` xong; `quizzes.list` và `quizzes.get` làm trọn để làm mẫu. Các route còn lại trả `501 NOT_IMPLEMENTED` kèm mã task, thân hàm đánh dấu `TODO(SCRUM-xx)`.                |
| Hợp đồng `@aquora/contracts` | Đủ kiểu request/response cho 79 endpoint, mã lỗi, trạng thái nghiệp vụ, hằng số Socket.IO (`LIVE_SOCKET`).                                                                                                                                |
| Database                     | Supabase dev **dùng chung cả nhóm**: đã áp mọi migration, đã seed dữ liệu mẫu HCMUS (tài khoản, tổ chức, 6 quiz, lớp CSC10004 · Nhóm 2).                                                                                                  |
| Realtime cho live            | Đã chốt (ADR-0003): Socket.IO trong NestJS chỉ báo hiệu `live.changed`, máy khách gọi lại REST. Gateway phía backend đã có (`live.gateway.ts`, SCRUM-99); frontend chưa nối.                                                              |
| Gọi thử API                  | Request mẫu cho đủ 79 endpoint ở `apps/api/http/*.http` (extension REST Client).                                                                                                                                                          |
| CI và quy trình              | CI chạy format, kiểm tra cấu trúc backend, `nx affected -t lint test build typecheck e2e`. `main` chỉ nhận PR qua squash, CI xanh. Khi PR merge, task có key trong tiêu đề PR được chuyển sang Testing; CI `main` đỏ thì Jira tự tạo Bug. |
| Site tài liệu                | https://namdin05.github.io/Aquora/, build từ `docs/` mỗi khi `main` đổi (ADR-0004).                                                                                                                                                       |

Việc backend còn lại, theo task Jira (người nhận xem trên Jira):

| Task     | Mô-đun                      | Số chỗ `TODO` |
| -------- | --------------------------- | ------------- |
| SCRUM-90 | `accounts`, `notifications` | 18            |
| SCRUM-91 | `quizzes`, `public-quizzes` | 27            |
| SCRUM-92 | `classes`                   | 24            |
| SCRUM-93 | `assignments`               | 35            |
| SCRUM-94 | `live` (REST)               | 51            |
| SCRUM-95 | `reports`                   | 26            |
| SCRUM-96 | `organizations`             | 39            |

Đếm lại bằng `grep -rhoE "TODO\(SCRUM-[0-9]+\)" apps/api/src | sort | uniq -c`.

### Các task backend có phải đợi nhau không

Viết code và unit test thì không phải đợi ai:

- Không mô-đun nào import mô-đun khác; mỗi mô-đun đọc database qua repository của mình.
- Phần dùng chung đã làm xong và cố định: schema Prisma, `@aquora/contracts`, guard JWT (`apps/api/src/common/auth`), định dạng lỗi, phân trang, gửi mail, đồng hồ.
- Unit test thay repository bằng đối tượng giả (`jest.fn`), không cần database. Mẫu: `quizzes.service.spec.ts`.
- Mỗi task nằm trong thư mục mô-đun riêng nên không sửa trùng tệp của nhau.

Chỉ phải đợi khi thử trọn luồng với dữ liệu thật:

| Task                       | Đợi                                                                                                       | Trong lúc chờ                                                                            |
| -------------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| SCRUM-95 `reports`         | Lượt làm bài của SCRUM-93 và phiên live của SCRUM-94 (seed chưa có hai loại dữ liệu này)                  | Unit test bằng dữ liệu giả                                                               |
| SCRUM-90 `notifications`   | Sự kiện `EVENTS.assignmentClosed` (SCRUM-93) và `EVENTS.invitationCreated` (SCRUM-96)                     | Gọi thẳng hàm `@OnEvent` trong test, dữ liệu theo kiểu ở `apps/api/src/common/events.ts` |
| SCRUM-99 gateway Socket.IO | SCRUM-94 điền `findParticipantByTokenHash`, `assertParticipantOf`, `assertNotKicked` và gọi `emitChanged` | Gateway đã xong bắt tay, gán phòng, phát tín hiệu; test chạy với repository giả          |
| Nối frontend với API thật  | Mô-đun tương ứng làm xong                                                                                 | Nối dần theo mô-đun xong trước                                                           |

Các task còn lại thử thật được ngay: seed đã có tài khoản, tổ chức, lớp CSC10004 · Nhóm 2 và 6 quiz đã xuất bản.

Cần thống nhất trước: cách chấm điểm có ở hai nơi, `scoreAnswers` trong `assignments.mapper.ts` (SCRUM-93) và `defaultScorer` trong `reports.service.ts` (SCRUM-95). Cả hai làm theo `apps/web/src/mock/scoring.ts` (RB-17, RB-18) và dùng chung ví dụ AC-07 trong test (5 câu: 3 đúng, 1 sai, 1 trống → 300 điểm, độ chính xác 60), để điểm ở màn làm bài khớp với báo cáo.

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
   - Frontend chạy bằng dữ liệu mẫu nên chưa cần `apps/web/.env.local`.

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
| Nghiệp vụ, mã BR, RB, AC, NFR                        | `docs/brd/IAP_BRD_MVP_v0.6.md` (v0.3 đến v0.5 chỉ để đối chiếu)                       |
| Vì sao chọn NestJS, Next.js, Nx                      | `docs/adr/0001-stack-do-an.md`                                                        |
| Kiến trúc backend, 12 design pattern, cấu trúc 9 tệp | `docs/adr/0002-kien-truc-backend.md`, `apps/api/README.md`, `docs/patterns/README.md` |
| Danh sách endpoint, quy ước REST, định dạng lỗi      | `docs/backend/rest-api.md`, `libs/shared/contracts/src/lib/*.ts`                      |
| Live và realtime                                     | `docs/adr/0003-realtime-live.md`, `libs/shared/contracts/src/lib/live.ts`             |
| Database, biến môi trường, Supabase                  | `docs/backend/supabase.md`, `apps/api/prisma/schema.prisma`                           |
| Ba database dev, staging, production                 | `docs/backend/databases.md`                                                           |
| Tổng quan kiến trúc                                  | `docs/architecture/README.md`                                                         |
| Giao diện, token, thêm màn hình mới                  | `DESIGN.md`, `docs/design/06-ai-screen-guide.md`, `apps/web/README.md`                |
| Nhánh, commit, PR, quy tắc cho agent                 | `docs/git-workflow.md`, `AGENTS.md`                                                   |
| Bảo vệ nhánh `main`, cách owner merge                | `docs/github-setup.md`                                                                |
| Ghi và sửa lỗi, Jira và GitHub                       | `docs/bug-workflow.md`                                                                |
| Chạy bằng Docker, Dev Container                      | `docs/docker.md`                                                                      |
| Kiểm thử e2e, bảng đối chiếu AC                      | `docs/testing/e2e.md`, `apps/api-e2e`                                                 |
| Vận hành, xem log, sự cố, chính sách dữ liệu pilot   | `docs/operations/runbook.md`, `docs/operations/data-policy.md`                        |
| Site tài liệu                                        | `docs/adr/0004-docs-site-github-pages.md`, `apps/docs`                                |
| Bản đọc trên Confluence                              | `docs/confluence.md`                                                                  |

## 6. Dùng agent AI

- Quy tắc chung nằm ở `AGENTS.md`. Codex, Cursor, Antigravity và Gemini CLI đọc trực tiếp; Claude Code đọc qua `CLAUDE.md`. Không viết quy tắc riêng cho từng công cụ.
- Mở đầu phiên làm task bằng một câu như: _"Đọc AGENTS.md và docs/onboarding.md, rồi làm SCRUM-91: hàm `create` trong `quizzes.service.ts`"_. Agent sẽ tự tìm đến JSDoc "Quy tắc" ở service, mục tương ứng trong `rest-api.md` và BRD.
- Skill Nx dùng chung ở `.agents/skills/`; MCP của Nx khai báo ở `.codex/config.toml`, `.gemini/settings.json` và plugin Nx trong `.claude/settings.json`. Jira và Supabase MCP không cấu hình trong repo: ai cần thì tự kết nối bằng tài khoản của mình.
- Agent không commit, push hay mở PR khi chưa được yêu cầu, không merge PR, không đổi cấu hình bảo vệ nhánh, không đưa secret vào code hay tài liệu, và hỏi trước khi chạy lệnh ghi lên database dùng chung (migration, seed, xoá dữ liệu).
