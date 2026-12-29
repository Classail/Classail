# Sổ tay vận hành

Dành cho người trực staging và pilot. Người trực là chủ dự án (NamDinh), không có người dự phòng (chốt 24/12/2026).

## 1. Môi trường

| Môi trường  | Dùng cho                                 | API                         | Web                         | Database                                   | Tài liệu                                                     |
| ----------- | ---------------------------------------- | --------------------------- | --------------------------- | ------------------------------------------ | ------------------------------------------------------------ |
| Máy cá nhân | Phát triển                               | `pnpm nx serve api`         | `pnpm nx dev @classail/web` | Supabase dev dùng chung                    | [onboarding.md](../onboarding.md), [docker.md](../docker.md) |
| CI          | Lint, test, build, e2e                   | Job GitHub Actions          |                             | Postgres tạm của job                       | [testing/e2e.md](../testing/e2e.md)                          |
| Staging     | e2e trên hạ tầng thật, đo tải, buổi thử  | Render (Singapore)          | Vercel                      | Dự án Supabase riêng `classail-staging`    | `docs/staging.md`                                            |
| Production  | Dữ liệu thật của lớp HCMUS (pilot, v1.0) | Render riêng, gói không ngủ | Vercel, project riêng       | Dự án Supabase riêng `classail-prod` (Pro) | [production.md](../production.md), mục 6 của tài liệu này    |

Production tách khỏi staging: cùng code, khác hạ tầng, database và khoá; chỉ nhận bản đã chạy trên staging qua workflow `deploy-production` có bước duyệt ([production.md](../production.md)). Trước khi đưa dữ liệu thật vào phải làm đủ danh sách ở mục 6.

Staging chạy từ 28/11/2026 (Sprint 1): web https://staging.classail.live, API https://api-staging.classail.live (Render sau proxy Cloudflare); merge vào `main` thì tự deploy (`docs/staging.md`). Production chưa dựng hạ tầng, làm theo [production.md](../production.md) trước bản phát hành v1.0.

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
- [ ] Buổi trên staging: workflow `deploy-staging` gần nhất xanh, bản đang chạy là bản đã thử; không merge vào `main` trong lúc buổi đang diễn ra (merge sẽ deploy lại API staging).
- [ ] Buổi trên production: lần `deploy-production` gần nhất xanh; không phát hành trong lúc buổi đang diễn ra ([production.md](../production.md) mục 2).

## 4. Xem log

| Nguồn             | Ở đâu                                                        | Có gì                                                                                                                    |
| ----------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| API               | Render → dịch vụ API → **Logs**                              | Log NestJS: lỗi 5xx, cảnh báo database, lỗi gửi email kích hoạt qua Supabase (không kèm token)                           |
| Database, Auth    | Supabase → **Logs** (Postgres, Auth)                         | Truy vấn lỗi, đăng nhập, gửi email xác minh                                                                              |
| Web               | Vercel → dự án → **Logs**                                    | Lỗi build, lỗi render phía máy chủ                                                                                       |
| Deploy, migration | GitHub → **Actions** → `deploy-staging`, `deploy-production` | Build image (staging), `prisma migrate deploy`, chờ health; production có bước duyệt                                     |
| Lỗi ứng dụng      | Sentry → dự án `classail-api`, `classail-web`                | Lỗi 5xx của API, lỗi trình duyệt đã làm sạch (mục 8.3)                                                                   |
| Health định kỳ    | GitHub → **Actions** → `health-check`                        | Kết quả gọi `/api/v1/health` mỗi 5 phút (mục 8.4)                                                                        |
| Cloudflare        | Cloudflare → `classail.live` → **Security → Events**         | Request tới API bị WAF hay giới hạn tần suất của Cloudflare chặn, tìm theo Ray ID ([cloudflare.md](cloudflare.md) mục 6) |

Quy tắc (NFR-06, NFR-07):

- API không ghi mật khẩu, access token hay `participantToken` vào log; database chỉ lưu băm SHA-256 của token. Thêm log mới thì không đưa header `Authorization`, `X-Participant-Token`, body đăng nhập hay token kích hoạt (trường `activationToken` của sự kiện `invitation.created`).
- Chỉ người trực có quyền xem log Render, Supabase, Vercel của staging. Thêm người vào các dashboard này phải được chủ dự án đồng ý và ghi vào bảng truy cập ở [data-policy.md](data-policy.md) mục 5.
- Log có thể chứa email, tên người dùng: không chép log ra kênh chat chung; cần chia sẻ thì cắt đúng dòng lỗi và che email.

