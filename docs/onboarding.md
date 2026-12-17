# Bắt đầu cho thành viên mới

Đọc tệp này trước khi làm việc trong repo. Agent AI cũng được `AGENTS.md` dẫn tới đây để có đủ ngữ cảnh: dự án là gì, đang ở đâu, cài đặt thế nào, làm một task ra sao và cần gì thì đọc tài liệu nào.

Tệp này đăng công khai trên site tài liệu: không ghi secret, mật khẩu hay dữ liệu thật.

## 1. Dự án

- **Classail** (tên cũ Aquora, Intelligent Assessment Platform): nền tảng quiz cho lớp học. **Tên sản phẩm đổi thành Classail ngày 16/12/2026**, tên miền `classail.live` (chỉ dùng cho đồ án, hết hạn 16/12/2027). Tên hiển thị với người dùng (giao diện, email, tài liệu cho người dùng) dùng Classail; từ 17/12/2026 tên trong code (`@classail/*`, biến, bảng), repo `Classail/Classail` và tên dịch vụ hạ tầng (`classail-api-staging`…) cũng dùng `classail`. Hai chế độ chính: **quiz trực tiếp** (giáo viên mở phòng, người chơi vào bằng PIN, timer từng câu, leaderboard) và **bài tự làm** giao theo lớp (lưu tiến độ, nộp một lần, giáo viên đóng bài và công bố). Thêm: tổ chức (trường đăng ký gói Enterprise, mời thành viên, gán vai trò), quiz công khai (ai cũng tự chơi, người soạn quiz nhân bản được).
- Đồ án capstone. MVP hoàn thiện trong 09/11 đến 13/11/2026 (Sprint 0 trên Jira, dự án `SCRUM`); **bản phát hành v1.0 ngày 25/12/2026** cho giảng viên và sinh viên thật.
- **Phạm vi v1.0 (chốt với giảng viên hướng dẫn 05/12/2026, thay quyết định 29/11):** có **AI kiểm duyệt quiz công khai** (mô hình chọn ở ADR-0010, không bắt buộc Gemini; chưa cấu hình thì quiz vào hàng chờ duyệt tay), **chống gian lận khi làm bài**, **giới hạn thời gian bài tự làm** và **điểm tốc độ trong live** (tuỳ chọn, mặc định tắt); BRD BR-28 đến BR-30, RB-107 đến RB-110. Giải đấu nhiều vòng và cổng quản trị riêng `apps/admin` (BR-31, BR-32, ADR-0009) làm trên nhánh riêng, không chặn phát hành. App giảng viên và AI gợi ý điểm tự luận làm sau v1.0. Bài kiểm tra giấy (trắc nghiệm, tự luận) cần app giảng viên để quét nên ẩn trên web sau cờ `NEXT_PUBLIC_PAPER_EXAMS`, bật lại ở v1.1 cùng app và AI. Trò chơi lớp học và Phòng thi (sơ đồ phòng, buổi thi, đồng hồ) cũng sang v1.1, ẩn sau cờ `NEXT_PUBLIC_GAMES`, `NEXT_PUBLIC_EXAM_ROOMS`.
- Nguồn sự thật, theo thứ tự ưu tiên khi mâu thuẫn: BRD v1.0 (`docs/brd/IAP_BRD_MVP_v1.0.md`, mã BR, RB, AC, NFR) → các ADR trong `docs/adr` → `DESIGN.md` → code.

## 2. Hiện trạng (cập nhật 17/12/2026, Sprint 2)

Cập nhật bảng này khi xong một mốc.

