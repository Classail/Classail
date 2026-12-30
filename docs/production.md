# Môi trường production

Production là nơi giảng viên và sinh viên HCMUS dùng thật (pilot, bản phát hành v1.0 ngày 25/12/2026). Chạy **cùng code** với staging nhưng hạ tầng, database và khoá tách riêng, và chỉ nhận bản đã chạy ổn trên staging. Ba database và quy tắc của từng database: [backend/databases.md](backend/databases.md).

| Phần                     | Chạy ở                                                                   | Deploy                                                                                      |
| ------------------------ | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| API (NestJS + Socket.IO) | Render, Web Service riêng từ image Docker, vùng Singapore, gói không ngủ | Workflow `deploy-production` khi gắn tag `v*.*.*` hoặc bấm tay, có bước duyệt               |
| Redis                    | Render Key Value riêng, cùng vùng                                        | Không cần deploy                                                                            |
| Web (Next.js)            | Vercel, project riêng `classail-web-prod`, thư mục gốc `apps/web`        | Vercel build nhánh `release`; nhánh này chỉ workflow ghi, luôn là commit đang chạy          |
| Trang quản trị (Next.js) | Vercel, project riêng `classail-admin-prod`, thư mục gốc `apps/admin`    | Như web: build nhánh `release`                                                              |
| Database và Auth         | Dự án Supabase riêng `classail-prod`, vùng ap-southeast-1, gói Pro       | Migration do workflow chạy sau khi được duyệt (`prisma migrate deploy`); **không seed**     |
| Image API                | Dùng lại image của staging, `ghcr.io/classail/classail-api:<commit>`     | Không build lại; gửi Render theo digest, chỉ nhận image `deploy-staging` build từ `main`    |
| Tên miền, DNS            | `classail.live` trên Cloudflare gói Free; chỉ `api.` đi qua proxy        | Không cần deploy; bản ghi và quy tắc ở [operations/cloudflare.md](operations/cloudflare.md) |

## Khác staging ở đâu

|                         | Staging                                                                                                       | Production                                                            |
| ----------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Khi nào cập nhật        | Tự động sau mỗi lần merge vào `main`                                                                          | Khi chủ dự án gắn tag hoặc bấm Run workflow, rồi bấm Approve          |
| Dữ liệu                 | Seed HCMUS và dữ liệu thử                                                                                     | Chỉ dữ liệu thật, không seed, không tạo dữ liệu giả                   |
| Đăng nhập nhanh, bypass | Có thể bật `NEXT_PUBLIC_DEV_LOGIN_PASSWORD`                                                                   | Không bao giờ đặt `NEXT_PUBLIC_DEV_LOGIN_PASSWORD`, `AUTH_DEV_BYPASS` |
| Gói dịch vụ             | Render Free (ngủ sau 15 phút); Supabase hiện Free, dự kiến nâng tổ chức lên Pro để có backup hằng ngày 7 ngày | Không ngủ; Supabase Pro có sao lưu hằng ngày                          |
| Thiếu cấu hình          | Workflow bỏ qua bước đó                                                                                       | Workflow đỏ                                                           |
| Ai có khoá              | Nhóm dự án                                                                                                    | Chỉ người trực (data-policy.md mục 5)                                 |

## 1. Dựng lần đầu (chủ dự án, làm một lần)

Làm sau khi staging đã chạy ([staging.md](staging.md) mục 1), vì production dùng lại image do `deploy-staging` build. Thứ tự giống staging: Supabase, Render, Vercel, GitHub. Không gửi khoá hay chuỗi kết nối qua chat; dán thẳng vào dashboard của từng dịch vụ.

### 1.1 Supabase

1. Gói free cho tối đa hai dự án đang chạy (dev và staging đã dùng hết). Nâng tổ chức Supabase lên **Pro**, hoặc tạo tổ chức riêng có gói Pro cho production. Gói Pro không tự tạm dừng dự án và có sao lưu hằng ngày (NFR-06).
2. Tạo dự án `classail-prod`, vùng **Southeast Asia (Singapore)**, mật khẩu database mạnh và chỉ người trực giữ.
3. Cấu hình như dự án dev ở [backend/supabase.md](backend/supabase.md): tắt Data API cho schema `public`, lấy chuỗi kết nối, khoá, JWKS URL. **Không chạy seed**; migration do workflow chạy lần phát hành đầu (mục 1.6).

   Chuỗi kết nối cho GitHub Actions và Render lấy ở **Connect → Session pooler** (cổng 5432, host `…pooler.supabase.com`, user `postgres.<ref>`) và **Transaction pooler** (cổng 6543), không dùng **Direct connection** (`db.<ref>.supabase.co`). Direct connection chỉ có địa chỉ IPv6, kể cả ở gói Pro khi chưa mua add-on IPv4; máy GitHub Actions và Render chỉ có IPv4 nên báo `P1001: Can't reach database server` (đã gặp khi dựng staging, [staging.md](staging.md) mục 1.1).

