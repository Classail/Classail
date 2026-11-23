# Sổ tay vận hành

Dành cho người trực staging và pilot. Người trực mặc định là chủ dự án (NamDinh); người dự phòng do chủ dự án chỉ định trước mỗi buổi dùng thật.

## 1. Môi trường

| Môi trường  | Dùng cho                                | API                        | Web                       | Database                              | Tài liệu                                                     |
| ----------- | --------------------------------------- | -------------------------- | ------------------------- | ------------------------------------- | ------------------------------------------------------------ |
| Máy cá nhân | Phát triển                              | `pnpm nx serve api`        | `pnpm nx dev @aquora/web` | Supabase dev dùng chung               | [onboarding.md](../onboarding.md), [docker.md](../docker.md) |
| CI          | Lint, test, build, e2e                  | Job GitHub Actions         |                           | Postgres tạm của job                  | [testing/e2e.md](../testing/e2e.md)                          |
| Staging     | e2e trên hạ tầng thật, đo tải, buổi thử | Render (Singapore)         | Vercel                    | Dự án Supabase riêng `aquora-staging` | `docs/staging.md`                                            |
| Pilot       | Dữ liệu thật của lớp HCMUS              | Như staging, gói không ngủ | Như staging               | Như staging sau khi dọn dữ liệu thử   | Mục 6 của tài liệu này                                       |

Pilot dùng lại hạ tầng staging (đồ án không có môi trường production riêng). Trước pilot phải làm đủ danh sách ở mục 6.

Staging chưa dựng: SCRUM-17 dời sang Sprint 1 (16/11–29/11/2026). Các mục nói tới Render, Vercel, `deploy-staging` và `docs/staging.md` áp dụng từ lúc đó; trước đó mọi buổi thử chạy trên máy (mục 2 bước 1–2).

## 2. Dựng một môi trường mới

Thành viên mới dựng được môi trường chỉ từ tài liệu (NFR-08):

1. Máy cá nhân: [onboarding.md](../onboarding.md) mục 3 (Node 24, pnpm 10, `pnpm install`, `apps/api/.env` theo [supabase.md](../backend/supabase.md)). Không có Node thì dùng Docker ([docker.md](../docker.md)).
2. Kiểm tra: `GET http://localhost:3333/api/v1/health` trả `"database":"up"`; Swagger ở `/api/docs`; web ở cổng 3000.
3. Staging: làm theo `docs/staging.md` mục 1, đúng thứ tự Supabase, image đầu tiên, Render, Vercel, GitHub.
4. Cấu hình mẫu không chứa bí mật: `apps/api/.env.example`, `apps/web/.env.example`. Giá trị thật lấy từ dashboard Supabase, Render, Vercel; không gửi qua chat hay commit.

## 3. Trước mỗi buổi dùng thật

Làm trước buổi thử hay buổi pilot ít nhất 30 phút:

- [ ] `GET <API>/api/v1/health` trả `"status":"ok"`, `"database":"up"`. Render gói free ngủ sau 15 phút: gọi trước để đánh thức, hoặc nâng gói trong ngày dùng.
- [ ] Web mở được trên máy tính và điện thoại; đăng nhập bằng một tài khoản thử.
- [ ] Mở một phiên live thử với hai thiết bị, chuyển một câu, kết thúc. Cách này kiểm tra luôn Socket.IO qua Render.
- [ ] Supabase dashboard: dự án đang chạy (dự án free không hoạt động 7 ngày bị tạm dừng), dung lượng database và băng thông còn trong hạn mức.
- [ ] Workflow `deploy-staging` gần nhất xanh, bản đang chạy là bản đã thử.
- [ ] Không merge vào `main` trong lúc buổi dùng đang diễn ra (merge sẽ deploy lại API).

## 4. Xem log

| Nguồn             | Ở đâu                                     | Có gì                                                                                          |
| ----------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------- |
| API               | Render → dịch vụ API → **Logs**           | Log NestJS: lỗi 5xx, cảnh báo database, lỗi gửi email kích hoạt qua Supabase (không kèm token) |
| Database, Auth    | Supabase → **Logs** (Postgres, Auth)      | Truy vấn lỗi, đăng nhập, gửi email xác minh                                                    |
| Web               | Vercel → dự án → **Logs**                 | Lỗi build, lỗi render phía máy chủ                                                             |
| Deploy, migration | GitHub → **Actions** → `deploy-staging`   | Build image, `prisma migrate deploy`, chờ health                                               |
| Lỗi ứng dụng      | Sentry → dự án `aquora-api`, `aquora-web` | Lỗi 5xx của API, lỗi trình duyệt đã làm sạch (mục 8.3)                                         |
| Health định kỳ    | GitHub → **Actions** → `health-check`     | Kết quả gọi `/api/v1/health` mỗi 5 phút (mục 8.4)                                              |