| Phần                           | Trạng thái                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backend `apps/api`             | Đã làm xong mọi hàm `TODO(SCRUM-xx)` của khung (17 mô-đun, gồm môn học, kiểm tra giấy, tự luận chấm gợi ý bằng Gemini, phòng thi, trò chơi lớp học, sổ điểm, quản trị nền tảng). Task mới sửa hàm có sẵn, vẫn không tạo, xoá hay đổi tên tệp trong `src/` (`apps/api/README.md`). Từ 22/11 có thêm: email kích hoạt do Supabase Auth gửi (API không còn SMTP riêng), Redis cho realtime (ADR-0008), AI kiểm duyệt quiz trước khi công khai, quản trị nền tảng duyệt quiz và xử lý báo cáo vi phạm, nhật ký thao tác (`audit_logs`), quyền dữ liệu cá nhân (điều khoản, xoá tài khoản, tải dữ liệu), giới hạn tần suất, CAPTCHA, theo dõi lỗi. Khung thêm ngày 03/12 cho 5 tính năng từ góp ý người dùng (giải thích đáp án, thêm đáp án chấp nhận rồi chấm lại, sửa bài đã giao, cảnh báo khi bật Công khai, thêm một sinh viên vào lớp) và ngày 05/12 cho Sprint 2 (chống gian lận, giới hạn thời gian bài tự làm, điểm tốc độ trong live, giải đấu) đã làm xong hết tới 16/12, không còn endpoint trả 501. Thêm từ 11/12: LTI 1.3 với Moodle, Canvas (ADR-0013; tắt mặc định, quản trị nền tảng bật ở `apps/admin`), đăng nhập Google và Microsoft. |
| Frontend `apps/web`            | Mọi màn đọc và ghi qua API thật, đăng nhập bằng Supabase Auth; không còn chế độ dữ liệu mẫu (`src/mock` chỉ còn vài hàm tiện ích và bản đặc tả cũ để đối chiếu). Live nghe tín hiệu Socket.IO rồi lấy REST, REST dự phòng mỗi 10 giây khi mất socket (F34). Giao diện v3.0 Biển và Sân khấu biển đêm, logo thuyền gấp phẳng (09/12), bộ vẽ tay (`DESIGN.md`), chuyển Việt, Anh (F54) và Sáng, Tối, Theo máy (F55) lưu theo tài khoản. Trang chính cá nhân, đăng ký tổ chức theo gói, trình soạn slide. Từ 29/11 thêm: trang Trợ giúp, lớp trong thanh bên, mã OTP trong email, hộp Cài đặt (`?settings=`, thay trang `/account`), ảnh bìa quiz và đánh giá sao, xuất câu hỏi ra CSV/Excel, nút Tên ngẫu nhiên, ẩn bảng xếp hạng trên màn chiếu, rà trợ năng, trang nhật ký thao tác cho quản trị nền tảng (`/platform/audit`), 13 PR sửa lỗi tìm thấy khi thử trên staging (03/12); trang quiz và hoạt động chuyển từ `/teacher/...` sang `/quizzes`, `/activities` (03/12).                                                                                                                                                                          |
| Trang quản trị `apps/admin`    | Tách khỏi web (SCRUM-277): trang quản trị Classail cho đội vận hành, chỉ có hàng chờ duyệt, xem quiz, nhật ký của Quản trị nền tảng; cổng 3001, trang đăng nhập riêng. Web không còn lối vào hay chuyển hướng sang đây; Quản trị tổ chức (thành viên, lời mời, đăng ký tổ chức) vẫn ở web. Phần dùng chung nằm ở `libs/shared/web-core`, `libs/shared/ui`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| App giảng viên `apps/mobile`   | Expo, chấm bài kiểm tra giấy (E13, ADR-0006, `docs/mobile.md`). Phát hành cho người dùng thuộc v1.1.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Hợp đồng `@classail/contracts` | Đủ kiểu request/response cho mọi endpoint, mã lỗi, trạng thái nghiệp vụ, hằng số Socket.IO (`LIVE_SOCKET`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Database                       | Supabase dev **dùng chung cả nhóm** (Singapore), đã seed dữ liệu mẫu HCMUS, gồm tài khoản theo từng vai trò (`docs/backend/supabase.md`). Migration mới nhất trong repo: `20261203120000_quiz_moderation_admin_hide` (đã áp lên dev 03/12); dev cần chủ dự án chạy `api:db-migrate` sau mỗi PR có migration, staging thì workflow tự áp.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Môi trường                     | **Staging** chạy từ 28/11: web https://staging.classail.live, API https://api-staging.classail.live (qua Cloudflare, từ 16/12), dự án Supabase riêng; merge vào `main` thì tự deploy (`docs/staging.md`). **Production**: đã có hướng dẫn và workflow phát hành theo tag (`docs/production.md`), chưa dựng hạ tầng.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Realtime cho live              | Socket.IO trong NestJS chỉ báo hiệu `live.changed`, máy khách gọi lại REST (ADR-0003); Redis adapter, bộ đếm và cache phòng dùng chung (ADR-0008). Đo tải ở `docs/testing/load-test.md`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Kiểm thử                       | Unit test cho mọi service; e2e chạy trong CI với `E2E_STRICT=true` (`docs/testing/e2e.md`). Kiểm thử mất mạng, lệch đồng hồ lần 1 trên máy: `docs/testing/network-and-clock.md` mục 5.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Gọi thử API                    | Request mẫu cho mọi endpoint ở `apps/api/http/*.http` (extension REST Client).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| CI và quy trình                | CI chạy format, kiểm tra cấu trúc backend, kiểm tra chữ cứng tiếng Việt trên web (`check-i18n`), `nx affected -t lint test build typecheck e2e`. `main` chỉ nhận PR qua squash, CI xanh. Khi PR merge, task có key trong tiêu đề PR được chuyển sang Testing; CI `main` đỏ thì Jira tự tạo Bug (qua REST API). Workflow `health-check` gọi `/health` của staging mỗi 5 phút.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Site tài liệu                  | https://docs.classail.live/, build từ `docs/` mỗi khi `main` đổi (ADR-0004); bản đọc trên Confluence (`docs/confluence.md`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

Việc còn lại tới bản phát hành v1.0 (25/12/2026; xem Jira để biết người nhận và sprint):

- Staging: thêm khoá Sentry, Turnstile; thử nhanh toàn bộ luồng và kiểm thử theo khu vực (mỗi thành viên một task, lỗi ghi Bug nhãn `staging`); sao lưu và thử khôi phục; đo tải 1000 người. AI kiểm duyệt bật lại trên staging và production trước 20/12 sau khi chọn mô hình (ADR-0010); AI gợi ý điểm tự luận làm sau v1.0.
- Tính năng từ góp ý người dùng (BR-24 đến BR-27, RB-45, RB-103 đến RB-106) và hạng mục Sprint 2 (BR-28 đến BR-32, RB-107 đến RB-114) đã merge. Còn hở: web chưa có ô đặt giới hạn thời gian (RB-109) và bật chống gian lận (RB-107) trong hộp giao bài, dù API và màn làm bài đã xong; giải đấu còn ẩn sau cờ `NEXT_PUBLIC_TOURNAMENTS`.
- Đối chiếu tính năng với góp ý người dùng của app đối thủ (Wayground, Kahoot, Quizlet, Blooket, Gimkit): trang Confluence "Research: góp ý người dùng từ app đối thủ và ứng viên task" (space MO), skill `competitor-research`.
- Các lỗi còn mở từ lượt soát nghiệp vụ 21/11 (`docs/testing/soat-nghiep-vu-2026-11-21.md`) và các task đang Testing chờ thử lại trên staging.
- Buổi thử với giảng viên và sinh viên HCMUS trên staging (F39, `docs/testing/user-trial.md`), 14–16/12.
- Đóng băng tính năng từ 20/12, nghiệm thu (F7: đo tải, mất mạng trên thiết bị thật, runbook mục 6), dựng production và phát hành v1.0 (F24, `docs/production.md`).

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

6. Mở PR, tiêu đề có key, điền mẫu PR. Chỉ key trong tiêu đề quyết định task; mô tả và commit không ghi key task khác (`docs/git-workflow.md` mục 5). CI phải xanh (không cần cập nhật nhánh theo `main`, trừ khi có xung đột); chủ dự án duyệt và merge (squash). Khi merge, task theo key trong tiêu đề được chuyển sang **Testing**; người review thử lại trên `main` rồi chuyển **Done** theo Definition of Done (`docs/git-workflow.md` mục 6).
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
| Tổng quan kiến trúc                                  | `docs/architecture/README.md`                                                         |
| Giao diện, token, thêm màn hình mới                  | `DESIGN.md`, `docs/design/06-ai-screen-guide.md`, `apps/web/README.md`                |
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
| Production, phát hành một bản, quay lại bản cũ       | `docs/production.md`                                                                  |
| Site tài liệu                                        | `docs/adr/0004-docs-site-github-pages.md`, `apps/docs`                                |
| Bản đọc trên Confluence                              | `docs/confluence.md`                                                                  |

## 6. Dùng agent AI

- Quy tắc chung nằm ở `AGENTS.md`. Codex, Cursor và Antigravity đọc trực tiếp; Claude Code đọc qua `.claude/CLAUDE.md`. Không viết quy tắc riêng cho từng công cụ.
- Mở đầu phiên làm task bằng một câu như: _"Đọc AGENTS.md và docs/onboarding.md, rồi làm SCRUM-91: hàm `create` trong `quizzes.service.ts`"_. Agent sẽ tự tìm đến JSDoc "Quy tắc" ở service, mục tương ứng trong `rest-api.md` và BRD.
- Skill của mọi công cụ chỉ viết ở `.agents/skills/`; Claude Code đọc qua link do `pnpm agents:link` tạo. MCP của Nx khai báo ở `.codex/config.toml` và plugin Nx trong `.claude/settings.json`. Jira và Supabase MCP không cấu hình trong repo: ai cần thì tự kết nối bằng tài khoản của mình. Muốn thêm gì thì sửa ở đâu: `docs/agents.md`.
- Agent không commit, push hay mở PR khi chưa được yêu cầu, chỉ merge PR theo `docs/git-workflow.md` mục 7, không đổi cấu hình bảo vệ nhánh, không đưa secret vào code hay tài liệu, và hỏi trước khi chạy lệnh ghi lên database dùng chung (migration, seed, xoá dữ liệu).