## 5. Sự cố thường gặp

| Dấu hiệu                                              | Nguyên nhân hay gặp                                                                                                            | Cách xử lý                                                                                                    |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| Render báo deploy lỗi, API không khởi động            | Thiếu biến môi trường bắt buộc ở production (API kiểm tra lúc khởi động)                                                       | Đọc dòng lỗi đầu tiên trong log, bổ sung biến trên Render (`docs/staging.md` mục 1.3)                         |
| `/health` báo `"database":"down"`                     | Dự án Supabase bị tạm dừng, sai chuỗi kết nối, hết kết nối pooler                                                              | Mở Supabase dashboard, khôi phục dự án nếu bị dừng; kiểm tra `DATABASE_URL` dùng Transaction pooler cổng 6543 |
| Trình duyệt báo lỗi CORS                              | Địa chỉ web không có trong `WEB_ORIGIN`, hoặc API đang ngủ, khởi động lại (trang lỗi của Render không có header CORS)          | Phân biệt và xử lý theo `docs/staging.md` mục 5; thiếu địa chỉ thì thêm vào `WEB_ORIGIN` trên Render          |
| Mọi request trả 401                                   | Sai `SUPABASE_JWKS_URL` hoặc dự án Supabase của web khác của API                                                               | So `NEXT_PUBLIC_SUPABASE_URL` trên Vercel với `SUPABASE_URL` trên Render                                      |
| Màn live không tự cập nhật, phải tải lại              | Socket.IO không nối được: sai địa chỉ API, proxy chặn WebSocket                                                                | Xem tab Network của trình duyệt (`/socket.io`); dữ liệu vẫn lấy được qua REST khi tải lại (ADR-0003)          |
| Người được mời không nhận email                       | Supabase chưa bật SMTP riêng (gói free giới hạn số email mỗi giờ), thiếu Redirect URL `/activate/**`, mẫu Invite user chưa dán | Xem Authentication → Logs trên Supabase; làm theo `docs/operations/email.md` mục 2, rồi gửi lại kích hoạt     |
| Người dùng báo "thao tác quá nhanh"                   | Vượt `RATE_LIMITS` (mục 8.1); thiếu `TRUST_PROXY=1` thì mọi người chung một bộ đếm                                             | Kiểm `TRUST_PROXY` trên Render; ngưỡng sai thì sửa `RATE_LIMITS` và deploy                                    |
| Không ai đăng nhập được sau khi bật CAPTCHA           | Secret ở Supabase không khớp Site Key trên Vercel, hoặc web chưa deploy bản có ô kiểm tra                                      | Tắt CAPTCHA ở Supabase trước, kiểm lại khoá (mục 8.2)                                                         |
| Trang lỗi Cloudflare có Ray ID (`1020`, `429`, `52x`) | Quy tắc WAF hay giới hạn tần suất của Cloudflare chặn nhầm; `52x` là Render không trả lời                                      | Xử lý theo [cloudflare.md](cloudflare.md) mục 6; không tắt proxy của API để chữa cháy                         |
| Gọi API trả `403 EDGE_REQUIRED`                       | Request không đi qua Cloudflare hoặc header bí mật không khớp `EDGE_SECRET`                                                    | `docs/staging.md` mục 5                                                                                       |
| Workflow deploy đỏ ở bước migration                   | Migration lỗi trên dữ liệu staging                                                                                             | Không sửa migration đã áp; viết migration mới sửa lỗi; API vẫn chạy bản cũ                                    |
| Sai điểm, lộ dữ liệu, chặn luồng chính                | Lỗi nghiệp vụ                                                                                                                  | Mục 5.1                                                                                                       |

### 5.1 Quy trình khi có sự cố

