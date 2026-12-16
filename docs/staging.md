# Môi trường staging

Staging chạy bản mới nhất của `main` trên hạ tầng thật để kiểm thử e2e, đo tải, thử mất mạng và cho buổi thử với người dùng (BRD: ASM-05, RISK-07, NFR-08). Không dùng database dev dùng chung và không chứa dữ liệu thật. Bản đã chạy ổn ở đây mới được phát hành lên production ([production.md](production.md)).

| Phần                     | Chạy ở                                                            | Deploy                                                                                      |
| ------------------------ | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| API (NestJS + Socket.IO) | Render, Web Service từ image Docker, vùng Singapore               | Workflow `deploy-staging` sau khi CI của `main` xanh: build image, migrate, gọi Deploy Hook |
| Web (Next.js)            | Vercel, thư mục gốc `apps/web`                                    | Vercel tự deploy khi `main` đổi; mỗi PR có bản xem trước                                    |
| Trang quản trị (Next.js) | Vercel, project riêng, thư mục gốc `apps/admin`                   | Như web: tự deploy khi `main` đổi                                                           |
| Database và Auth         | Dự án Supabase riêng `aquora-staging`, vùng ap-southeast-1        | Migration do workflow chạy (`prisma migrate deploy`); seed chạy tay khi cần                 |
| Image API                | GitHub Container Registry, `ghcr.io/namdin05/aquora-api:<commit>` | Mỗi commit trên `main` một image, dùng lại khi quay về bản cũ                               |

API phải chạy ở nơi giữ được kết nối lâu (ADR-0003 mục 6), nên không dùng serverless. Image build từ [`docker/api.Dockerfile`](../docker/api.Dockerfile): target `api:prune` của Nx đóng gói `dist` cùng đúng các gói production khai báo trong `apps/api/package.json`.

## Địa chỉ hiện tại

Dựng xong ngày 28/11/2026. Không ghi khoá, mật khẩu hay chuỗi kết nối ở đây; cần thì xin chủ dự án.