4. **Authentication → URL Configuration** (sau khi có địa chỉ web ở 1.4): Site URL là địa chỉ web production, thêm `https://<địa chỉ web production>/**` vào Redirect URLs. Không thêm địa chỉ của staging hay localhost.
5. **Authentication → Emails → SMTP Settings**: bắt buộc dùng SMTP riêng (gói mặc định chỉ gửi vài email mỗi giờ), mẫu email tiếng Việt theo [operations/email.md](operations/email.md).
6. **Authentication → Attack Protection**: bật CAPTCHA Turnstile theo [runbook mục 8.2](operations/runbook.md), dùng widget riêng có hostname của production.
7. **Database → Backups**: xem bản sao lưu hằng ngày đã chạy; thử khôi phục một lần theo SCRUM-217 trước khi có dữ liệu thật.
8. **Storage → New bucket**: tên `paper-sheets`, **tắt Public bucket**, giới hạn kích thước tệp 5 MB, MIME `image/jpeg`. Ảnh phiếu trắc nghiệm và tự luận lưu ở đây ([backend/paper-exams.md](backend/paper-exams.md) mục 5); chưa có bucket thì gửi ảnh trang phiếu trả `503 FILE_STORAGE_UNAVAILABLE`.
9. **Storage → New bucket**: tên `quiz-covers`, **tắt Public bucket**, giới hạn kích thước tệp 2 MB, MIME `image/webp` (API đã đổi mọi ảnh sang WebP trước khi lưu). Ảnh bìa quiz lưu ở đây, web nhận URL ký có hạn 1 giờ (BRD v1.0 RB-101, [backend/rest-api.md](backend/rest-api.md) mục Quizzes); chưa có bucket thì `PUT /quizzes/{id}/cover` trả `503 FILE_STORAGE_UNAVAILABLE`, danh sách quiz vẫn hiện nhưng không có ảnh bìa.
10. **Storage → New bucket** thứ hai: tên `avatars`, cùng cài đặt như `quiz-covers` (tắt Public bucket, 2 MB, MIME `image/webp`), cho ảnh đại diện (BRD v1.0 RB-151). Chưa có bucket thì `PUT /me/avatar/image` trả `503 FILE_STORAGE_UNAVAILABLE`, ảnh Google không chép được và mọi nơi hiện chữ cái đầu của tên.
11. **Storage → New bucket** thứ ba: tên `question-images`, cùng cài đặt như `quiz-covers` (tắt Public bucket, 2 MB, MIME `image/webp`), cho ảnh trong câu hỏi (BRD v1.0 RB-155); web nhận URL ký còn hạn 2 đến 4 giờ. Chưa có bucket thì `POST /quizzes/{id}/images` trả `503 FILE_STORAGE_UNAVAILABLE`, câu hỏi vẫn soạn và làm được bằng chữ.

### 1.1b Cloudflare R2: ảnh bìa quiz, ảnh đại diện, ảnh câu hỏi

Classail dùng song song hai kho tệp ([ADR-0012](adr/0012-luu-tru-tep-r2-va-supabase.md), F88, SCRUM-343): **R2** cho tệp được tải nhiều lần, hiện là ảnh bìa quiz, ảnh đại diện và ảnh câu hỏi (R2 không tính phí băng thông tải xuống); **Supabase Storage** cho tệp nhỏ, ít khi tải, và ảnh phiếu `paper-sheets` (có MSSV, giữ ở Supabase theo [data-policy.md](operations/data-policy.md)).