Quy tắc (NFR-06, NFR-07):

- API không ghi mật khẩu, access token hay `participantToken` vào log; database chỉ lưu băm SHA-256 của token. Thêm log mới thì không đưa header `Authorization`, `X-Participant-Token`, body đăng nhập hay token kích hoạt (trường `activationToken` của sự kiện `invitation.created`).
- Chỉ người trực và người dự phòng có quyền xem log Render, Supabase, Vercel của staging. Thêm người vào các dashboard này phải được chủ dự án đồng ý và ghi vào bảng truy cập ở [data-policy.md](data-policy.md) mục 5.
- Log có thể chứa email, tên người dùng: không chép log ra kênh chat chung; cần chia sẻ thì cắt đúng dòng lỗi và che email.

## 5. Sự cố thường gặp

| Dấu hiệu                                    | Nguyên nhân hay gặp                                                                                                            | Cách xử lý                                                                                                    |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| Render báo deploy lỗi, API không khởi động  | Thiếu biến môi trường bắt buộc ở production (API kiểm tra lúc khởi động)                                                       | Đọc dòng lỗi đầu tiên trong log, bổ sung biến trên Render (`docs/staging.md` mục 1.3)                         |
| `/health` báo `"database":"down"`           | Dự án Supabase bị tạm dừng, sai chuỗi kết nối, hết kết nối pooler                                                              | Mở Supabase dashboard, khôi phục dự án nếu bị dừng; kiểm tra `DATABASE_URL` dùng Transaction pooler cổng 6543 |
| Trình duyệt báo lỗi CORS                    | Địa chỉ web không có trong `WEB_ORIGIN`                                                                                        | Thêm địa chỉ (cả bản xem trước của Vercel nếu cần) vào `WEB_ORIGIN` trên Render, deploy lại                   |
| Mọi request trả 401                         | Sai `SUPABASE_JWKS_URL` hoặc dự án Supabase của web khác của API                                                               | So `NEXT_PUBLIC_SUPABASE_URL` trên Vercel với `SUPABASE_URL` trên Render                                      |
| Màn live không tự cập nhật, phải tải lại    | Socket.IO không nối được: sai địa chỉ API, proxy chặn WebSocket                                                                | Xem tab Network của trình duyệt (`/socket.io`); dữ liệu vẫn lấy được qua REST khi tải lại (ADR-0003)          |
| Người được mời không nhận email             | Supabase chưa bật SMTP riêng (gói free giới hạn số email mỗi giờ), thiếu Redirect URL `/activate/**`, mẫu Invite user chưa dán | Xem Authentication → Logs trên Supabase; làm theo `docs/operations/email.md` mục 2, rồi gửi lại kích hoạt     |
| Người dùng báo "thao tác quá nhanh"         | Vượt `RATE_LIMITS` (mục 8.1); thiếu `TRUST_PROXY=1` thì mọi người chung một bộ đếm                                             | Kiểm `TRUST_PROXY` trên Render; ngưỡng sai thì sửa `RATE_LIMITS` và deploy                                    |
| Không ai đăng nhập được sau khi bật CAPTCHA | Secret ở Supabase không khớp Site Key trên Vercel, hoặc web chưa deploy bản có ô kiểm tra                                      | Tắt CAPTCHA ở Supabase trước, kiểm lại khoá (mục 8.2)                                                         |
| Workflow deploy đỏ ở bước migration         | Migration lỗi trên dữ liệu staging                                                                                             | Không sửa migration đã áp; viết migration mới sửa lỗi; API vẫn chạy bản cũ                                    |
| Sai điểm, lộ dữ liệu, chặn luồng chính      | Lỗi nghiệp vụ                                                                                                                  | Mục 5.1                                                                                                       |

### 5.1 Quy trình khi có sự cố

