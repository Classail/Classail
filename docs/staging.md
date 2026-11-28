# Môi trường staging

Staging chạy bản mới nhất của `main` trên hạ tầng thật để kiểm thử e2e, đo tải, thử mất mạng và cho buổi thử với người dùng (BRD: ASM-05, RISK-07, NFR-08). Không dùng database dev dùng chung và không chứa dữ liệu thật. Bản đã chạy ổn ở đây mới được phát hành lên production ([production.md](production.md)).

| Phần                     | Chạy ở                                                            | Deploy                                                                                      |
| ------------------------ | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| API (NestJS + Socket.IO) | Render, Web Service từ image Docker, vùng Singapore               | Workflow `deploy-staging` sau khi CI của `main` xanh: build image, migrate, gọi Deploy Hook |
| Web (Next.js)            | Vercel, thư mục gốc `apps/web`                                    | Vercel tự deploy khi `main` đổi; mỗi PR có bản xem trước                                    |
| Database và Auth         | Dự án Supabase riêng `aquora-staging`, vùng ap-southeast-1        | Migration do workflow chạy (`prisma migrate deploy`); seed chạy tay khi cần                 |
| Image API                | GitHub Container Registry, `ghcr.io/namdin05/aquora-api:<commit>` | Mỗi commit trên `main` một image, dùng lại khi quay về bản cũ                               |

API phải chạy ở nơi giữ được kết nối lâu (ADR-0003 mục 6), nên không dùng serverless. Image build từ [`docker/api.Dockerfile`](../docker/api.Dockerfile): target `api:prune` của Nx đóng gói `dist` cùng đúng các gói production khai báo trong `apps/api/package.json`.

## 1. Dựng lần đầu (chủ dự án, làm một lần)

Thứ tự quan trọng vì mỗi bước cần địa chỉ của bước trước.

### 1.1 Supabase

1. Tạo dự án `aquora-staging`, vùng **Southeast Asia (Singapore)**, gói free.
2. Làm các bước cấu hình như dự án dev ở `docs/backend/supabase.md` (tắt Data API cho schema `public`, lấy chuỗi kết nối, khoá, JWKS URL).
3. Áp migration và seed từ máy, trỏ thẳng vào staging bằng biến môi trường (không sửa `apps/api/.env` của dev):

   ```bash
   cd apps/api
   DIRECT_URL='<chuỗi Session pooler 5432 của staging>' pnpm exec prisma migrate deploy
   DIRECT_URL='<chuỗi Session pooler 5432 của staging>' pnpm exec prisma db seed
   ```

4. **Authentication → URL Configuration** (sau khi có địa chỉ Vercel ở 1.4): Site URL là địa chỉ web staging, thêm `https://<địa chỉ web staging>/**` vào Redirect URLs.
5. Email của Supabase Auth gói free chỉ gửi được vài email mỗi giờ. Buổi thử dùng tài khoản tạo sẵn bằng seed; cần gửi nhiều thì cấu hình SMTP riêng ở **Authentication → Emails → SMTP Settings**.

### 1.2 Image đầu tiên

Merge PR thêm workflow này (hoặc chạy **Actions → deploy-staging → Run workflow**). Khi chưa cấu hình gì, workflow chỉ build và đẩy image `ghcr.io/namdin05/aquora-api:<commit>`, bỏ qua migrate và deploy.

### 1.3 Render

1. Tạo **Personal access token (classic)** trên GitHub, chỉ quyền `read:packages`. Trên Render: **Settings → Registry Credentials → Add**, registry GitHub, username GitHub, dán token.
2. **New → Web Service → Existing Image**: `ghcr.io/namdin05/aquora-api:<commit ở 1.2>`, chọn credential vừa tạo.
3. Vùng **Singapore**; gói Free (tự ngủ sau 15 phút, lần gọi đầu chờ khoảng một phút). Ngày load test và buổi thử nâng lên gói trả phí thấp nhất để không ngủ.
4. **Health Check Path:** `/api/v1/health`. **Auto-Deploy:** tắt (workflow gọi Deploy Hook).
5. **Environment:**

   | Biến                  | Giá trị                                                                 |
   | --------------------- | ----------------------------------------------------------------------- |
   | `NODE_ENV`            | `production`                                                            |
   | `WEB_ORIGIN`          | địa chỉ web staging trên Vercel (nhiều địa chỉ cách nhau bằng dấu phẩy) |
   | `DATABASE_URL`        | Transaction pooler (cổng 6543) của staging                              |
   | `SUPABASE_URL`        | `https://<ref>.supabase.co` của staging                                 |
   | `SUPABASE_SECRET_KEY` | khoá `sb_secret_…` của staging                                          |
   | `SUPABASE_JWKS_URL`   | `https://<ref>.supabase.co/auth/v1/.well-known/jwks.json`               |
   | `REDIS_URL`           | Internal URL của Render Key Value (mục 1.3b)                            |
   | `TRUST_PROXY`         | `1` (lấy IP thật sau proxy của Render để giới hạn tần suất)             |
   | `SENTRY_DSN`          | DSN dự án `aquora-api` trên Sentry (bỏ trống thì tắt)                   |
   | `SENTRY_ENVIRONMENT`  | `staging`                                                               |

   Không đặt `AUTH_DEV_BYPASS` (API từ chối khởi động nếu bật ở production). `PORT` do Render tự đặt.