1. Cloudflare → **R2 Object Storage**: bật R2 (Cloudflare yêu cầu thêm phương thức thanh toán, gói miễn phí vẫn áp dụng). Kiểm hạn mức miễn phí trên trang giá chính thức của R2.
2. **Create bucket** `classail-prod`, **Location: Automatic** với gợi ý **Asia-Pacific (APAC)**. Không bật Public access, không gắn tên miền công khai: web chỉ nhận URL ký có hạn (RB-101).
3. **Manage API tokens → Create API token**: quyền **Object Read & Write**, chỉ áp cho bucket `classail-prod`, không đặt hạn. Chép **Access Key ID** và **Secret Access Key** (chỉ hiện một lần) vào Render (mục 1.2); **Account ID** ở trang tổng quan R2.
4. Dựng mới từ đầu thì không cần bucket `quiz-covers`, `avatars`, `question-images` trên Supabase khi đã đặt biến R2 (bước 9, 10, 11 mục 1.1 bỏ qua được); API tự ghi vào ba tiền tố cùng tên trong bucket R2.
5. **Đang có ảnh trong bucket `quiz-covers`, `avatars`, `question-images` của Supabase thì chuyển kho đúng thứ tự sau** (viết cho `quiz-covers`, làm y hệt với `avatars`, `question-images`), vì API chỉ đọc, thay và xoá ảnh ở kho đang chọn (`R2_*` có thì R2, không thì Supabase), không tự chép giữa hai kho:
   1. Chép toàn bộ tệp sang R2 trước: `rclone copy` từ S3 của Supabase Storage (bucket `quiz-covers`) sang bucket R2, khoá đích `quiz-covers/<đường dẫn cũ>`; chạy lại `rclone copy` lần nữa ngay trước khi đổi biến để lấy ảnh vừa tải lên trong lúc chép.
   2. Chỉ khi đã chép xong mới đặt bốn biến `R2_*` trên Render (mục 1.2) và khởi động lại API. Từ lúc này mọi ảnh mới, thay ảnh và xoá ảnh đều ở R2.
   3. Sau khi kiểm tra ảnh bìa hiện đúng, mới xoá bucket `quiz-covers` trên Supabase. Tệp còn lại ở Supabase sau khi đã đổi sang R2 là **tệp mồ côi**: thay ảnh hay xoá quiz chỉ xoá bản ở R2, bản ở Supabase không ai xoá và vẫn tính dung lượng.

   Làm ngược thứ tự (đặt biến trước, chép sau) thì ảnh cũ không hiện cho tới khi chép xong, và ảnh bị thay hay xoá trong khoảng đó vẫn còn bản ở Supabase, thành tệp mồ côi.

6. Bản sao lưu hằng ngày của Supabase chỉ chứa database, không có tệp ở R2; R2 cũng không tự sao lưu: ảnh bìa xoá nhầm không khôi phục được nếu không sao lưu riêng bucket R2 (ví dụ `rclone sync` theo lịch về nơi khác). Ghi giới hạn này và cách sao lưu R2 trong biên bản sao lưu, khôi phục ([runbook.md](operations/runbook.md) mục 6, ADR-0012).

### 1.2 Render: API