1. Ghi Bug trên Jira theo [bug-workflow.md](../bug-workflow.md), nhãn `staging` (hoặc `pilot`), kèm thời điểm, tài khoản bị ảnh hưởng (không ghi mật khẩu), ảnh màn hình.
2. Chặn luồng chính, sai điểm hay lộ dữ liệu là mức cao nhất: quay API về bản ổn định (`docs/staging.md` mục 3), báo giáo viên đang dùng.
3. Lộ dữ liệu: ghi lại phạm vi (dữ liệu nào, của ai, ai đã xem được, trong bao lâu), báo chủ sản phẩm trong ngày, làm theo [data-policy.md](data-policy.md) mục 7.
4. Sau khi sửa: thêm test tái hiện (bắt buộc theo bug-workflow), ghi biên bản ngắn vào Bug.

## 6. Danh sách trước pilot với dữ liệu thật

- [ ] Chính sách dữ liệu được chủ sản phẩm duyệt ([data-policy.md](data-policy.md), bảng duyệt cuối tệp).
- [ ] Sao lưu và thử khôi phục thành công một lần, có biên bản (SCRUM-56, NFR-06).
- [x] Bộ e2e chạy với `E2E_STRICT=true` không còn kiểm tra nào chờ endpoint ([testing/e2e.md](../testing/e2e.md)); CI bật từ 11/11/2026.
- [ ] Kịch bản mất mạng, lệch đồng hồ đạt ([testing/network-and-clock.md](../testing/network-and-clock.md)); đo tải đạt NFR-01 (SCRUM-54).
- [ ] Render ở gói không ngủ trong thời gian pilot; SMTP riêng cho Supabase Auth và email mời.
- [ ] Xoá tài khoản seed và dữ liệu thử khỏi staging (hoặc tạo dự án Supabase mới cho pilot), đổi khoá `sb_secret_…` nếu đã từng chia sẻ trong nhóm.
- [ ] Người trực và người dự phòng có quyền vào Render, Supabase, Vercel; danh sách truy cập cập nhật.
- [ ] Nhật ký thao tác quan trọng đã có (mục 7).
- [ ] Chấm tự luận có AI: dự án Google Cloud của `GEMINI_API_KEY` đã bật Cloud Billing (Gemini API gói Paid Services, ADR-0007 mục "Điều khoản dữ liệu"); chưa bật thì để trống `GEMINI_API_KEY` trên môi trường dùng thật.
- [ ] Giới hạn tần suất, CAPTCHA, Sentry và `health-check` đã bật trên môi trường dùng thật, thử theo mục 8.

## 7. Nhật ký thao tác quan trọng (NFR-07)

NFR-07 yêu cầu ghi được chủ thể, hoạt động và thời điểm của thao tác quan trọng để điều tra sai lệch, và giới hạn người xem log.

**Hiện có:** database giữ dấu vết của phần lớn thao tác qua các cột thời gian và người thực hiện: `quizzes.published_at`, `assignments.opened_at`, `closed_at`, `attempts.submitted_at`, `closed_at`, `live_sessions.started_at`, `ended_at`, `live_answers.answered_at`, `org_members.invited_by_id`, `invited_at`, `responded_at`. Truy vấn các cột này đủ để trả lời "ai nộp lúc nào", "bài đóng lúc nào", "ai mời ai".

**Còn thiếu:** không ghi được ai đổi vai trò hay loại thành viên, ai đổi mã lớp, ai loại người tham gia live, và lịch sử thay đổi (database chỉ giữ trạng thái cuối).

**Đã chốt (BRD v0.8 RB-69, SCRUM-171):** mỗi thao tác trong bảng dưới phát `EVENTS.auditAction` (`apps/api/src/common/events.ts`) sau khi ghi thành công; `infrastructure/audit/audit.listener.ts` ghi một dòng vào bảng `audit_logs` gồm `actor_id`, `action` (danh sách `AUDIT_ACTIONS` ở `@aquora/contracts`), `target_id`, `org_id`, `at`. Không ghi email, tên, đáp án hay token. Bảng bật RLS, không có endpoint: chỉ người trực đọc trên Supabase (SQL Editor). Giữ 12 tháng ([Cần chốt]). Phần ghi do F38 (SCRUM-176) làm.

Ẩn quiz công khai vi phạm (RB-68): quản trị nền tảng làm ở mục Quản trị nền tảng trên web (F52), API ghi `quiz.public_hide` và `quiz.public_unhide`.