| Phần             | Địa chỉ                                                                                                                          | Quản lý                                                                                         |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Web              | https://aquora-dev.vercel.app                                                                                                    | Vercel, tài khoản của chủ dự án; đổi từ `aquora-inky.vercel.app` ngày 29/11/2026 (tên cũ đã gỡ) |
| Trang quản trị   | https://aquora-admin-dev.vercel.app (project `aquora-admin-dev`, chỉ Quản trị nền tảng)                                          | Vercel, tài khoản của chủ dự án                                                                 |
| API              | https://aquora-api-staging.onrender.com (health: `/api/v1/health`, Swagger: `/api/docs`)                                         | Render, tài khoản của chủ dự án; Key Value `aquora-redis-staging` cùng vùng                     |
| Database và Auth | Supabase `aquora-staging`, ref `bdbgjmdfrtvtasyfiueu` ([dashboard](https://supabase.com/dashboard/project/bdbgjmdfrtvtasyfiueu)) | Tổ chức Supabase của chủ dự án                                                                  |
| Deploy, giám sát | GitHub environment `staging`, workflow `deploy-staging` và `health-check` (mỗi 5 phút)                                           | `namdin05`                                                                                      |

Người có quyền: chủ dự án (`namdin05`) quản lý cả bốn phần. Thành viên khác chỉ cần web và tài khoản mẫu: danh sách tài khoản theo vai trò ở `docs/backend/supabase.md`. Repo công khai nên mật khẩu tài khoản mẫu không ghi trong code. Supabase dev và staging dùng chung một mật khẩu cho dễ kiểm thử; chủ dự án gửi cho từng thành viên, không ghi vào repo, Jira hay Confluence. Mỗi người đặt mật khẩu này vào `SEED_PASSWORD` (`apps/api/.env`) và `NEXT_PUBLIC_DEV_LOGIN_PASSWORD` (`apps/web/.env.local`, nếu dùng đăng nhập nhanh). Staging không được chứa dữ liệu thật; buổi thử với người dùng tạo tài khoản riêng.

## Hiện trạng (29/11/2026)

Staging tự deploy từ `main`: merge vào `main`, CI xanh thì `deploy-staging` deploy API, Vercel deploy web (mục 2).

**Đã làm**

| Việc                                                                                                                                                                                                                   | Mục        |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| Dự án Supabase `aquora-staging`; migration do workflow áp, RLS bật cho mọi bảng kể cả `_prisma_migrations`                                                                                                             | 1.1        |
| Seed dữ liệu mẫu HCMUS (tài khoản theo vai trò, quiz, tổ chức, lớp); tài khoản `vanhanh` là quản trị nền tảng                                                                                                          | 1.1 bước 3 |
| Site URL và Redirect URL `https://aquora-dev.vercel.app/**`                                                                                                                                                            | 1.1 bước 4 |
| API trên Render gói Free, vùng Singapore; Key Value `aquora-redis-staging` qua `REDIS_URL`                                                                                                                             | 1.3, 1.3b  |
| Web trên Vercel, `NEXT_PUBLIC_API_URL` có `/api/v1`                                                                                                                                                                    | 1.4        |
| Trang quản trị trên Vercel (`aquora-admin-dev`, 07/12/2026), `NEXT_PUBLIC_WEB_URL` trỏ về web staging                                                                                                                  | 1.4b       |
| Environment `staging` trên GitHub, deploy tự động sau CI; `HEALTH_CHECK_URLS` cho `health-check`                                                                                                                       | 1.5        |
| Bucket `paper-sheets` riêng tư (ảnh phiếu, dùng khi bật lại bài giấy ở v1.1)                                                                                                                                           | 1.1 bước 6 |
| Đã thử: đăng nhập bằng tài khoản seed, mở trang quiz, lớp, hoạt động; tạo phiên live, khách vào qua WebSocket, trả lời, kết thúc                                                                                       |            |
| Đã thử AI (29/11): bật Công khai một quiz được duyệt tự động; ảnh trang phiếu tự luận mẫu gửi qua Swagger, AI chép đúng chữ và gợi ý điểm hợp lý, khoảng 0,001 USD mỗi câu. AI tạm dừng ở v1.0 nên gỡ khoá khỏi Render |            |

**Chưa làm** (chủ dự án, cần tài khoản, khoá hoặc thanh toán)

| Việc                                                    | Khi chưa có thì                                                                                                                                                  | Hướng dẫn                        |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| SMTP riêng, Rate Limits và mẫu email tiếng Việt         | Supabase gửi bằng SMTP mặc định: vài email mỗi giờ, chỉ tới email thành viên tổ chức Supabase, mẫu tiếng Anh. Kích hoạt hay mời sinh viên thật không tới hộp thư | `docs/operations/email.md`       |
| Cloudflare Turnstile (Vercel và Supabase)               | Đăng nhập, đăng ký, quên mật khẩu không có CAPTCHA                                                                                                               | `docs/operations/runbook.md` 8.2 |
| Sentry DSN (Render và Vercel)                           | Không theo dõi lỗi; chỉ có log Render và log Supabase                                                                                                            | Mục 1.3, 1.4                     |
| Bucket R2 `aquora-staging` và biến R2 trên Render (F88) | Ảnh bìa vẫn lưu ở bucket `quiz-covers` của Supabase; chưa có bucket đó thì tải ảnh bìa trả `503 FILE_STORAGE_UNAVAILABLE`, thẻ quiz không có ảnh bìa             | Mục 1.1b, mục 1.1 bước 7         |
| Render gói không ngủ (API và Key Value)                 | API ngủ giữa các lượt `health-check` (GitHub chỉ chạy vài lần mỗi ngày); lần mở đầu chờ khoảng một phút; không đủ cho đo tải và buổi thử                         | Mục 1.3 bước 3, mục 5            |
| Mô hình AI kiểm duyệt quiz (ADR-0010, hạn 20/12)        | Quiz bật Công khai vào hàng chờ cho quản trị nền tảng duyệt tay; chưa có số đo độ chính xác trên bộ quiz mẫu                                                     | ADR-0010                         |
| Cổng quản trị riêng `apps/admin` (ADR-0009)             | Quản trị nền tảng dùng trang trên web chính như hiện nay; quản trị tổ chức vẫn ở web sau khi tách                                                                | ADR-0009                         |

**Giới hạn hiện tại:** staging không chứa dữ liệu thật (mật khẩu seed công khai trong repo) và không dùng database dev dùng chung. Supabase `aquora-staging` hiện ở gói Free nên chưa có backup tự động. Nhóm dự kiến nâng tổ chức Supabase lên Pro; gói Pro có backup hằng ngày, giữ 7 ngày. Chỉ dùng staging với dữ liệu mẫu cho đến khi nâng gói và hoàn tất thử khôi phục theo [runbook](operations/runbook.md) mục 6. Backup database không bao gồm object của Supabase Storage. SMTP riêng và các phần dành cho production vẫn theo [production.md](production.md).

## 1. Dựng lần đầu (chủ dự án, làm một lần)

Thứ tự quan trọng vì mỗi bước cần địa chỉ của bước trước.

### 1.1 Supabase

1. Tạo dự án `aquora-staging`, vùng **Southeast Asia (Singapore)**, gói free.
2. Làm các bước cấu hình như dự án dev ở `docs/backend/supabase.md` (bỏ schema `public` khỏi Data API nếu dashboard cho phép, lấy chuỗi kết nối, khoá, JWKS URL). Dashboard không cho tắt Data API cũng không sao: migration bật RLS cho mọi bảng nên khoá công khai không đọc được bảng nào.
3. Migration do workflow `deploy-staging` áp khi đã có secret `STAGING_DIRECT_URL` (mục 1.5). Seed chạy tay từ máy, trỏ thẳng vào staging bằng biến môi trường (không sửa `apps/api/.env` của dev). Seed cần cả khoá `sb_secret_…` để tạo người dùng trong Supabase Auth; thiếu khoá thì chỉ có dữ liệu trong bảng, không ai đăng nhập được:

   ```bash
   cd apps/api
   DIRECT_URL='<chuỗi Session pooler 5432 của staging>' SUPABASE_URL='https://<ref>.supabase.co' SUPABASE_SECRET_KEY='<sb_secret_… của staging>' pnpm exec prisma db seed
   ```

   Chạy trong terminal của mình, không dán chuỗi và khoá vào chat với agent. Dùng chuỗi **Session pooler** (host `…pooler.supabase.com`, user `postgres.<ref>`), không dùng **Direct connection** (`db.<ref>.supabase.co`): gói free chỉ có IPv6 cho Direct connection, máy GitHub Actions và Render không nối được (lỗi `P1001: Can't reach database server`).

4. **Authentication → URL Configuration** (sau khi có địa chỉ Vercel ở 1.4): Site URL là địa chỉ web staging, thêm `https://<địa chỉ web staging>/**` vào Redirect URLs.
5. SMTP mặc định của Supabase chỉ gửi vài email mỗi giờ và chỉ tới email của thành viên tổ chức Supabase; mẫu email chỉ sửa được sau khi bật SMTP riêng. Buổi thử dùng tài khoản tạo sẵn bằng seed; cần gửi tới người khác thì cấu hình SMTP riêng ở **Authentication → Emails → SMTP Settings** theo `docs/operations/email.md`.
6. **Storage → New bucket**: tên `paper-sheets`, **tắt Public bucket**, giới hạn kích thước tệp 5 MB, MIME `image/jpeg`. Ảnh phiếu trắc nghiệm và tự luận lưu ở đây ([backend/paper-exams.md](backend/paper-exams.md) mục 5); chưa có bucket thì gửi ảnh trang phiếu trả `503 FILE_STORAGE_UNAVAILABLE`.
7. **Storage → New bucket**: tên `quiz-covers`, **tắt Public bucket**, giới hạn kích thước tệp 2 MB, MIME `image/webp` (API đã đổi mọi ảnh sang WebP trước khi lưu). Ảnh bìa quiz lưu ở đây, web nhận URL ký có hạn 1 giờ (BRD v1.0 RB-101, [backend/rest-api.md](backend/rest-api.md) mục Quizzes); chưa có bucket thì `PUT /quizzes/{id}/cover` trả `503 FILE_STORAGE_UNAVAILABLE`, danh sách quiz vẫn hiện nhưng không có ảnh bìa.

### 1.1b Cloudflare R2: ảnh bìa quiz

Làm như [production.md mục 1.1b](production.md) ([ADR-0012](adr/0012-luu-tru-tep-r2-va-supabase.md)) với bucket `aquora-staging` và một khoá API riêng chỉ cho bucket này. Ảnh bìa đã lưu trong bucket `quiz-covers` của Supabase staging không tự chuyển sang; chuyển kho **theo đúng thứ tự**: (1) `rclone copy` toàn bộ bucket `quiz-covers` của Supabase sang R2 (khoá đích `quiz-covers/<đường dẫn cũ>`), (2) chỉ khi chép xong mới đặt bốn biến `R2_*` trên Render và khởi động lại API, (3) kiểm tra ảnh hiện đúng rồi mới xoá bucket `quiz-covers` trên Supabase. API chỉ thay và xoá ảnh ở kho đang chọn, nên tệp còn ở Supabase sau khi đã đổi sang R2 là tệp mồ côi, không ai xoá. Staging chỉ có dữ liệu thử nên cũng có thể bỏ qua bước chép và tải lại ảnh bìa.

### 1.2 Image đầu tiên

Merge PR thêm workflow này (hoặc chạy **Actions → deploy-staging → Run workflow**, xem "Chạy tay" ở mục 1.5). Khi chưa cấu hình gì, workflow chỉ build và đẩy image `ghcr.io/namdin05/aquora-api:<commit>`, bỏ qua migrate và deploy.

### 1.3 Render

1. Tạo **Personal access token (classic)** trên GitHub, chỉ quyền `read:packages`. Trên Render: **Settings → Registry Credentials → Add**, registry GitHub, username GitHub, dán token.
2. **New → Web Service → Existing Image**: `ghcr.io/namdin05/aquora-api:<commit ở 1.2>`, chọn credential vừa tạo.
3. Vùng **Singapore**; **Instance Type: Free** (Render hay chọn sẵn Starter, kiểm tra lại). Gói Free tự ngủ sau 15 phút, lần gọi đầu chờ khoảng một phút. Workflow `health-check` đặt lịch 5 phút (mục 1.5) nhưng GitHub thực tế chỉ chạy vài lần mỗi ngày nên API vẫn ngủ (mục 5); web tự thử lại khi tải tài khoản. Ngày load test và buổi thử nâng lên gói trả phí thấp nhất để chắc chắn không ngủ.
4. **Health Check Path:** `/api/v1/health`. **Auto-Deploy:** tắt (workflow gọi Deploy Hook).
5. **Environment:**

   | Biến                                                                                                       | Giá trị                                                                                                                                                                                                                                                    |
   | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | `NODE_ENV`                                                                                                 | `production`                                                                                                                                                                                                                                               |
   | `WEB_ORIGIN`                                                                                               | địa chỉ web staging, rồi địa chỉ trang quản trị staging, cách nhau bằng dấu phẩy. Địa chỉ đầu tiên phải là web: API dùng nó cho liên kết trong email                                                                                                       |
   | `DATABASE_URL`                                                                                             | Transaction pooler (cổng 6543) của staging                                                                                                                                                                                                                 |
   | `SUPABASE_URL`                                                                                             | `https://<ref>.supabase.co` của staging                                                                                                                                                                                                                    |
   | `SUPABASE_SECRET_KEY`                                                                                      | khoá `sb_secret_…` của staging                                                                                                                                                                                                                             |
   | `SUPABASE_JWKS_URL`                                                                                        | `https://<ref>.supabase.co/auth/v1/.well-known/jwks.json`                                                                                                                                                                                                  |
   | `REDIS_URL`                                                                                                | Internal URL của Render Key Value (mục 1.3b)                                                                                                                                                                                                               |
   | `TRUST_PROXY`                                                                                              | `1` (lấy IP thật sau proxy của Render để giới hạn tần suất; bắt buộc, thiếu thì API không khởi động)                                                                                                                                                       |
   | `TRUSTED_EDGE`, `EDGE_SECRET`                                                                              | để trống tới khi bật Cloudflare cho API staging (F84); khi bật, đặt như production ([production.md](production.md) mục 1.2b), giá trị bí mật riêng của staging                                                                                             |
   | `SENTRY_DSN`                                                                                               | DSN dự án `aquora-api` trên Sentry (bỏ trống thì tắt)                                                                                                                                                                                                      |
   | `SENTRY_ENVIRONMENT`                                                                                       | `staging`                                                                                                                                                                                                                                                  |
   | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`                                   | khoá R2 của bucket `aquora-staging` (mục 1.1b); bỏ trống cả bốn thì ảnh bìa dùng bucket `quiz-covers` của Supabase                                                                                                                                         |
   | `GEMINI_API_KEY`                                                                                           | để trống từ 29/11/2026. Quyết định 05/12/2026 đưa AI kiểm duyệt trở lại v1.0: đặt khoá của nhà cung cấp được chọn ở ADR-0010 (cùng `QUIZ_MODERATION_PROVIDER=gemini`) trước buổi thử 14–16/12; staging chỉ có dữ liệu mẫu nên gói miễn phí được (ADR-0007) |
   | `ESSAY_AI_MODEL`                                                                                           | chỉ dùng khi có `GEMINI_API_KEY`: `gemini-3.5-flash-lite` (bỏ trống thì dùng `gemini-4-hydrogen`, hay báo 503 ở gói miễn phí)                                                                                                                              |
   | `QUIZ_MODERATION_PROVIDER`, `QUIZ_MODERATION_MODEL`, `QUIZ_MODERATION_BASE_URL`, `QUIZ_MODERATION_API_KEY` | để trống tới khi SCRUM-274 chốt nhà cung cấp và mô hình (ADR-0010); để trống thì mọi quiz bật Công khai chờ duyệt tay. Ý nghĩa từng biến ở `apps/api/.env.example`                                                                                         |

   Không đặt `AUTH_DEV_BYPASS` (API từ chối khởi động nếu bật ở production). `PORT` do Render tự đặt.

6. Chép **Deploy Hook** ở **Settings → Deploy Hook**.

### 1.3b Render Key Value (Redis, ADR-0008)

1. **New → Key Value**: tên `aquora-redis-staging`, vùng **Singapore** (cùng API), gói Free để thử (Render đòi gắn thẻ thanh toán trước khi tạo Key Value, kể cả gói Free; chưa gắn thẻ thì bỏ qua mục này, API chạy không Redis), gói trả phí thấp nhất khi đo tải và dùng thật. **Maxmemory policy:** `allkeys-lru` (chỉ chứa cache và bộ đếm, mất cũng không sao).
2. Chép **Internal Key Value URL** (`redis://red-…:6379`, chỉ dịch vụ trong cùng tài khoản Render nối được) vào biến `REDIS_URL` của dịch vụ API, deploy lại.
3. Kiểm tra: log API không có dòng "Redis lỗi"; mở một phiên live thử, trong Key Value → **Shell** chạy `KEYS live:session:*` thấy khoá của phiên.
4. Bỏ `REDIS_URL` là API quay về chạy không Redis (một instance), không cần đổi code.

### 1.4 Vercel

1. **Add New → Project**, import repo `namdin05/Aquora`.
2. **Root Directory:** `apps/web`; Framework: Next.js; Node 24. Vercel tự cài gói từ gốc workspace pnpm.
3. **Environment Variables** (Production và Preview):

   | Biến                                          | Giá trị                                                         |
   | --------------------------------------------- | --------------------------------------------------------------- |
   | `NEXT_PUBLIC_API_URL`                         | địa chỉ API trên Render, thêm `/api/v1`                         |
   | `NEXT_PUBLIC_SUPABASE_URL`                    | `https://<ref>.supabase.co` của staging                         |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`        | khoá `sb_publishable_…` của staging                             |
   | `NEXT_PUBLIC_AUTH_DEV_BYPASS`                 | `false` (không bật ở staging)                                   |
   | `NEXT_PUBLIC_TURNSTILE_SITE_KEY`              | Site Key Turnstile (runbook mục 8.2)                            |
   | `NEXT_PUBLIC_SENTRY_DSN`                      | DSN dự án `aquora-web` trên Sentry                              |
   | `NEXT_PUBLIC_SENTRY_ENVIRONMENT`              | `staging`                                                       |
   | `NEXT_PUBLIC_PAPER_EXAMS`                     | để trống như bản v1.0; đặt `on` khi cần thử bài kiểm tra giấy   |
   | `NEXT_PUBLIC_GAMES`, `NEXT_PUBLIC_EXAM_ROOMS` | để trống như bản v1.0; đặt `on` khi cần thử Trò chơi, Phòng thi |

4. Production branch: `main`. Sau khi có địa chỉ, cập nhật `WEB_ORIGIN` trên Render và Redirect URLs của Supabase (1.1 bước 4).

### 1.4b Vercel: trang quản trị Aquora

Trang quản trị Aquora (`apps/admin`, chỉ Quản trị nền tảng) là project Vercel thứ hai, cùng repo, có trang đăng nhập riêng. Web không liên kết hay chuyển hướng sang đây nên project web không cần biết địa chỉ này; Quản trị tổ chức vẫn làm việc ở web.

1. **Add New → Project**, import lại repo `namdin05/Aquora`, tên ví dụ `aquora-admin-dev`.
2. **Root Directory:** `apps/admin`; Framework: Next.js; Node 24.
3. **Environment Variables** (Production và Preview): `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_AUTH_DEV_BYPASS`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_ENVIRONMENT` giống web (mục 1.4), thêm `NEXT_PUBLIC_WEB_URL` là địa chỉ web staging (nút "Mở Aquora", quên mật khẩu, điều khoản trỏ về web).
4. Production branch: `main`. Sau khi có địa chỉ:
   - Render: thêm địa chỉ này vào sau địa chỉ web trong `WEB_ORIGIN` (mục 1.3).
   - Supabase: thêm `https://<địa chỉ trang quản trị>/**` vào Redirect URLs.
   - Cloudflare Turnstile: thêm hostname trang quản trị vào widget (runbook mục 8.2).

### 1.5 GitHub

**Settings → Environments → New environment `staging`:**

- **Deployment branches and tags:** chọn **Selected branches and tags**, chỉ thêm nhánh `main`. Lần chạy từ nhánh khác dùng YAML của nhánh đó, có thể đã bỏ bước kiểm ở dưới, nên chỉ giới hạn này mới chặn được secret của staging lọt sang nhánh chưa review. Luồng tự động vẫn chạy vì `workflow_run` luôn chạy trên `main`.

| Loại     | Tên                      | Giá trị                                                                                                                |
| -------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Secret   | `STAGING_DIRECT_URL`     | Session pooler (cổng 5432) của staging                                                                                 |
| Secret   | `RENDER_DEPLOY_HOOK_URL` | Deploy Hook ở 1.3                                                                                                      |
| Variable | `STAGING_API_URL`        | địa chỉ API trên Render, không có `/` ở cuối                                                                           |
| Variable | `STAGING_WEB_URL`        | địa chỉ web staging (`https://aquora-dev.vercel.app`), không bắt buộc: smoke sau deploy dùng để kiểm CORS và trang web |

Chạy lại **Actions → deploy-staging → Run workflow**: lần này workflow migrate, deploy, chờ `/api/v1/health` báo `"database":"up"` rồi chạy smoke chỉ đọc (`tools/scripts/smoke-after-deploy.mjs`, `docs/testing/ci-cd.md` mục 3). Smoke lỗi thì job đỏ, kết quả từng kiểm tra ở tóm tắt của lần chạy.

**Chạy tay** (**Actions → deploy-staging → Run workflow**): để **Use workflow from** là `main`. Ô `sha` nhận mã commit đầy đủ, mã rút gọn hoặc tag của một commit **đã merge vào `main`**; để trống thì deploy đầu `main`. Bước đầu tiên của job, "Commit phải nằm trên main" (`tools/scripts/check-commit-on-main.sh`, dùng chung với `deploy-production`), chạy trước mọi bước build, migrate, deploy và làm job đỏ khi:

- chọn nhánh khác `main` ở **Use workflow from**: "Chạy tay phải chọn 'Use workflow from' là main…";
- ô `sha` là commit không nằm trên `main` (nhánh chưa merge, PR đang mở): "Commit <SHA> không nằm trên main. Chỉ deploy code đã merge vào main.";
- ô `sha` không phải commit có trong repo: "Không tìm thấy commit hoặc tag…".

Muốn thử nhánh chưa merge trên hạ tầng thật thì dùng bản xem trước của Vercel ở PR, hoặc Docker local (`docs/docker.md`), không dùng staging. Test của bước kiểm: `bash tools/scripts/check-commit-on-main.test.sh`, chạy trong CI ở workflow `actionlint`.

`STAGING_API_URL` phải là **Variable**, không phải Secret: workflow đọc `vars.STAGING_API_URL`, đặt nhầm thành Secret thì bước deploy bị bỏ qua mà không báo đỏ.

**Settings → Secrets and variables → Actions → Variables** (cấp repo): `HEALTH_CHECK_URLS` = địa chỉ API staging. Workflow `health-check` gọi `/api/v1/health` mỗi 5 phút, báo đỏ khi API không lên, đồng thời giữ dịch vụ Render gói Free không ngủ (750 giờ miễn phí mỗi tháng đủ cho một dịch vụ chạy liên tục). Nhiều địa chỉ cách nhau bằng dấu cách.

## 2. Hằng ngày

- Merge vào `main` → CI xanh → `deploy-staging` deploy API; Vercel deploy web. Theo dõi ở tab **Actions** và trang Vercel.
- Sau deploy, `deploy-staging` tự chạy smoke chỉ đọc (health, route mở, 401 khi chưa đăng nhập, CORS, trang web). Chạy tay: `API_URL=<API> WEB_URL=<web> node tools/scripts/smoke-after-deploy.mjs`.
- Lỗi thấy trên staging (log Render, log Supabase): tạo Bug nhãn `staging` theo `docs/bug-workflow.md`.

## 3. Quay lại bản ổn định

| Phần     | Cách làm                                                                                                                                                                                             |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API      | **Actions → deploy-staging → Run workflow** (Use workflow from: `main`), nhập mã commit ổn định trên `main`: dùng lại image có sẵn, không build. Hoặc nút **Rollback** của deploy trước trên Render. |
| Web      | Vercel → **Deployments** → bản ổn định → **Instant Rollback**.                                                                                                                                       |
| Database | Migration chỉ đi tiến: sửa schema bằng một migration mới (cách rollback ghi trong PR có migration). Mất dữ liệu thì khôi phục bản sao lưu (SCRUM-56).                                                |

Quay API về commit cũ không đụng database: commit cũ không có migration mới hơn nên bước migrate không đổi gì. Commit cũ cần schema cũ thì phải viết migration hoàn tác trước.

## 4. Giới hạn hiện tại

- `NEXT_PUBLIC_API_URL` trên Vercel phải có tiền tố `/api/v1` (ví dụ `https://aquora-api-staging.onrender.com/api/v1`), giống `apps/web/.env.example`.
- Email kích hoạt do Supabase Auth gửi (mẫu "Invite user"); chưa có SMTP riêng thì email không tới người ngoài tổ chức Supabase (xem "Hiện trạng").
- Render gói free tự ngủ; đo tải và buổi thử phải dùng gói không ngủ.
- Gemini gói miễn phí (Unpaid Services): Google được dùng nội dung gửi đi để cải thiện sản phẩm, nên chỉ thử bằng quiz và ảnh bài mẫu, không đưa bài làm thật lên staging. Hạn mức lượt gọi mỗi phút thấp: chấm nhiều câu cùng lúc có thể gặp lỗi 429, API thử lại 2 lần rồi chuyển câu sang "Cần chấm tay".

## 5. Xử lý sự cố

### Đăng nhập xong báo "Không tải được tài khoản", Console ghi lỗi CORS ở `/me`

Trình duyệt báo `GET …/api/v1/me` bị chặn CORS, preflight không có `Access-Control-Allow-Origin`, không thấy mã HTTP (`net::ERR_FAILED`). Có hai nguyên nhân cho cùng dấu hiệu này:

1. **API đang ngủ, đang khởi động lại hoặc không chạy.** Proxy của Render trả trang lỗi hay để yêu cầu treo; trang đó không có header CORS nên trình duyệt báo thành lỗi CORS. Đây là nguyên nhân của lỗi ngày 30/11/2026: lượt `health-check` lúc 18:58–19:04 (giờ Việt Nam) gọi `/api/v1/health` 5 lần đều không phản hồi, hôm đó không có lần deploy nào; lượt kế tiếp (07:56 ngày 01/12) báo ổn. Ngày 02/12 lần gọi preflight đầu treo hơn 60 giây, lần sau trả `204` đúng origin.
2. **Địa chỉ web không có trong `WEB_ORIGIN`** (ví dụ sau khi đổi tên miền Vercel). API vẫn trả `204` cho preflight nhưng không có `Access-Control-Allow-Origin`.

Phân biệt: gọi `GET <API>/api/v1/health`. Treo hay lỗi 5xx là trường hợp 1; trả `"status":"ok"` ngay thì thử preflight:

```bash
curl -si -X OPTIONS <API>/api/v1/me -H 'Origin: https://aquora-dev.vercel.app' -H 'Access-Control-Request-Method: GET' -H 'Access-Control-Request-Headers: authorization'
```

Có `access-control-allow-origin` đúng địa chỉ web là cấu hình đúng; thiếu là trường hợp 2.

Web đã tự xử lý trường hợp 1: lỗi mạng hay 502, 503, 504 khi tải `/me` thì thử lại tới khoảng 75 giây, giãn dần, và báo "Máy chủ đang khởi động, đang thử lại…" (`libs/shared/web-core/src/session.ts`). Quá thời gian đó thì báo máy chủ chưa phản hồi.

Việc của chủ dự án (agent không tự đổi cấu hình Render, Vercel):

- Đổi hay thêm tên miền web trên Vercel thì cập nhật `WEB_ORIGIN` trên Render cùng lúc (mục 1.3, 1.4 bước 4), rồi thử lệnh `curl` ở trên.
- Lịch cron của GitHub không giữ được API thức: từ 22/11 đến 02/12 workflow `health-check` chỉ chạy 27 lần (vài lần mỗi ngày, có khi cách nhau hơn 10 giờ) dù đặt 5 phút. Muốn API không ngủ thì nâng Render lên gói trả phí thấp nhất, ít nhất trong ngày kiểm thử, đo tải và buổi thử; hoặc dùng dịch vụ gọi định kỳ bên ngoài GitHub.
- API không phản hồi nhiều phút liền (lâu hơn một lần khởi động): xem **Events** và **Logs** của dịch vụ trên Render quanh thời điểm đó, và mục dùng giờ miễn phí của workspace (gói Free có hạn giờ chạy mỗi tháng, hết thì Render dừng dịch vụ tới đầu tháng sau).