1. Dùng lại Registry Credential đọc GHCR đã tạo cho staging.
2. **New → Web Service → Existing Image**: `ghcr.io/classail/classail-api:<commit đang chạy ổn trên staging>`, tên `classail-api-prod`.
3. Vùng **Singapore**; gói trả phí thấp nhất không ngủ. **Health Check Path:** `/api/v1/health`. **Auto-Deploy:** tắt (workflow gọi Deploy Hook).
4. **Environment:**

   | Biến                                                                                                       | Giá trị                                                                                                                                                            |
   | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
   | `NODE_ENV`                                                                                                 | `production`                                                                                                                                                       |
   | `WEB_ORIGIN`                                                                                               | địa chỉ web production, rồi trang quản trị production (cách nhau bằng dấu phẩy; địa chỉ đầu là web, dùng cho email)                                                |
   | `DATABASE_URL`                                                                                             | Transaction pooler (cổng 6543) của `classail-prod`                                                                                                                 |
   | `SUPABASE_URL`                                                                                             | `https://<ref>.supabase.co` của `classail-prod`                                                                                                                    |
   | `SUPABASE_SECRET_KEY`                                                                                      | khoá `sb_secret_…` của `classail-prod`                                                                                                                             |
   | `SUPABASE_JWKS_URL`                                                                                        | `https://<ref>.supabase.co/auth/v1/.well-known/jwks.json`                                                                                                          |
   | `REDIS_URL`                                                                                                | Internal URL của Key Value production (mục 1.3)                                                                                                                    |
   | `TRUST_PROXY`                                                                                              | `1` (bắt buộc, thiếu thì API không khởi động)                                                                                                                      |
   | `TRUSTED_EDGE`                                                                                             | `cloudflare` khi đã bật proxy Cloudflare cho tên miền API (mục 1.2b); trước đó để trống                                                                            |
   | `EDGE_SECRET`                                                                                              | giá trị bí mật của Transform Rule (mục 1.2b); bắt buộc khi đặt `TRUSTED_EDGE`                                                                                      |
   | `SENTRY_DSN`                                                                                               | DSN dự án `classail-api` (cùng dự án Sentry với staging, khác environment)                                                                                         |
   | `SENTRY_ENVIRONMENT`                                                                                       | `production`                                                                                                                                                       |
   | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`                                   | khoá R2 của bucket `classail-prod` (mục 1.1b); đặt đủ cả bốn hoặc bỏ trống cả bốn                                                                                  |
   | `GEMINI_API_KEY`                                                                                           | để trống ở v1.0: AI tạm dừng (chốt 29/11/2026, ADR-0007); v1.1 chỉ đặt khi dự án Google Cloud đã bật Cloud Billing                                                 |
   | `QUIZ_MODERATION_PROVIDER`, `QUIZ_MODERATION_MODEL`, `QUIZ_MODERATION_BASE_URL`, `QUIZ_MODERATION_API_KEY` | để trống tới khi SCRUM-274 chốt nhà cung cấp và mô hình (ADR-0010); để trống thì mọi quiz bật Công khai chờ duyệt tay. Ý nghĩa từng biến ở `apps/api/.env.example` |
   | `ESSAY_AI_BUDGET_EXAM_USD`, `ESSAY_AI_BUDGET_MONTH_USD`                                                    | hạn mức chi cho chấm tự luận bằng AI, xem `apps/api/.env.example`                                                                                                  |

   Không đặt `AUTH_DEV_BYPASS` (API từ chối khởi động nếu bật ở production). `PORT` do Render tự đặt. Thiếu biến bắt buộc thì API không khởi động và ghi rõ biến nào trong log.

5. Chép **Deploy Hook** ở **Settings → Deploy Hook**.

Lưu biến ở **Environment** làm Render deploy lại theo **Image URL** trong **Settings**, không theo image Deploy Hook vừa gửi. Trước khi đổi biến, đặt Image URL đúng tag đang chạy (`ghcr.io/classail/classail-api:<commit đầy đủ>`); sau khi lưu, kiểm `/api/v1/health` trả đúng `commit`. Staging đã gặp lỗi này ngày 16/12/2026: API quay về bản cũ mà workflow vẫn xanh ([staging.md](staging.md) mục 5).

### 1.2b Cloudflare trước API (F82)

Chỉ API đi qua proxy Cloudflare; web và trang quản trị trên Vercel chỉ trỏ DNS (không bật proxy). Lý do ở [ADR-0014](adr/0014-cloudflare-truoc-classail.md); bảng bản ghi DNS, cài đặt SSL và quy tắc WAF ở [operations/cloudflare.md](operations/cloudflare.md). Staging đã chạy cấu hình này từ 16/12/2026 (F84). Thứ tự để không chặn nhầm người dùng:

1. Sinh giá trị bí mật: `openssl rand -hex 32`. Lưu ở trình quản lý mật khẩu của người trực, không ghi vào repo, Jira hay chat.
2. Cloudflare → tên miền → **Rules → Overview → Create rule → Request Header Transform Rule** (có ở gói Free; giao diện cũ là **Rules → Transform Rules → Modify Request Header**): rule áp cho hostname của API (`api.<tên miền>`), **Set static** header `X-Classail-Edge-Secret` bằng giá trị ở bước 1. Thêm Custom Domain tương ứng trên Render, tạo bản ghi `api.` trỏ về `<dịch vụ>.onrender.com` ở chế độ DNS only tới khi Render cấp chứng chỉ, rồi mới bật proxy (đám mây cam). Đổi `NEXT_PUBLIC_API_URL` của web, trang quản trị (Redeploy) và `PRODUCTION_API_URL` sang địa chỉ qua Cloudflare trước bước 3, nếu không web gọi thẳng `onrender.com` sẽ bị `403`. Để tắt **Security → Bots → Bot Fight Mode**. Diễn tập đã làm trên staging ([staging.md](staging.md) mục 1.6).
3. Render → `classail-api-prod` → **Environment:** đặt `TRUSTED_EDGE=cloudflare`, `EDGE_SECRET=<giá trị bước 1>`, lưu (Render deploy lại).
4. Kiểm tra:
   - `curl https://api.<tên miền>/api/v1/health` trả `200` kèm `commit` đúng bản đang chạy.
   - `curl https://<dịch vụ>.onrender.com/api/v1/live-avatars` trả `403 EDGE_REQUIRED`; `/api/v1/health` trên địa chỉ đó vẫn `200` (Render kiểm tra sống).
   - Hai máy ở hai mạng khác nhau có bộ đếm giới hạn tần suất riêng (test case giới hạn theo IP ở `docs/testing/test-cases/phi-chuc-nang.md`); cả phòng học chung wifi trường vẫn vào live (route vào phòng chỉ đếm lần sai, RB-100).
