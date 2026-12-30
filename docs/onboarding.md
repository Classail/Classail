# Bắt đầu cho thành viên mới

Đọc tệp này trước khi làm việc trong repo. Agent AI cũng được `AGENTS.md` dẫn tới đây để có đủ ngữ cảnh: dự án là gì, đang ở đâu, cài đặt thế nào, làm một task ra sao và cần gì thì đọc tài liệu nào.

Tệp này đăng công khai trên site tài liệu: không ghi secret, mật khẩu hay dữ liệu thật.

## 1. Dự án

- **Classail** là nền tảng quiz cho lớp học, đồ án của nhóm sinh viên HCMUS. Tên miền `classail.live`. Tên cũ là Aquora, đổi ngày 16/12/2026.
- **Hai cách dùng chính:** quiz trực tiếp (mở phòng, người chơi vào bằng PIN) và bài tự làm giao cho nhóm. Ai cũng tạo được nhóm, giao bài và mở phòng; không cần chọn vai trò giảng viên hay người học.
- **Quyền** xét theo vai trò trong từng nhóm (Chủ nhóm, Admin, Thành viên) và theo gói của chủ nhóm (Miễn phí, Cá nhân Pro).
- **Phiên bản:** v0.0.1 (beta) chạy trên production từ 23/12/2026. v1.0 là bản đích, dự kiến 15/01/2027 theo [kế hoạch](plan/README.md) (chủ dự án chưa duyệt).
- **Khi tài liệu mâu thuẫn**, theo thứ tự: [BRD v1.0](brd/IAP_BRD_MVP_v1.0.md) → [ADR](adr/README.md) → [DESIGN.md](../DESIGN.md) → code.

**Đang ẩn sau cờ**, code có sẵn trong repo (`apps/web/src/lib/features.ts`): tổ chức, bài kiểm tra giấy, phòng thi, trò chơi lớp học, giải đấu. Không làm thêm các phần này nếu task không yêu cầu.

## 2. Hiện trạng (30/12/2026, Sprint 3)

Cập nhật bảng này khi xong một mốc. Kế hoạch và thứ tự làm: [Sprint 3](plan/sprint-3.md), [Sprint 4](plan/sprint-4.md).