6. Chép **Deploy Hook** ở **Settings → Deploy Hook**.

### 1.3b Render Key Value (Redis, ADR-0008)

1. **New → Key Value**: tên `aquora-redis-staging`, vùng **Singapore** (cùng API), gói Free để thử, gói trả phí thấp nhất khi đo tải và dùng thật. **Maxmemory policy:** `allkeys-lru` (chỉ chứa cache và bộ đếm, mất cũng không sao).
2. Chép **Internal Key Value URL** (`redis://red-…:6379`, chỉ dịch vụ trong cùng tài khoản Render nối được) vào biến `REDIS_URL` của dịch vụ API, deploy lại.
3. Kiểm tra: log API không có dòng "Redis lỗi"; mở một phiên live thử, trong Key Value → **Shell** chạy `KEYS live:session:*` thấy khoá của phiên.
4. Bỏ `REDIS_URL` là API quay về chạy không Redis (một instance), không cần đổi code.

### 1.4 Vercel

1. **Add New → Project**, import repo `namdin05/Aquora`.
2. **Root Directory:** `apps/web`; Framework: Next.js; Node 24. Vercel tự cài gói từ gốc workspace pnpm.
3. **Environment Variables** (Production và Preview):

   | Biến                                   | Giá trị                                 |
   | -------------------------------------- | --------------------------------------- |
   | `NEXT_PUBLIC_API_URL`                  | địa chỉ API trên Render, thêm `/api/v1` |
   | `NEXT_PUBLIC_SUPABASE_URL`             | `https://<ref>.supabase.co` của staging |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | khoá `sb_publishable_…` của staging     |
   | `NEXT_PUBLIC_AUTH_DEV_BYPASS`          | `false` (không bật ở staging)           |
   | `NEXT_PUBLIC_TURNSTILE_SITE_KEY`       | Site Key Turnstile (runbook mục 8.2)    |
   | `NEXT_PUBLIC_SENTRY_DSN`               | DSN dự án `aquora-web` trên Sentry      |
   | `NEXT_PUBLIC_SENTRY_ENVIRONMENT`       | `staging`                               |

4. Production branch: `main`. Sau khi có địa chỉ, cập nhật `WEB_ORIGIN` trên Render và Redirect URLs của Supabase (1.1 bước 4).

### 1.5 GitHub

**Settings → Environments → New environment `staging`:**

| Loại     | Tên                      | Giá trị                                      |
| -------- | ------------------------ | -------------------------------------------- |
| Secret   | `STAGING_DIRECT_URL`     | Session pooler (cổng 5432) của staging       |
| Secret   | `RENDER_DEPLOY_HOOK_URL` | Deploy Hook ở 1.3                            |
| Variable | `STAGING_API_URL`        | địa chỉ API trên Render, không có `/` ở cuối |

Chạy lại **Actions → deploy-staging → Run workflow**: lần này workflow migrate, deploy và chờ `/api/v1/health` báo `"database":"up"`.

## 2. Hằng ngày

- Merge vào `main` → CI xanh → `deploy-staging` deploy API; Vercel deploy web. Theo dõi ở tab **Actions** và trang Vercel.
- Sau deploy, kiểm tra nhanh: `GET <API>/api/v1/health`, Swagger ở `<API>/api/docs`, web mở được.
- Lỗi thấy trên staging (log Render, log Supabase): tạo Bug nhãn `staging` theo `docs/bug-workflow.md`.

## 3. Quay lại bản ổn định

| Phần     | Cách làm                                                                                                                                                                 |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| API      | **Actions → deploy-staging → Run workflow**, nhập mã commit ổn định trên `main`: dùng lại image có sẵn, không build. Hoặc nút **Rollback** của deploy trước trên Render. |
| Web      | Vercel → **Deployments** → bản ổn định → **Instant Rollback**.                                                                                                           |
| Database | Migration chỉ đi tiến: sửa schema bằng một migration mới (cách rollback ghi trong PR có migration). Mất dữ liệu thì khôi phục bản sao lưu (SCRUM-56).                    |

Quay API về commit cũ không đụng database: commit cũ không có migration mới hơn nên bước migrate không đổi gì. Commit cũ cần schema cũ thì phải viết migration hoàn tác trước.

## 4. Giới hạn hiện tại

- `NEXT_PUBLIC_API_URL` trên Vercel phải có tiền tố `/api/v1` (ví dụ `https://aquora-api-staging.onrender.com/api/v1`), giống `apps/web/.env.example`.
- Email kích hoạt do Supabase Auth gửi (mẫu "Invite user"); cấu hình SMTP riêng, mẫu tiếng Việt và Redirect URLs trên trang Supabase theo `docs/operations/email.md`.
- Render gói free tự ngủ; đo tải và buổi thử phải dùng gói không ngủ.