5. GitHub: `PRODUCTION_API_URL` (mục 1.5) phải là địa chỉ qua Cloudflare (`https://api.<tên miền>`): smoke sau deploy gọi route khác `/health`, gọi thẳng `onrender.com` sẽ bị `403`.
6. WAF và giới hạn tần suất của Cloudflare theo [operations/cloudflare.md](operations/cloudflare.md) mục 5: thêm `api.classail.live` vào quy tắc chặn dò tệp và giới hạn theo IP, bật quy tắc chặn Swagger (`/api/docs`) ở production. Kiểm `https://api.classail.live/api/docs` bị Cloudflare chặn.

Đổi giá trị bí mật: đặt giá trị mới ở Transform Rule và `EDGE_SECRET` gần như cùng lúc (giữa hai bước, request qua Cloudflare bị `403`), nên làm ngoài giờ học. Gỡ Cloudflare: xoá `EDGE_SECRET` và `TRUSTED_EDGE` trên Render trước, rồi mới tắt proxy.

Vì sao cần: sau Cloudflare, `X-Forwarded-For` mà API thấy qua `TRUST_PROXY=1` là IP máy chủ Cloudflare, nên mọi người đi qua cùng một điểm Cloudflare dùng chung một bộ đếm giới hạn tần suất. `CF-Connecting-IP` do Cloudflare ghi đè nên người gọi không tự đặt được, với điều kiện không ai gọi thẳng được vào Render: đó là việc của header bí mật.

### 1.3 Render: Key Value (Redis, ADR-0008)

**New → Key Value**: tên `classail-redis-prod`, vùng **Singapore**, gói trả phí thấp nhất, **Maxmemory policy** `allkeys-lru`. Chép **Internal Key Value URL** vào `REDIS_URL` của `classail-api-prod`. Kiểm tra như staging ([staging.md](staging.md) mục 1.3b).

### 1.4 Vercel: web

Production dùng **project Vercel thứ hai**, không dùng chung project với staging, để biến môi trường của production không bao giờ lẫn vào bản staging hay bản xem trước.

1. **Add New → Project**, import lại repo `Classail/Classail`, tên `classail-web-prod`.
2. **Root Directory:** `apps/web`; Framework: Next.js; Node 24.
3. **Settings → Environments:**
   - **Production → Branch Tracking:** nhánh `release`.
   - **Preview:** tắt **Branch Tracking**, bấm **Save**, để PR và `main` không tạo lượt deploy ở project này. Hạn mức 100 lượt mỗi ngày của gói Hobby tính chung với staging ([staging.md](staging.md) mục 5).
4. **Settings → Build and Deployment → Ignored Build Step**, chọn **Custom**, lệnh dưới. Đây là lớp chặn thứ hai, phòng khi Preview bị bật lại; không thay được bước 3 vì lượt bị huỷ vẫn tính vào hạn mức:

   ```bash
   if [ "$VERCEL_GIT_COMMIT_REF" = "release" ]; then exit 1; else exit 0; fi
   ```