| Phần                    | Trạng thái                                                                                                                                                                                      |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API (`apps/api`)        | 20 mô-đun ([bản đồ](architecture/ban-do-mo-dun.md)). Khung ban đầu đã điền hết. Việc đang làm là API đợt 2 đến 4 của Nhóm, hạn nộp, ảnh trong câu hỏi                                           |
| Web (`apps/web`)        | Gọi API thật ở mọi màn. Màn của Nhóm, hạn nộp, ảnh câu hỏi đã vào `main`, **chờ API**: [Nhóm](backend/groups.md), [hạn nộp và ảnh](backend/due-date-and-question-images.md)                     |
| Quản trị (`apps/admin`) | Trang riêng cho đội vận hành: duyệt quiz, tổ chức, tài khoản, gói, LMS, nhật ký ([README](../apps/admin/README.md))                                                                             |
| App giảng viên          | Repo riêng [Classail/classail-mobile](https://github.com/Classail/classail-mobile), đang tạm dừng. Quét phiếu trắc nghiệm làm trên web trước ([ADR-0018](adr/0018-tach-repo-app-giang-vien.md)) |
| Moodle                  | Mở bài và gửi điểm qua LTI 1.3 đã chạy trọn luồng trên staging. Người dùng gói Pro tự khai báo LMS của mình ([hướng dẫn](backend/lti.md))                                                       |
| Database                | Ba database: dev dùng chung cả nhóm, staging, production ([bảng](backend/databases.md)). Migration mới nhất `20261230100000_essay_grading_lease`                                                |
| Staging                 | https://staging.classail.live, tự deploy khi `main` đổi ([staging](staging.md))                                                                                                                 |
| Production              | https://classail.live, phát hành bằng tag và bước duyệt ([production](production.md)). Đang ở gói miễn phí nên API ngủ khi vắng                                                                 |
| Kiểm thử                | Unit test, e2e API và e2e web chạy trong CI ([kiểm thử](testing/README.md)). Chưa đo tải trên máy chủ thật                                                                                      |
| Tài liệu, design        | https://docs.classail.live build từ `docs/`; https://design.classail.live là bản chỉ đọc của canvas                                                                                             |

## 3. Cài đặt lần đầu

1. **Xin quyền** từ chủ dự án (GitHub `namdin05`): collaborator của repo `Classail/Classail`, thành viên dự án Jira `SCRUM`, và các giá trị bí mật cho `apps/api/.env` (bước 4).
2. **Clone và chọn cách chạy:** Node 24 (`.nvmrc`) và pnpm 10 cài trên máy, hoặc Docker (`docs/docker.md`).

   ```bash
   git clone https://github.com/Classail/Classail.git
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
   - Frontend: `cp apps/web/.env.example apps/web/.env.local`. `NEXT_PUBLIC_API_URL=http://localhost:3333/api/v1`; `NEXT_PUBLIC_SUPABASE_URL` giống `SUPABASE_URL` ở trên; `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` là khoá `sb_publishable_…` (khoá công khai, xin chủ dự án hoặc xem Supabase → Settings → API Keys). Chạy trên máy không có Supabase: web đặt `NEXT_PUBLIC_AUTH_DEV_BYPASS=true`, API đặt `AUTH_DEV_BYPASS=true`, rồi chọn tài khoản mẫu ở trang đăng nhập (`apps/web/README.md`). Trang quản trị: `cp apps/admin/.env.example apps/admin/.env.local` với cùng giá trị, chạy `pnpm nx dev @classail/admin` (cổng 3001); API cần `WEB_ORIGIN=http://localhost:3000,http://localhost:3001`.
   - Không muốn đụng database dùng chung (thử migration, chạy e2e, thử kịch bản ghi nhiều): dùng Postgres Docker trên máy theo `docs/testing/e2e.md` mục 2 và đặt `AUTH_DEV_BYPASS=true`.

5. **Chạy:**

   ```bash
   pnpm nx serve api
   ```

   ```bash
   pnpm nx dev @classail/web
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

6. Mở PR, tiêu đề có key, điền mẫu PR. Chỉ key trong tiêu đề quyết định task; mô tả và commit không ghi key task khác (`docs/git-workflow.md` mục 5). CI phải xanh (không cần cập nhật nhánh theo `main`, trừ khi có xung đột); PR được review rồi squash theo `docs/git-workflow.md` mục 7: PR đổi giao diện chờ chủ dự án xem ảnh và duyệt, PR còn lại agent review và merge được. Khi merge, task theo key trong tiêu đề được chuyển sang **Testing**; người review thử lại trên `main` rồi chuyển **Done** theo Definition of Done (`docs/git-workflow.md` mục 6).
7. Gặp lỗi: ghi Bug và sửa theo `docs/bug-workflow.md` (sửa lỗi phải có test tái hiện).

Những điều dễ sai:

- **Database dùng chung:** request tạo, sửa, xoá trong tệp `.http` hay trên Swagger đổi dữ liệu của mọi người. Đặt tên dữ liệu thử dễ nhận ra.
- **Đổi request hoặc response:** sửa `libs/shared/contracts`, `docs/backend/rest-api.md` và request mẫu trong `apps/api/http` trong cùng PR.
- **Cần tệp mới, đổi schema hay chữ ký đã khai báo:** báo chủ dự án trước (`apps/api/README.md`, mục "Cần thêm tệp, đổi schema hay hợp đồng API").
- **Dữ liệu mẫu và test** chỉ dùng HCMUS: email `@hcmus.edu.vn`, mã môn `CSC…`.
- **Hành vi mong đợi** của một thao tác: JSDoc "Quy tắc" của hàm trong service, mục tương ứng ở `docs/backend/rest-api.md` và mã BR, RB trong BRD; màn web gọi endpoint đó cho biết giao diện dùng kết quả thế nào. `apps/web/src/mock/store.ts` chỉ còn là bản đặc tả cũ, không cập nhật theo code.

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
| Tổng quan kiến trúc, mô-đun nào làm gì               | `docs/architecture/README.md`, `docs/architecture/ban-do-mo-dun.md`                   |
| Quyết định kỹ thuật và tình trạng trong code         | `docs/adr/README.md`                                                                  |
| Kế hoạch Sprint 3, 4 và nghiên cứu đi kèm            | `docs/plan/README.md`, `docs/research/tinh-nang-sprint-3-4.md`                        |
| Token, màu, chữ, quy tắc giao diện                   | `DESIGN.md`                                                                           |
| Chọn component có sẵn                                | `docs/design/components.md`                                                           |
| Thêm một màn hình                                    | `docs/design/README.md`, `docs/design/06-ai-screen-guide.md`, `apps/web/README.md`    |
| Nhánh, commit, PR, quy tắc cho agent                 | `docs/git-workflow.md`, `AGENTS.md`                                                   |
| Cấu hình agent: quy tắc, skill, MCP ở đâu            | `docs/agents.md`                                                                      |
| Bảo vệ nhánh `main`, cách owner merge                | `docs/github-setup.md`                                                                |
| Ghi và sửa lỗi, Jira và GitHub                       | `docs/bug-workflow.md`                                                                |
| Kế hoạch kiểm thử, test case theo mô-đun             | `docs/testing/test-plan.md`, `docs/testing/test-cases/`                               |
| Chạy bằng Docker, Dev Container                      | `docs/docker.md`                                                                      |
| Kiểm thử e2e, bảng đối chiếu AC                      | `docs/testing/e2e.md`, `apps/api-e2e`                                                 |
| Kiểm thử giao diện web (Playwright, a11y)            | `docs/testing/web-e2e.md`, `apps/web-e2e`                                             |
| Vận hành, xem log, sự cố, chính sách dữ liệu pilot   | `docs/operations/runbook.md`, `docs/operations/data-policy.md`                        |
| Môi trường staging, deploy, quay lại bản cũ          | `docs/staging.md`                                                                     |
| Tên miền, DNS, Cloudflare, người dùng bị chặn        | `docs/operations/cloudflare.md`, `docs/adr/0014-cloudflare-truoc-classail.md`         |
| Production, phát hành một bản, quay lại bản cũ       | `docs/production.md`                                                                  |
| Site tài liệu                                        | `docs/adr/0004-docs-site-github-pages.md`, `apps/docs`                                |
| Bản đọc trên Confluence                              | `docs/confluence.md`                                                                  |

## 6. Dùng agent AI

- Quy tắc chung nằm ở `AGENTS.md`. Codex, Cursor và Antigravity đọc trực tiếp; Claude Code đọc qua `.claude/CLAUDE.md`. Không viết quy tắc riêng cho từng công cụ.
- Mở đầu phiên làm task bằng một câu như: _"Đọc AGENTS.md và docs/onboarding.md, rồi làm SCRUM-91: hàm `create` trong `quizzes.service.ts`"_. Agent sẽ tự tìm đến JSDoc "Quy tắc" ở service, mục tương ứng trong `rest-api.md` và BRD.
- Skill của mọi công cụ chỉ viết ở `.agents/skills/`; Claude Code đọc qua link do `pnpm agents:link` tạo. MCP của Nx khai báo ở `.codex/config.toml` và plugin Nx trong `.claude/settings.json`. Jira và Supabase MCP không cấu hình trong repo: ai cần thì tự kết nối bằng tài khoản của mình. Muốn thêm gì thì sửa ở đâu: `docs/agents.md`.
- Agent không commit, push hay mở PR khi chưa được yêu cầu, chỉ merge PR theo `docs/git-workflow.md` mục 7, không đổi cấu hình bảo vệ nhánh, không đưa secret vào code hay tài liệu, và hỏi trước khi chạy lệnh ghi lên database dùng chung (migration, seed, xoá dữ liệu).