### 7.1 Quản trị nền tảng (F52, RB-98)

Quản trị nền tảng duyệt quiz AI nghi ngờ, xử lý báo cáo vi phạm, ẩn và bỏ ẩn quiz công khai; khác quản trị tổ chức (chỉ quản lý thành viên trong tổ chức). Không có màn cấp quyền: người trực đặt cờ trên Supabase (SQL Editor) cho tài khoản đã đăng ký, chỉ dùng email của đội vận hành:

```sql
UPDATE accounts SET is_platform_admin = true WHERE email = 'ops@hcmus.edu.vn';
-- Thu hồi:
UPDATE accounts SET is_platform_admin = false WHERE email = 'ops@hcmus.edu.vn';
```

Người đó đăng nhập lại (hoặc tải lại trang) để thấy mục Quản trị nền tảng ở thanh bên và menu tài khoản. Nên có ít nhất hai người để hàng chờ không bị dồn; quiz chờ duyệt lâu không tự công khai.

| Nhóm     | Thao tác cần ghi                                                                            |
| -------- | ------------------------------------------------------------------------------------------- |
| Tổ chức  | Mời, gửi lại lời mời, chấp nhận, từ chối, đổi vai trò, loại thành viên, kích hoạt tài khoản |
| Quiz     | Xuất bản, xuất bản bản sửa, bật hoặc tắt công khai, xoá                                     |
| Lớp      | Tạo, đổi mã, lưu trữ, loại người học                                                        |
| Bài giao | Giao bài, đóng bài (kèm số lượt bị chốt)                                                    |
| Live     | Tạo phiên, bắt đầu, chuyển câu, kết thúc, loại người tham gia                               |

## 8. Bảo vệ và giám sát (F37, NFR-10, NFR-11, RB-70)

### 8.1 Giới hạn tần suất

API đếm theo `RATE_LIMITS` ở `libs/shared/contracts/src/lib/operations.ts` (`apps/api/src/common/http/rate-limit.ts`). Vượt ngưỡng trả `429 RATE_LIMITED` kèm header `Retry-After` (giây); web hiện "Bạn thao tác quá nhanh, thử lại sau N giây".

| Khoá               | Ngưỡng           | Đếm theo           | Route                                                                                 |
| ------------------ | ---------------- | ------------------ | ------------------------------------------------------------------------------------- |
| `joinRoom`         | 20 lần / 1 phút  | IP, chỉ lần bị lỗi | `GET /live-rooms/{pin}`, `POST /live-sessions/{id}/participants`                      |
| `importFile`       | 10 lần / 10 phút | Tài khoản          | Xem trước và nhập sinh viên vào lớp, xem trước và nhập câu hỏi vào quiz               |
| `uploadPaperSheet` | 120 lần / 1 phút | Tài khoản          | Tải ảnh phiếu, tệp PDF phiếu của bài giấy; tải trang bài tự luận                      |
| `resendEmail`      | 5 lần / 1 giờ    | Tài khoản (hay IP) | Gửi lại email kích hoạt (một người, cả lớp, trang kích hoạt), gửi lại lời mời tổ chức |
| `reportQuiz`       | 10 lần / 1 giờ   | Tài khoản          | Báo cáo quiz công khai                                                                |
| `exportData`       | 3 lần / 1 giờ    | Tài khoản          | Tải dữ liệu tài khoản                                                                 |

- `joinRoom` chỉ tính lần gọi bị lỗi 4xx (PIN sai, phòng đã đóng) để chặn dò PIN mà cả lớp dùng chung một Wi-Fi (một IP) vẫn vào phòng được.
- Route theo tài khoản mà người gọi chưa đăng nhập (trang kích hoạt) thì đếm theo IP.
- Render đặt `TRUST_PROXY=1` để API lấy IP thật từ `X-Forwarded-For`; không đặt thì mọi người gọi bị coi là một IP (IP của proxy).
- Có `REDIS_URL` (Render Key Value, ADR-0008) thì bộ đếm ở Redis: dùng chung giữa các instance, không mất khi khởi động lại; Redis lỗi thì tạm cho qua. Không có `REDIS_URL` thì bộ đếm nằm trong bộ nhớ của tiến trình (máy dev).
- Đổi ngưỡng: sửa `RATE_LIMITS` (cần chủ dự án duyệt, contracts), cập nhật bảng này.