5. **Environment Variables** (chỉ môi trường Production):

   | Biến                                          | Giá trị                                                                                                                                       |
   | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
   | `NEXT_PUBLIC_API_URL`                         | địa chỉ API production, thêm `/api/v1`                                                                                                        |
   | `NEXT_PUBLIC_SUPABASE_URL`                    | `https://<ref>.supabase.co` của `classail-prod`                                                                                               |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`        | khoá `sb_publishable_…` của `classail-prod`                                                                                                   |
   | `NEXT_PUBLIC_AUTH_DEV_BYPASS`                 | `false`                                                                                                                                       |
   | `NEXT_PUBLIC_TURNSTILE_SITE_KEY`              | Site Key của widget Turnstile production                                                                                                      |
   | `NEXT_PUBLIC_SENTRY_DSN`                      | DSN dự án `classail-web`                                                                                                                      |
   | `NEXT_PUBLIC_SENTRY_ENVIRONMENT`              | `production`; cũng là điều kiện để `robots.txt` cho máy tìm kiếm vào trang công khai                                                          |
   | `NEXT_PUBLIC_CF_ANALYTICS_TOKEN`              | token trong đoạn JS snippet của Cloudflare Web Analytics ([operations/cloudflare.md](operations/cloudflare.md) mục 7.2); chỉ đặt ở production |
   | `NEXT_PUBLIC_SUPPORT_EMAIL`                   | email hỗ trợ hiện ở trang Trợ giúp `/help` và khi góp ý gửi không được                                                                        |
   | `NEXT_PUBLIC_PAPER_EXAMS`                     | để trống ở v1.0 (ẩn bài kiểm tra giấy); `on` khi chủ dự án cho mở bài giấy                                                                    |
   | `NEXT_PUBLIC_GAMES`, `NEXT_PUBLIC_EXAM_ROOMS` | để trống ở v1.0 (ẩn Trò chơi, Phòng thi); `on` ở v1.1                                                                                         |
   | `NEXT_PUBLIC_ORGANIZATIONS`                   | để trống ở bản beta (ẩn đăng ký và chuyển tổ chức, xem ghi chú dưới bảng)                                                                     |

   Khi `NEXT_PUBLIC_ORGANIZATIONS` trống, `/org/new` trả 404 nhưng lớp vẫn cần một tổ chức ở phía sau (RB-46). Tạo tổ chức đó một lần bằng một email chỉ dùng để quản trị: làm trên bản web còn hiện đăng ký tổ chức (v0.0.1), hoặc đặt tạm cờ thành `on` rồi Redeploy. Sau đó tài khoản quản trị đăng nhập là vào trang Thành viên `/org/members` để mời giảng viên; sinh viên vào lớp do giảng viên nhập danh sách.

   Không đặt `NEXT_PUBLIC_DEV_LOGIN_PASSWORD`: khung đăng nhập nhanh tự ẩn. Mọi biến `NEXT_PUBLIC_…` chọn kiểu **Config**: Vercel không cho biến có tiền tố này ở kiểu Secret, và Secret không đổi sang Config được (phải xoá, tạo lại). Đổi giá trị xong phải Redeploy vì biến gắn vào code lúc build.

6. Tên miền: **Settings → Domains**, thêm `classail.live` và `www.classail.live`; chép bản ghi Vercel đưa ra sang Cloudflare, để **DNS only** ([operations/cloudflare.md](operations/cloudflare.md) mục 2). Sau đó cập nhật `WEB_ORIGIN` trên Render, Site URL và Redirect URLs trên Supabase, hostname của widget Turnstile.
7. Gói Hobby của Vercel chỉ dành cho mục đích phi thương mại; đồ án dùng được, đem đi kinh doanh thì nâng gói.

### 1.4b Vercel: trang quản trị Classail

Trang quản trị nền tảng, đăng nhập riêng; web không liên kết sang. Làm như mục 1.4 với project thứ ba `classail-admin-prod`, tên miền `admin.classail.live` (DNS only khi thêm tên miền, xong thì khoá bằng Access và chuyển Proxied theo operations/cloudflare.md mục 7.1): **Root Directory** `apps/admin`, Production build nhánh `release`, tắt **Branch Tracking** của Preview, cùng lệnh Ignored Build Step. Biến môi trường giống web (bỏ các cờ tính năng và `NEXT_PUBLIC_SUPPORT_EMAIL`), thêm `NEXT_PUBLIC_WEB_URL` là địa chỉ web production. Sau khi có địa chỉ: thêm vào `WEB_ORIGIN` trên Render (sau địa chỉ web), thêm `https://<địa chỉ trang quản trị>/**` vào Redirect URLs của Supabase và hostname vào widget Turnstile.

### 1.5 GitHub