1. Ghi Bug trên Jira theo [bug-workflow.md](../bug-workflow.md), nhãn `staging` (hoặc `pilot`), kèm thời điểm, tài khoản bị ảnh hưởng (không ghi mật khẩu), ảnh màn hình.
2. Chặn luồng chính, sai điểm hay lộ dữ liệu là mức cao nhất: quay API về bản ổn định (staging: `docs/staging.md` mục 3; production: [production.md](../production.md) mục 3), báo giáo viên đang dùng.
3. Lộ dữ liệu: ghi lại phạm vi (dữ liệu nào, của ai, ai đã xem được, trong bao lâu), báo chủ sản phẩm trong ngày, làm theo [data-policy.md](data-policy.md) mục 7.
4. Sau khi sửa: thêm test tái hiện (bắt buộc theo bug-workflow), ghi biên bản ngắn vào Bug.

## 6. Danh sách trước pilot với dữ liệu thật

- [ ] Chính sách dữ liệu được chủ sản phẩm duyệt ([data-policy.md](data-policy.md), bảng duyệt cuối tệp).
- [ ] Sao lưu và thử khôi phục thành công một lần, có biên bản (SCRUM-217, NFR-06).
- [ ] Ảnh bìa quiz, ảnh đại diện ở Cloudflare R2 **không nằm trong bản sao lưu của Supabase** (ADR-0012): biên bản sao lưu, khôi phục ghi riêng cách sao lưu bucket R2 và cách khôi phục (mục [Sao lưu ảnh bìa ở R2](#sao-lưu-ảnh-bìa-ở-r2)), hoặc ghi rõ chấp nhận mất ảnh xoá nhầm.
- [x] Bộ e2e chạy với `E2E_STRICT=true` không còn kiểm tra nào chờ endpoint ([testing/e2e.md](../testing/e2e.md)); CI bật từ 11/11/2026.
- [ ] Kịch bản mất mạng, lệch đồng hồ đạt ([testing/network-and-clock.md](../testing/network-and-clock.md)); đo tải đạt NFR-01 (SCRUM-54).
- [ ] Render production ở gói không ngủ; SMTP riêng cho Supabase Auth và email mời trên `classail-prod`.
- [ ] Production dựng xong theo [production.md](../production.md) mục 1: dự án Supabase `classail-prod` chưa từng chạy seed, khoá `sb_secret_…` chỉ người trực giữ, không đặt `NEXT_PUBLIC_DEV_LOGIN_PASSWORD` hay `AUTH_DEV_BYPASS`.
- [ ] Người trực có quyền vào Render, Supabase, Vercel, Cloudflare, Sentry; ngoài người trực không ai có quyền vào production ([data-policy.md](data-policy.md) mục 5).
- [ ] Nhật ký thao tác quan trọng đã có (mục 7).
- [ ] Chấm tự luận có AI: dự án Google Cloud của `GEMINI_API_KEY` đã bật Cloud Billing (Gemini API gói Paid Services, ADR-0007 mục "Điều khoản dữ liệu"); chưa bật thì để trống `GEMINI_API_KEY` trên môi trường dùng thật.
- [ ] Giới hạn tần suất, CAPTCHA, Sentry và `health-check` đã bật trên môi trường dùng thật, thử theo mục 8.
- [ ] Cloudflare cho production theo [cloudflare.md](cloudflare.md): bản ghi `@`, `www`, `admin`, `api`; header bí mật và `TRUSTED_EDGE`; WAF chặn dò tệp và Swagger; DNSSEC đã Active.

### Backup database staging

Xác minh ngày 09/12/2026 trên Supabase Dashboard: `classail-staging` đang dùng gói Free và mục **Database → Backups** chưa có bản sao lưu. Nhóm dự kiến nâng tổ chức Supabase lên Pro trước khi dùng dữ liệu thật. Gói Pro có backup database hằng ngày, giữ 7 ngày; việc nâng gói sẽ cung cấp backup tự động cho staging nhưng **không thay thế lần thử khôi phục** trong checklist trên. Xem [Database Backups của Supabase](https://supabase.com/docs/guides/platform/backups).

Sau khi nâng gói:

1. Mở **Database → Backups**, xác nhận có backup gần nhất trong 24 giờ và thời hạn khôi phục là 7 ngày.
2. Thử khôi phục vào một dự án tạm riêng, không ghi đè `classail-staging`. Nếu lựa chọn **Restore to a new project** khả dụng, dùng lựa chọn đó; nếu không, tạo một bản dump logic và khôi phục vào database tạm.
3. Ghi thời điểm bắt đầu/kết thúc, thời gian khôi phục và số dòng của `accounts`, `org_members`, `classes`, `class_members`, `quizzes`, `assignments` và `live_sessions`.
4. Kiểm tra API kết nối tới database đã khôi phục qua `/api/v1/health`, đăng nhập bằng tài khoản seed staging và mở được quiz, lớp của tài khoản đó.
5. Sau khi lưu biên bản, xoá dự án/database tạm và xác nhận thao tác thành công. Không khôi phục trực tiếp lên staging để thử.

Backup database không bao gồm object của Supabase Storage. Trước khi dùng dữ liệu thật, phải có quy trình sao lưu riêng cho object trong bucket. Backup hằng ngày cũng có thể mất các thay đổi kể từ lần backup gần nhất; nếu cần khôi phục chi tiết hơn thì cần đánh giá PITR và chi phí riêng.

### Sao lưu ảnh bìa ở R2

Đề xuất, chờ chủ dự án duyệt. R2 không tự sao lưu và không nằm trong bản sao lưu của Supabase (ADR-0012). Người trực chép ảnh bìa về máy mình bằng [rclone](https://developers.cloudflare.com/r2/examples/rclone/) **mỗi tuần một lần và trước mỗi lần phát hành**.

Chỉ chép tiền tố `quiz-covers/`, **không chép `avatars/`**. Ảnh đại diện là dữ liệu cá nhân, xoá tài khoản thì phải mất hẳn ([data-policy.md](data-policy.md)); bản sao lưu sẽ giữ lại ảnh đã xoá. Mất ảnh đại diện thì giao diện về chữ cái đầu của tên và người dùng tải lại.

Chuẩn bị một lần:

1. Cloudflare → **R2 → Manage API tokens → Create API token**: quyền **Object Read only**, chỉ áp cho bucket `classail-prod`. Đây là khoá riêng cho sao lưu, không dùng lại khoá của API.
2. Cài rclone (`brew install rclone`), chạy `rclone config`, tạo remote tên `classail-prod-r2`: loại `s3`, provider `Cloudflare`, endpoint `https://<account id>.r2.cloudflarestorage.com`, `acl = private`, `no_check_bucket = true` (khoá chỉ có quyền trên object nên cần dòng này). Dán khoá vào `rclone config` trên máy, không gửi qua chat, không ghi vào repo.
3. Đặt mật khẩu cho tệp cấu hình của rclone (`rclone config` → **Set configuration password**).

Mỗi lần sao lưu:

```bash
rclone copy classail-prod-r2:classail-prod/quiz-covers ~/classail-backup/quiz-covers
```

```bash
rclone check classail-prod-r2:classail-prod/quiz-covers ~/classail-backup/quiz-covers --one-way
```

`rclone copy` không xoá tệp ở nơi nhận, nên ảnh bị xoá nhầm trên R2 vẫn còn trong bản chép. Không dùng `rclone sync`: lệnh đó xoá theo. `rclone check --one-way` báo `0 differences found` là bản chép đủ.

Khôi phục khi mất ảnh trên R2:

1. Tạo khoá **Object Read & Write** tạm cho bucket `classail-prod` và một remote rclone riêng tên `classail-prod-r2-ghi`.
2. Chạy thử với `--dry-run`, xem danh sách tệp, rồi chạy thật:

   ```bash
   rclone copy ~/classail-backup/quiz-covers classail-prod-r2-ghi:classail-prod/quiz-covers --dry-run
   ```

3. Mở vài quiz có ảnh bìa để kiểm. Đường dẫn trong database không đổi nên ảnh hiện lại ngay.
4. Xoá khoá tạm trên Cloudflare và remote vừa tạo.

Giới hạn: mất tối đa các ảnh tải lên từ lần sao lưu gần nhất. Quiz đã xoá hoặc đã đổi ảnh bìa thì ảnh cũ trên R2 không còn chỗ nào dùng; khôi phục cả thư mục sẽ đưa chúng trở lại thành tệp thừa. Thử khôi phục một lần trên staging trước khi có dữ liệu thật và ghi vào biên bản sao lưu.

## 7. Nhật ký thao tác quan trọng (NFR-07)

NFR-07 yêu cầu ghi được chủ thể, hoạt động và thời điểm của thao tác quan trọng để điều tra sai lệch, và giới hạn người xem log.

Mỗi thao tác trong bảng dưới phát `EVENTS.auditAction` sau khi ghi thành công. `infrastructure/audit/audit.listener.ts` chạy bất đồng bộ và ghi một dòng `audit_logs` gồm `actor_id`, `action` (danh sách `AUDIT_ACTIONS` ở `@classail/contracts`), `target_id`, `org_id`, `at` từ đồng hồ máy chủ. Không ghi email, tên, đáp án, ghi chú báo cáo hoặc token; lỗi ghi chỉ log action, không log payload hay lỗi Prisma thô. Chưa cấu hình database thì bỏ qua; lỗi audit không làm thất bại thao tác chính. Đây là ghi best effort: tiến trình dừng hoặc DB lỗi có thể mất sự kiện, không có cơ chế phát lại.

`target_id` là tài nguyên bị thay đổi: thành viên tổ chức cho lời mời/đổi vai trò/loại thành viên, tài khoản cho kích hoạt/xoá tài khoản, lớp cho thao tác roster, participant cho loại người chơi; các thao tác còn lại dùng ID quiz/bài giao/bài giấy/buổi thi/phiên live. `org_id` lấy từ tài nguyên hoặc lớp liên quan; quiz cá nhân, live mở và bài giao link dùng null. Live tự kết thúc (hết giờ hoặc người cuối trả lời xong) và gửi lại kích hoạt qua route công khai dùng `actor_id = null`. Thao tác lặp không thay đổi trạng thái và cập nhật đồng thời không thắng không phát thêm sự kiện.

Bảng bật RLS. Quản trị nền tảng (mục 7.1) xem và lọc nhật ký ở trang `/platform/audit` (API `GET /platform-admin/audit-logs`, lọc hành động, tổ chức, khoảng thời gian; chỉ trả id, không trả email hay tên). Tra cứu sâu hơn thì người trực đọc trên Supabase SQL Editor bằng quyền vận hành. Ví dụ tra cứu có tham số tài nguyên và khoảng thời gian rõ ràng:

```sql
SELECT actor_id, action, target_id, org_id, at
FROM audit_logs
WHERE target_id = '00000000-0000-4000-8000-000000000001'::uuid
  AND at >= now() - interval '7 days'
ORDER BY at DESC;
```

Chính sách giữ 12 tháng và tác vụ xoá log định kỳ còn cần chốt. Các cột nghiệp vụ (`published_at`, `opened_at`, `closed_at`, `started_at`, `ended_at`, `responded_at`) vẫn là nguồn trạng thái hiện hành; số lượt bị chốt đọc từ bài giao/lượt làm, không ghi thêm vào payload audit.

| Nhóm                | Action                                                                                                                                                                                                                                                                                                               |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tổ chức / tài khoản | `org.invite`, `org.invite_resend`, `org.invite_accept`, `org.invite_decline`, `org.member_role_change`, `org.member_remove`, `account.activate`, `account.delete`                                                                                                                                                    |
| Quiz                | `quiz.publish` (gồm bản sửa), `quiz.visibility_change`, `quiz.delete`                                                                                                                                                                                                                                                |
| Kiểm duyệt          | `quiz.public_hide`, `quiz.public_unhide`, `quiz.moderation_approve`, `quiz.moderation_reject`, `quiz.reports_dismiss`                                                                                                                                                                                                |
| Lớp                 | `class.create`, `class.code_reset`, `class.archive`, `class.unarchive`, `class.learner_remove`, `class.roster_import`, `class.learner_add`                                                                                                                                                                           |
| Bài giao / bài giấy | `assignment.create`, `assignment.update`, `assignment.reopen`, `assignment.close`, `assignment.regrade`, `attempt.violation_lock`, `paper_exam.publish`                                                                                                                                                              |
| Buổi thi            | `exam_seating.finish`, `exam_seating.reopen`                                                                                                                                                                                                                                                                         |
| Live                | `live.create`, `live.start`, `live.next_question`, `live.end`, `live.participant_kick`, `live.regrade`                                                                                                                                                                                                               |
| Giải đấu            | `tournament.create`, `tournament.round_add`, `tournament.round_start`, `tournament.eliminate`, `tournament.end`                                                                                                                                                                                                      |
| Quản trị hệ thống   | `org.suspend`, `org.unsuspend`, `org.plan_assign`, `account.plan_assign`, `plan.create`, `plan.update`, `account.suspend`, `account.unsuspend`, `notice.create`, `notice.update`, `notice.remove`, `lti.settings_update`, `lti.platform_create`, `lti.platform_update`, `lti.platform_verify`, `lti.platform_delete` |

Nhập roster ghi một `class.roster_import` sau transaction và `org.invite` cho từng tài khoản mới chờ kích hoạt. Gửi lại kích hoạt từ lớp cũng ghi `org.invite_resend`. Chuyển khỏi câu cuối chỉ ghi `live.end`; tự chuyển câu theo từng người ở chế độ AUTO không ghi `live.next_question`.

Ẩn quiz công khai vi phạm (RB-68): quản trị nền tảng làm ở mục Quản trị nền tảng trên web (F52), API ghi `quiz.public_hide` và `quiz.public_unhide`.

### 7.1 Quản trị nền tảng (F52, RB-98)

Quản trị nền tảng duyệt quiz AI nghi ngờ, xử lý báo cáo vi phạm, ẩn và bỏ ẩn quiz công khai; khác quản trị tổ chức (chỉ quản lý thành viên trong tổ chức). Không có màn cấp quyền: người trực đặt cờ trên Supabase (SQL Editor) cho tài khoản đã đăng ký, chỉ dùng email của đội vận hành:

```sql
UPDATE accounts SET is_platform_admin = true WHERE email = 'ops@hcmus.edu.vn';
-- Thu hồi:
UPDATE accounts SET is_platform_admin = false WHERE email = 'ops@hcmus.edu.vn';
```

Người đó đăng nhập lại (hoặc tải lại trang) để thấy mục Quản trị nền tảng ở thanh bên và menu tài khoản. Nên có ít nhất hai người để hàng chờ không bị dồn; quiz chờ duyệt lâu không tự công khai.

## 8. Bảo vệ và giám sát (F37, NFR-10, NFR-11, RB-70)

### 8.1 Giới hạn tần suất

API đếm theo `RATE_LIMITS` ở `libs/shared/contracts/src/lib/operations.ts` (`apps/api/src/common/http/rate-limit.ts`). Vượt ngưỡng trả `429 RATE_LIMITED` kèm header `Retry-After` (giây); web hiện "Bạn thao tác quá nhanh, thử lại sau N giây".

| Khoá               | Ngưỡng           | Đếm theo                 | Route                                                                                                                                             |
| ------------------ | ---------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `joinRoom`         | 20 lần / 1 phút  | IP, chỉ lần bị lỗi       | `GET /live-rooms/{pin}`, `POST /live-sessions/{id}/participants`                                                                                  |
| `importFile`       | 10 lần / 10 phút | Tài khoản                | Xem trước và nhập sinh viên vào lớp, xem trước và nhập câu hỏi vào quiz                                                                           |
| `uploadPaperSheet` | 120 lần / 1 phút | Tài khoản                | Tải ảnh phiếu, tệp PDF phiếu của bài giấy; tải trang bài tự luận                                                                                  |
| `resendEmail`      | 5 lần / 1 giờ    | IP cho route công khai   | Bảo vệ các route gửi lại email kích hoạt công khai; route lớp/tổ chức dùng thêm bộ đếm bền vững tối đa 5 lần/giờ theo từng người nhận             |
| `reportQuiz`       | 10 lần / 1 giờ   | Tài khoản                | Báo cáo quiz công khai                                                                                                                            |
| `exportData`       | 3 lần / 1 giờ    | Tài khoản                | Tải dữ liệu tài khoản                                                                                                                             |
| `uploadAvatar`     | 20 lần / 1 giờ   | Tài khoản                | `PUT /me/avatar/image`                                                                                                                            |
| `exportSeatingPdf` | 30 lần / 10 phút | Tài khoản                | `GET /exam-seatings/{seatingId}/pdf`                                                                                                              |
| `joinClass`        | 20 lần / 1 phút  | IP, chỉ lần bị lỗi       | `GET /class-enrollments/{code}`, `POST /class-enrollments`                                                                                        |
| `publishQuiz`      | 30 lần / 1 giờ   | Tài khoản                | Xuất bản quiz, xuất bản bản sửa, bật hay tắt công khai (bật công khai gọi AI kiểm duyệt)                                                          |
| `recordPlay`       | 60 lần / 10 phút | Tài khoản, khách theo IP | `POST /public-quizzes/{id}/plays` (ghi lượt chơi quiz công khai)                                                                                  |
| `ltiLaunch`        | 30 lần / 1 phút  | IP, chỉ lần bị lỗi       | `GET, POST /lti/login`, `POST /lti/launch`, `POST /lti/tickets/redeem`, `POST /lti/launches/preview`, `POST /lti/launches/open` (LMS mở Classail) |
| `saveLms`          | 20 lần / 10 phút | Tài khoản                | `POST /lti/platforms`, `PATCH /lti/platforms/{id}` (LMS của tôi; mỗi lần lưu máy chủ tra tên miền)                                                |
| `createLive`       | 20 lần / 10 phút | Tài khoản, chỉ lần tạo   | `POST /live-sessions` (mở phòng live; vào lại phòng CHỜ cũ trả `200`, không tính)                                                                 |

- `joinRoom`, `joinClass` và `ltiLaunch` chỉ tính lần gọi bị lỗi 4xx (PIN hay mã lớp sai, phòng đã đóng, lớp đã lưu trữ) để chặn dò mã mà cả lớp dùng chung một Wi-Fi (một IP) vẫn vào được.
- `createLive` chỉ tính lần tạo phòng mới (`201`): bấm Chơi lại trên quiz công khai trả phòng CHỜ cũ (`200`) không tính (RB-129). Kiểm số đếm trước rồi tăng sau khi tạo, nên vài request song song có thể vượt ngưỡng một chút.
- Quy tắc đếm mọi lần gọi tăng bộ đếm trước rồi mới kiểm (một thao tác nguyên tử: `INCR` trong `MULTI` ở Redis), nên nhiều request song song cũng chỉ đúng `limit` lần qua (SCRUM-286).
- Route theo tài khoản mà người gọi chưa đăng nhập (trang kích hoạt) thì đếm theo IP.
- Render đặt `TRUST_PROXY=1` để API lấy IP thật từ `X-Forwarded-For`; không đặt thì mọi người gọi bị coi là một IP (IP của proxy). Từ SCRUM-286, `NODE_ENV=production` mà thiếu `TRUST_PROXY` (hay đặt 0) thì API báo lỗi và không khởi động.
- Cloudflare đứng trước API chỉ thêm lớp ngoài: chặn dò tệp, giới hạn theo IP với ngưỡng cao hơn nhiều so với một phòng học ([cloudflare.md](cloudflare.md) mục 5). Ngưỡng của bảng trên vẫn là giới hạn chính.
- API sau Cloudflare (F82, [production.md](../production.md) mục 1.2b): `TRUSTED_EDGE=cloudflare` để IP lấy từ `CF-Connecting-IP` (không thì cả nước dùng chung vài IP máy chủ Cloudflare), `EDGE_SECRET` để chặn gọi thẳng vào `onrender.com` (`403 EDGE_REQUIRED`, trừ `/api/v1/health`).
- Có `REDIS_URL` (Render Key Value, ADR-0008) thì bộ đếm ở Redis: dùng chung giữa các instance, không mất khi khởi động lại; Redis lỗi thì tạm cho qua. Không có `REDIS_URL` thì bộ đếm nằm trong bộ nhớ của tiến trình (máy dev).
- Đổi ngưỡng: sửa `RATE_LIMITS` (cần chủ dự án duyệt, contracts), cập nhật bảng này.

### 8.2 CAPTCHA (Cloudflare Turnstile)

Supabase Auth kiểm CAPTCHA ở **đăng nhập, đăng ký, quên mật khẩu và gửi lại email xác minh**. Web gắn ô Turnstile vào cả bốn form khi có `NEXT_PUBLIC_TURNSTILE_SITE_KEY`.

Bật theo đúng thứ tự, không thì không ai đăng nhập được:

1. Cloudflare → **Turnstile → Add widget**: tên `classail-staging`, hostname là tên miền web (Vercel), chế độ **Managed**. Chép **Site Key** và **Secret Key**.
2. Vercel → `NEXT_PUBLIC_TURNSTILE_SITE_KEY` = Site Key, deploy lại web; mở trang đăng nhập thấy ô kiểm tra.
3. Supabase → **Authentication → Attack Protection → Enable CAPTCHA protection**, nhà cung cấp **Turnstile**, dán Secret Key.
4. Thử đăng nhập, đăng ký, quên mật khẩu trên web staging.

App giảng viên (Expo) chưa có ô CAPTCHA: bật CAPTCHA trên một dự án Supabase thì app đăng nhập vào dự án đó bị từ chối. Bản v1.0 chưa phát hành app (app thuộc v1.1), nên chỉ bật trên dự án mà app không dùng, hoặc thêm CAPTCHA cho app trước.

Tắt khẩn cấp (ô kiểm tra lỗi, người dùng không đăng nhập được): tắt ở Supabase trước (bước 3), rồi mới bỏ biến trên Vercel.

### 8.3 Theo dõi lỗi (Sentry)

- Hai dự án Sentry: `classail-api` (Node.js) và `classail-web` (Next.js), vùng dữ liệu chọn khi tạo tổ chức Sentry (ghi vào [data-policy.md](data-policy.md) mục 4).
- Render: `SENTRY_DSN` (DSN của `classail-api`), `SENTRY_ENVIRONMENT=staging`. Vercel: `NEXT_PUBLIC_SENTRY_DSN` (DSN của `classail-web`), `NEXT_PUBLIC_SENTRY_ENVIRONMENT=staging`. Bỏ trống thì không gửi gì.
- API chỉ gửi lỗi 5xx (lỗi ngoài dự kiến), không gửi lỗi nghiệp vụ 4xx. Web gửi lỗi chưa bắt được ở trình duyệt và lỗi làm hỏng cả trang.
- Không gửi email, tên, đáp án, token: tắt thu thập thông tin người dùng, cookie, header (API giữ `user-agent`), body request, query; web bỏ query và hash của URL (liên kết kích hoạt mang token), không ghi console và nội dung ô nhập.
- Góp ý, báo lỗi người dùng gửi từ web nằm ở Sentry → **User Feedback**, dự án `classail-web` (cách xử lý: [bug-workflow.md](../bug-workflow.md) mục 2.1). Web gửi bằng một client riêng (`apps/web/src/lib/feedback.ts`), chỉ gồm các trường đã ghi trong hộp góp ý. Bỏ trống `NEXT_PUBLIC_SENTRY_DSN` thì mục này mở ứng dụng thư tới `NEXT_PUBLIC_SUPPORT_EMAIL`; trống cả hai thì ẩn.
- Sentry → **Alerts**: tạo quy tắc "A new issue is created" gửi email người trực cho cả hai dự án.
- Kiểm tra sau khi bật: gọi một route lỗi 500 có chủ đích (ví dụ tạm đặt `DATABASE_URL` sai trên một bản xem trước) và mở một trang web rồi chạy `throw new Error('thử Sentry')` trong console của trình duyệt, thấy hai issue mới trên Sentry.

### 8.4 Kiểm tra `/health` định kỳ

- Workflow `health-check` (`.github/workflows/health-check.yml`) chạy mỗi 5 phút, gọi `/api/v1/health` của từng địa chỉ trong biến repo `HEALTH_CHECK_URLS` (Settings → Secrets and variables → Actions → **Variables**; nhiều địa chỉ cách nhau bằng dấu cách). Chưa đặt biến thì bỏ qua.
- Một địa chỉ không trả `"status":"ok"` và `"database":"up"` sau 5 lần thử cách nhau 60 giây (khoảng 5 phút) thì job đỏ; GitHub gửi email báo workflow lỗi cho người sửa lịch cron gần nhất. Người trực bật **Settings → Notifications → Actions** của tài khoản GitHub và theo dõi repo.
- Lịch cron của GitHub không đúng giờ: thực tế workflow chỉ chạy vài lần mỗi ngày (27 lần từ 22/11 đến 02/12/2026), nên không giữ được Render gói free thức và có thể bỏ lỡ sự cố ngắn. Cần API không ngủ thì dùng gói trả phí (`docs/staging.md` mục 5).
- Nhận email báo lỗi: xem mục 5 (Sự cố thường gặp), log Render và Supabase.