### 8.2 CAPTCHA (Cloudflare Turnstile)

Supabase Auth kiểm CAPTCHA ở **đăng nhập, đăng ký, quên mật khẩu và gửi lại email xác minh**. Web gắn ô Turnstile vào cả bốn form khi có `NEXT_PUBLIC_TURNSTILE_SITE_KEY`.

Bật theo đúng thứ tự, không thì không ai đăng nhập được:

1. Cloudflare → **Turnstile → Add widget**: tên `aquora-staging`, hostname là tên miền web (Vercel), chế độ **Managed**. Chép **Site Key** và **Secret Key**.
2. Vercel → `NEXT_PUBLIC_TURNSTILE_SITE_KEY` = Site Key, deploy lại web; mở trang đăng nhập thấy ô kiểm tra.
3. Supabase → **Authentication → Attack Protection → Enable CAPTCHA protection**, nhà cung cấp **Turnstile**, dán Secret Key.
4. Thử đăng nhập, đăng ký, quên mật khẩu trên web staging.

App giảng viên (Expo) chưa có ô CAPTCHA: bật CAPTCHA trên một dự án Supabase thì app đăng nhập vào dự án đó bị từ chối. Bản v1.0 chưa phát hành app (app thuộc v1.1), nên chỉ bật trên dự án mà app không dùng, hoặc thêm CAPTCHA cho app trước.

Tắt khẩn cấp (ô kiểm tra lỗi, người dùng không đăng nhập được): tắt ở Supabase trước (bước 3), rồi mới bỏ biến trên Vercel.

### 8.3 Theo dõi lỗi (Sentry)

- Hai dự án Sentry: `aquora-api` (Node.js) và `aquora-web` (Next.js), vùng dữ liệu chọn khi tạo tổ chức Sentry (ghi vào [data-policy.md](data-policy.md) mục 4).
- Render: `SENTRY_DSN` (DSN của `aquora-api`), `SENTRY_ENVIRONMENT=staging`. Vercel: `NEXT_PUBLIC_SENTRY_DSN` (DSN của `aquora-web`), `NEXT_PUBLIC_SENTRY_ENVIRONMENT=staging`. Bỏ trống thì không gửi gì.
- API chỉ gửi lỗi 5xx (lỗi ngoài dự kiến), không gửi lỗi nghiệp vụ 4xx. Web gửi lỗi chưa bắt được ở trình duyệt và lỗi làm hỏng cả trang.
- Không gửi email, tên, đáp án, token: tắt thu thập thông tin người dùng, cookie, header (API giữ `user-agent`), body request, query; web bỏ query và hash của URL (liên kết kích hoạt mang token), không ghi console và nội dung ô nhập.
- Sentry → **Alerts**: tạo quy tắc "A new issue is created" gửi email người trực cho cả hai dự án.
- Kiểm tra sau khi bật: gọi một route lỗi 500 có chủ đích (ví dụ tạm đặt `DATABASE_URL` sai trên một bản xem trước) và mở một trang web rồi chạy `throw new Error('thử Sentry')` trong console của trình duyệt, thấy hai issue mới trên Sentry.

### 8.4 Kiểm tra `/health` định kỳ

- Workflow `health-check` (`.github/workflows/health-check.yml`) chạy mỗi 5 phút, gọi `/api/v1/health` của từng địa chỉ trong biến repo `HEALTH_CHECK_URLS` (Settings → Secrets and variables → Actions → **Variables**; nhiều địa chỉ cách nhau bằng dấu cách). Chưa đặt biến thì bỏ qua.
- Một địa chỉ không trả `"status":"ok"` và `"database":"up"` sau 5 lần thử cách nhau 60 giây (khoảng 5 phút) thì job đỏ; GitHub gửi email báo workflow lỗi cho người sửa lịch cron gần nhất. Người trực bật **Settings → Notifications → Actions** của tài khoản GitHub và theo dõi repo.
- Gọi 5 phút một lần cũng giữ Render gói free không ngủ (dùng khoảng 720 giờ mỗi tháng, vừa hạn 750 giờ của gói free cho một dịch vụ).
- Nhận email báo lỗi: xem mục 5 (Sự cố thường gặp), log Render và Supabase.