1. **Settings → Environments → New environment `production`:**
   - **Required reviewers:** `namdin05`. Đây là bước duyệt trước khi động tới database production.
   - **Deployment branches and tags:** chọn **Selected branches and tags**, thêm nhánh `main` và tag `v*.*.*`.
   - Secret `PRODUCTION_DIRECT_URL`: Session pooler (cổng 5432) của `classail-prod`.
   - Secret `RENDER_PRODUCTION_DEPLOY_HOOK_URL`: Deploy Hook ở 1.2.
   - Secret `RELEASE_DEPLOY_KEY`: khoá bí mật của deploy key ở bước 2. Phải đặt ở environment này, không đặt ở Repository secrets: chỉ job đã được duyệt mới đọc được.
   - Variable `PRODUCTION_API_URL`: địa chỉ API production, không có `/` ở cuối. Phải tạo ở mục **Variables**, không phải Secrets: workflow đọc `vars.PRODUCTION_API_URL`, đặt nhầm thành Secret thì job `deploy` dừng ngay vì báo thiếu `PRODUCTION_API_URL`.
   - Variable `PRODUCTION_WEB_URL`: địa chỉ web production (không bắt buộc, hiện trong tóm tắt và trang Environments; smoke sau deploy dùng để kiểm API mới nhận origin của web).
2. Nhánh `release`: không ai push tay, không mở PR vào. Ruleset `release-branch` chặn mọi người, kể cả chủ dự án; chỉ deploy key `classail-release` của workflow đi qua được. Tạo khoá:
   - Org Classail → **Settings → Member privileges → Deploy keys:** **Enabled**.
   - `ssh-keygen -t ed25519 -N "" -C "classail-release" -f ~/classail-release-key`
   - Repo → **Settings → Deploy keys → Add deploy key:** dán tệp `.pub`, tích **Allow write access**. Repo chỉ nên có một deploy key được ghi, vì ruleset cho mọi deploy key đi qua.
   - Dán tệp khoá bí mật vào secret `RELEASE_DEPLOY_KEY` (bước 1), rồi xoá hai tệp trên máy.
   - Đổi khoá: làm lại các bước trên, thay secret, xoá deploy key cũ. Workflow thử khoá trước khi migrate, nên khoá hỏng thì production chưa bị đổi gì.
   - Bật ruleset `release-branch` và `release-tag` theo [github-setup.md](github-setup.md). Chỉ bật `release-branch` khi workflow trên `main` đã dùng deploy key. Từ lúc đó, tag mới phải trỏ vào commit đã có workflow này, và quay lại bản cũ thì chạy **Run workflow** từ nhánh `main`: workflow ở commit cũ còn đẩy bằng token của Actions nên bị chặn ở bước cuối.
3. **Settings → Secrets and variables → Actions → Variables:** thêm địa chỉ API production vào `HEALTH_CHECK_URLS` (cách địa chỉ staging bằng dấu cách) để `health-check` theo dõi cả hai ([runbook mục 8.4](operations/runbook.md)).

### 1.6 Lần phát hành đầu

Làm như mục 2. Lần đầu workflow áp toàn bộ migration lên database trống, deploy API, rồi tạo nhánh `release` để Vercel build web lần đầu. Sau đó cập nhật `WEB_ORIGIN`, Redirect URLs nếu địa chỉ web khác dự kiến, và đánh dấu xong các mục ở [runbook mục 6](operations/runbook.md).

## 2. Phát hành một bản

