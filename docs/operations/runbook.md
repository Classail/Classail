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

| Nguồn             | Ở đâu                                   | Có gì                                                                                |
| ----------------- | --------------------------------------- | ------------------------------------------------------------------------------------ |
| API               | Render → dịch vụ API → **Logs**         | Log NestJS: lỗi 5xx, cảnh báo database, email (`ConsoleMailService` in liên kết mời) |
| Database, Auth    | Supabase → **Logs** (Postgres, Auth)    | Truy vấn lỗi, đăng nhập, gửi email xác minh                                          |
| Web               | Vercel → dự án → **Logs**               | Lỗi build, lỗi render phía máy chủ                                                   |
| Deploy, migration | GitHub → **Actions** → `deploy-staging` | Build image, `prisma migrate deploy`, chờ health                                     |

Quy tắc (NFR-06, NFR-07):

- API không ghi mật khẩu, access token hay `participantToken` vào log; database chỉ lưu băm SHA-256 của token. Thêm log mới thì không đưa header `Authorization`, `X-Participant-Token`, body đăng nhập hay token kích hoạt (trường `activationToken` của sự kiện `invitation.created`).
- Chỉ người trực và người dự phòng có quyền xem log Render, Supabase, Vercel của staging. Thêm người vào các dashboard này phải được chủ dự án đồng ý và ghi vào bảng truy cập ở [data-policy.md](data-policy.md) mục 5.
- Log có thể chứa email, tên người dùng: không chép log ra kênh chat chung; cần chia sẻ thì cắt đúng dòng lỗi và che email.

## 5. Sự cố thường gặp

| Dấu hiệu                                   | Nguyên nhân hay gặp                                                                  | Cách xử lý                                                                                                    |
| ------------------------------------------ | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| Render báo deploy lỗi, API không khởi động | Thiếu biến môi trường bắt buộc ở production (API kiểm tra lúc khởi động)             | Đọc dòng lỗi đầu tiên trong log, bổ sung biến trên Render (`docs/staging.md` mục 1.3)                         |
| `/health` báo `"database":"down"`          | Dự án Supabase bị tạm dừng, sai chuỗi kết nối, hết kết nối pooler                    | Mở Supabase dashboard, khôi phục dự án nếu bị dừng; kiểm tra `DATABASE_URL` dùng Transaction pooler cổng 6543 |
| Trình duyệt báo lỗi CORS                   | Địa chỉ web không có trong `WEB_ORIGIN`                                              | Thêm địa chỉ (cả bản xem trước của Vercel nếu cần) vào `WEB_ORIGIN` trên Render, deploy lại                   |
| Mọi request trả 401                        | Sai `SUPABASE_JWKS_URL` hoặc dự án Supabase của web khác của API                     | So `NEXT_PUBLIC_SUPABASE_URL` trên Vercel với `SUPABASE_URL` trên Render                                      |
| Màn live không tự cập nhật, phải tải lại   | Socket.IO không nối được: sai địa chỉ API, proxy chặn WebSocket                      | Xem tab Network của trình duyệt (`/socket.io`); dữ liệu vẫn lấy được qua REST khi tải lại (ADR-0003)          |
| Người được mời không nhận email            | API đang dùng `ConsoleMailService`; Supabase Auth gói free giới hạn số email mỗi giờ | Lấy liên kết trong log Render và gửi thủ công; cấu hình SMTP trước pilot                                      |
| Workflow deploy đỏ ở bước migration        | Migration lỗi trên dữ liệu staging                                                   | Không sửa migration đã áp; viết migration mới sửa lỗi; API vẫn chạy bản cũ                                    |
| Sai điểm, lộ dữ liệu, chặn luồng chính     | Lỗi nghiệp vụ                                                                        | Mục 5.1                                                                                                       |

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

## 7. Nhật ký thao tác quan trọng (NFR-07)

NFR-07 yêu cầu ghi được chủ thể, hoạt động và thời điểm của thao tác quan trọng để điều tra sai lệch, và giới hạn người xem log.

**Hiện có:** database giữ dấu vết của phần lớn thao tác qua các cột thời gian và người thực hiện: `quizzes.published_at`, `assignments.opened_at`, `closed_at`, `attempts.submitted_at`, `closed_at`, `live_sessions.started_at`, `ended_at`, `live_answers.answered_at`, `org_members.invited_by_id`, `invited_at`, `responded_at`. Truy vấn các cột này đủ để trả lời "ai nộp lúc nào", "bài đóng lúc nào", "ai mời ai".

**Còn thiếu:** không ghi được ai đổi vai trò hay loại thành viên, ai đổi mã lớp, ai loại người tham gia live, và lịch sử thay đổi (database chỉ giữ trạng thái cuối).

**Đã chốt (BRD v0.8 RB-69, SCRUM-171):** mỗi thao tác trong bảng dưới phát `EVENTS.auditAction` (`apps/api/src/common/events.ts`) sau khi ghi thành công; `infrastructure/audit/audit.listener.ts` ghi một dòng vào bảng `audit_logs` gồm `actor_id`, `action` (danh sách `AUDIT_ACTIONS` ở `@aquora/contracts`), `target_id`, `org_id`, `at`. Không ghi email, tên, đáp án hay token. Bảng bật RLS, không có endpoint: chỉ người trực đọc trên Supabase (SQL Editor). Giữ 12 tháng ([Cần chốt]). Phần ghi do F38 (SCRUM-176) làm.

Ẩn quiz công khai vi phạm (RB-68): đội vận hành đặt `quizzes.public_hidden_at` và ghi `quiz.public_hide` (bỏ ẩn: đặt null, ghi `quiz.public_unhide`); cách chạy viết ở đây khi F38 xong.

| Nhóm     | Thao tác cần ghi                                                                            |
| -------- | ------------------------------------------------------------------------------------------- |
| Tổ chức  | Mời, gửi lại lời mời, chấp nhận, từ chối, đổi vai trò, loại thành viên, kích hoạt tài khoản |
| Quiz     | Xuất bản, xuất bản bản sửa, bật hoặc tắt công khai, xoá                                     |
| Lớp      | Tạo, đổi mã, lưu trữ, loại người học                                                        |
| Bài giao | Giao bài, đóng bài (kèm số lượt bị chốt)                                                    |
| Live     | Tạo phiên, bắt đầu, chuyển câu, kết thúc, loại người tham gia                               |