1. **Chọn commit:** một commit trên `main` đã chạy trên staging và qua kiểm tra nhanh ([runbook mục 3](operations/runbook.md)). Workflow từ chối commit chưa deploy staging thành công: `deploy-staging` gắn status `deploy-staging` vào đúng commit vừa deploy sau khi smoke đạt, `deploy-production` đọc status đó (`tools/scripts/staging-deploy-status.sh`). Trên trang commit ở GitHub, bấm dấu tích để xem status.
2. **Kiểm số phiên bản:** chân trang và hộp Cài đặt của web hiện `version` trong `apps/web/package.json` (staging hiện thêm môi trường và mã commit). Bản mới thì tăng số này bằng một PR trước khi gắn tag; workflow từ chối tag không trùng, ví dụ tag `v0.0.1` cần `"version": "0.0.1"`.
3. **Tạo release** (chủ dự án, số theo [SemVer](https://semver.org/lang/vi/): `v1.0.0`, sửa lỗi nhỏ `v1.0.1`): nhờ agent dùng skill [`release`](../.agents/skills/release/SKILL.md) soạn bản nháp GitHub Release, gồm ghi chú và danh sách PR đã merge từ bản trước. Đọc lại rồi bấm **Publish release**: GitHub tạo tag và workflow chạy ngay.

   Không cần trang release thì gắn tag bằng lệnh:

   ```bash
   git fetch origin
   ```

   ```bash
   git tag -a v1.0.0 <mã commit> -m "Classail v1.0.0"
   ```

   ```bash
   git push origin v1.0.0
   ```

   Hoặc **Actions → deploy-production → Run workflow**, nhập mã commit hay tag.

4. **Đọc tóm tắt của job `check`** trên trang lần chạy (job này kiểm image do `deploy-staging` build từ `main` đúng commit bằng attestation của GitHub, `tools/scripts/verify-api-image.sh`, rồi khoá digest để job `deploy` dùng): commit, image, migration mới so với bản phát hành trước. Có migration mới thì mở Supabase → **Database → Backups** xem bản sao lưu gần nhất còn trong ngày.
5. **Approve:** trang lần chạy hiện **Review deployments**, chọn `production`, **Approve and deploy**. Workflow migrate, deploy API, chờ `/api/v1/health` báo `"database":"up"` và `commit` đúng commit đang phát hành (F82), rồi đẩy nhánh `release` để Vercel build web. Quay lại image build trước F82 (không ghi commit) thì workflow chỉ biết API sống và ghi cảnh báo.
6. **Kiểm tra sau khi phát hành** (khoảng 5 phút sau khi workflow xanh): web mở được và đăng nhập được bằng tài khoản người trực, mở một phiên live thử với hai thiết bị, Sentry không có issue mới.
7. Không phát hành trong giờ học đang có phiên live: deploy lại API làm rớt kết nối Socket.IO đang mở (thiết bị tự nối lại, nhưng mất vài giây).

Workflow chỉ dừng chờ duyệt ở job `deploy`; từ chối (**Reject**) thì không có gì thay đổi.

## 3. Quay lại bản ổn định

| Phần     | Cách làm                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cả hai   | **Actions → deploy-production → Run workflow**, nhập tag hoặc commit ổn định trước đó, Approve. Workflow deploy lại image cũ và đưa nhánh `release` lùi về commit đó (web build lại). Bản phát hành trước khi có attestation và status `deploy-staging` (gồm `v0.0.1`, `v0.0.2`): chạy tay `deploy-staging` với commit đó trước để có đủ image đã ký và status, phát hành xong thì chạy lại `deploy-staging` với đầu `main`; cần gấp thì dùng dòng dưới. |
| API gấp  | Render → `classail-api-prod` → **Events** → deploy trước → **Rollback** (vài chục giây, không chờ duyệt). Sau đó chạy workflow như dòng trên để web và nhánh `release` khớp lại.                                                                                                                                                                                                                                                                         |
| Web gấp  | Vercel → `classail-web-prod` → **Deployments** → bản ổn định → **Instant Rollback**.                                                                                                                                                                                                                                                                                                                                                                     |
| Database | Migration chỉ đi tiến: hoàn tác bằng một migration mới, đi qua staging rồi phát hành như thường. Mất hay hỏng dữ liệu thì khôi phục bản sao lưu (SCRUM-217), báo theo [runbook mục 5.1](operations/runbook.md).                                                                                                                                                                                                                                          |

Quay API về bản cũ không đụng database. Bản cũ cần schema cũ thì phải viết migration hoàn tác trước, vì bản mới có thể đã ghi dữ liệu theo schema mới.

Quay về bản API trước khi có ảnh trong câu hỏi (cột `questions.media`) thì bài đã giao và phiên live vẫn giữ ảnh, nhưng quiz được lưu, nhân bản hay xuất bản bản sửa trên bản cũ sẽ **mất ảnh ở câu hỏi** mà không báo lỗi. Báo giảng viên tạm không sửa quiz có ảnh cho tới khi lên lại bản mới.

## 4. Giới hạn hiện tại

- Workflow chưa đợi Vercel build xong; xem trạng thái ở trang Deployments của `classail-web-prod`.
- `classail.live` hết hạn 16/12/2027 và không gia hạn; trước ngày đó phải quay về địa chỉ `vercel.app`, `onrender.com` ([operations/cloudflare.md](operations/cloudflare.md) mục 9). Hạn mức gói Free của Cloudflare (số quy tắc WAF, quy tắc giới hạn tần suất) kiểm trên trang chính thức trước khi thêm quy tắc.
- App giảng viên (Expo) thuộc v1.1, chưa có cấu hình production; bật CAPTCHA trên `classail-prod` thì app chưa đăng nhập được ([runbook mục 8.2](operations/runbook.md)).
