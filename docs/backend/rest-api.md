# REST API của Aquora (v1)

- Trạng thái: **đã chốt** (07/11/2026, cùng ADR-0002). Kiểu request/response nằm ở `libs/shared/contracts`.
- Task Jira: SCRUM-89 (quy ước chung), SCRUM-90 đến SCRUM-96 (từng nhóm)
- Mọi endpoint dưới đây đã có route trong controller và hiện trên Swagger tại `http://localhost:3333/api/docs`; endpoint chưa làm trả `501 NOT_IMPLEMENTED`. Thay đổi endpoint phải sửa tài liệu này và `@aquora/contracts` trong cùng PR.

## 1. Quy ước chung

### Địa chỉ và tên tài nguyên

- Gốc: `/api/v1`. Phiên bản nằm trên URL; thay đổi phá vỡ tương thích thì mở `/api/v2`.
- Tài nguyên là danh từ số nhiều, chữ thường, nối bằng gạch ngang: `/quizzes`, `/live-sessions`, `/class-enrollments`.
- Lồng tối đa một cấp: `/classes/{classId}/members/{accountId}`. Sâu hơn thì đưa tài nguyên con ra gốc (`/attempts/{attemptId}`).
- Tài nguyên của người đang đăng nhập nằm dưới `/me`: `/me/classes`, `/me/notifications`.
- ID là UUID. JSON dùng camelCase. Thời gian theo ISO 8601 UTC, ví dụ `2026-11-07T08:00:00.000Z`.

### Phương thức

| Phương thức | Ý nghĩa                                                      | Thành công                                        |
| ----------- | ------------------------------------------------------------ | ------------------------------------------------- |
| `GET`       | Đọc, không đổi dữ liệu                                       | `200`                                             |
| `POST`      | Tạo tài nguyên mới                                           | `201` kèm header `Location` và tài nguyên vừa tạo |
| `PUT`       | Ghi đè toàn bộ hoặc ghi idempotent (gọi lặp ra cùng kết quả) | `200`                                             |
| `PATCH`     | Sửa một phần                                                 | `200`                                             |
| `DELETE`    | Xoá                                                          | `204`, không có body                              |

**Chuyển trạng thái** không thuần CRUD (xuất bản, bắt đầu live, đóng bài, nộp bài, chấp nhận lời mời) dùng `POST` tới một tài nguyên điều khiển là động từ: `POST /quizzes/{id}/publish`, `POST /live-sessions/{id}/start`. Đây là ngoại lệ duy nhất cho phép động từ trên URL. Chuyển sai trạng thái trả `409`.

### Danh sách, phân trang, lọc, sắp xếp

- Tham số: `page` (từ 1, mặc định 1), `pageSize` (mặc định 20, tối đa 100), `sort` (tên trường, thêm `-` để giảm dần, ví dụ `sort=-updatedAt`), `q` (tìm theo chữ), lọc theo trường cụ thể (`status=PUBLISHED`).
- Response:

```json
{
  "data": [{ "id": "…", "title": "Cây AVL và cây đỏ-đen" }],
  "meta": { "page": 1, "pageSize": 20, "total": 57 }
}
```

- Một tài nguyên đơn trả thẳng đối tượng, không bọc thêm.

### Xác thực

- Người dùng có tài khoản: `Authorization: Bearer <access token của Supabase>`. Đăng ký, đăng nhập, xác minh email, quên và đặt lại mật khẩu do frontend gọi thẳng Supabase Auth; API không có các endpoint này.
- Khách tham gia live: khi vào phòng nhận `participantToken`, các lời gọi sau gửi `X-Participant-Token: <token>`. Token chỉ có hiệu lực trong phiên đó.
- Route mở (không cần đăng nhập) ghi **Mở** ở cột Quyền trong bảng mục 2.

### Lỗi

Mọi lỗi trả `Content-Type: application/problem+json` theo RFC 9457, có thêm `code` (mã máy đọc được) và `errors` (lỗi theo trường):

```json
{
  "type": "https://aquora.vn/errors/validation-failed",
  "title": "Dữ liệu chưa hợp lệ",
  "status": 400,
  "code": "VALIDATION_FAILED",
  "detail": "Có 2 trường chưa hợp lệ.",
  "errors": [
    {
      "field": "questions[2].options[3]",
      "message": "Lựa chọn không được để trống."
    }
  ]
}
```

| HTTP  | Khi nào                                             | Ví dụ `code`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ----- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `400` | Dữ liệu vào sai định dạng                           | `VALIDATION_FAILED`, `ACCOUNT_DELETE_CONFIRM_MISMATCH` (RB-63)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `401` | Thiếu hoặc sai token                                | `UNAUTHENTICATED`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `403` | Đã đăng nhập nhưng không có quyền                   | `NOT_OWNER` (RB-19), `ADMIN_ACCOUNT_ONLY`, `ORG_ROLE_REQUIRED` (RB-43, RB-46), `TERMS_NOT_ACCEPTED` (RB-62), `QUIZ_REPORT_OWN` (RB-67), `QUIZ_RATING_NOT_ALLOWED` (RB-102), `ACCOUNT_SUSPENDED` (tài khoản bị quản trị nền tảng khoá: mọi request có token, kể cả route mở, RB-118)                                                                                                                                                                                                                                                                                       |
| `404` | Không tìm thấy                                      | `QUIZ_NOT_FOUND`, `ROOM_NOT_FOUND`, `PAPER_EXAM_NOT_FOUND`, `PAPER_SHEET_NOT_FOUND`, `SUBJECT_NOT_FOUND`, `LTI_PLATFORM_NOT_FOUND`                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `409` | Trạng thái hiện tại không cho phép                  | `ASSIGNMENT_CLOSED`, `LIVE_ALREADY_STARTED`, `LIVE_NOT_ENDED`, `LIVE_MODE_MISMATCH`, `ANSWER_LOCKED`, `VERSION_CONFLICT`, `PAPER_EXAM_LOCKED`, `PAPER_SHEETS_NEED_REVIEW`, `SUBJECT_CODE_TAKEN`, `STUDENT_ALREADY_LINKED`, `STUDENT_ALREADY_JOINED`, `LIVE_ROOM_FULL` (phòng đủ 120 người, RB-100), `TERMS_VERSION_OUTDATED`, `ACCOUNT_DELETE_BLOCKED`, `QUIZ_ALREADY_REPORTED`, `QUIZ_PUBLIC_BLOCKED`, `ACCEPTED_ANSWER_EXISTS` (RB-104), `STUDENT_ID_CONFLICT`, `CLASS_MEMBER_EXISTS` (RB-106), `ORG_NAME_EXISTS` (tên tổ chức trùng, BR-ORG-01), `LTI_PLATFORM_EXISTS` |
| `410` | Liên kết đã hết hạn                                 | `INVITATION_EXPIRED`, `ACTIVATION_EXPIRED`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `422` | Vi phạm quy tắc nghiệp vụ dù dữ liệu đúng định dạng | `QUIZ_INVALID` (RB-01, RB-02), `LAST_ADMIN`, `ACCOUNT_IN_USE` (RB-44), `ORG_MEMBER_LIMIT`, `PAPER_EXAM_TOO_MANY_QUESTIONS`, `PAPER_SHEET_UNREADABLE`, `QUIZ_COVER_INVALID` (RB-101), `QUESTION_NOT_FILL_IN` (RB-104)                                                                                                                                                                                                                                                                                                                                                      |
| `429` | Gọi quá nhiều lần                                   | `RATE_LIMITED` (ngưỡng `RATE_LIMITS` ở contracts, header `Retry-After`, RB-70; route có giới hạn: `docs/operations/runbook.md` mục 8.1), `ACTIVATION_RESEND_LIMIT` (RB-57)                                                                                                                                                                                                                                                                                                                                                                                                |
| `503` | Dịch vụ phụ thuộc chưa sẵn sàng                     | `DATABASE_NOT_CONFIGURED`, `AUTH_NOT_CONFIGURED`, `FILE_STORAGE_UNAVAILABLE` (kho ảnh phiếu, ảnh bìa quiz), `LTI_DISABLED` (tích hợp LMS đang tắt, ADR-0013)                                                                                                                                                                                                                                                                                                                                                                                                              |

Danh sách mã lỗi đặt ở `@aquora/contracts` (`ERROR_CODES`) để frontend hiện đúng thông báo tiếng Việt. `type` là `https://aquora.vn/errors/` cộng mã viết thường, nối bằng gạch ngang. Ví dụ cho từng loại lỗi (nghiệp vụ, lỗi theo trường, trường lạ, 501 của hàm còn TODO, 500 không lộ chi tiết): `apps/api/src/common/errors/problem-details.filter.spec.ts`.

### Ghi đồng thời và gửi lặp

- **Lưu đáp án bài tự làm** dùng `PUT` (idempotent) kèm `version` của lượt làm; version cũ hơn trên máy chủ trả `409 VERSION_CONFLICT`; frontend tải lại `GET /attempts/{id}` để có trạng thái mới nhất rồi báo người học (S-08, RB-13). Câu chọn một dùng `{ "choice": 0 }`; các dạng còn lại dùng `{ "response": { "choices": [0, 2] } }`, `{ "response": { "text": "..." } }`, `{ "response": { "order": [1, 0, 2] } }` hoặc `{ "response": { "matches": [1, 0, null] } }`.
- **Trả lời live** dùng `PUT …/answers/{questionIndex}`: lần đầu ghi nhận, lần sau trả lại đúng kết quả lần đầu, không cộng điểm (RB-09, RB-10). Sau mốc hết giờ của máy chủ trả `409 ANSWER_LOCKED` (RB-26).
- **Chuyển câu live** gửi `{ "fromIndex": <câu đang mở> }`; máy chủ chỉ chuyển khi khớp câu đang mở, nên bấm lặp không bỏ qua câu (AC-03).
- **Timer:** response có `serverTime` để frontend tính thời gian còn lại theo giờ máy chủ, không theo giờ máy người dùng (NFR-09).

### Response

- Kiểu response của từng endpoint nằm ở `@aquora/contracts` và hiện trên Swagger theo kiểu trả về của controller.
- Tạo mới (`POST` tạo tài nguyên) trả tài nguyên vừa tạo. Thao tác chuyển trạng thái trả tài nguyên sau khi đổi (ví dụ `POST /quizzes/{id}/publish` trả `QuizDetail`, `POST /live-sessions/{id}/start` trả `LiveHostView`).
- Không có body thì trả `204`: `DELETE`, `PATCH /attempts/{id}`, `POST /me/notifications/mark-all-read`, `POST /public-quizzes/{id}/plays`.
- `POST /class-enrollments` trả `200` kèm `alreadyMember` (vào lặp không tạo trùng), không trả `201`.
- Trả mảng, không phân trang (số lượng nhỏ): `GET /me/classes`, `GET /me/assignments`, `GET /classes/{id}/members`, `GET /live-sessions/{id}/participants`.

## 2. Danh sách endpoint

Cột **Quyền**: Mở (không cần đăng nhập), Đăng nhập (mọi tài khoản), Chủ sở hữu, GV-TC (vai trò Giảng viên trong tổ chức), NH-TC (vai trò Người học trong tổ chức), QT (tài khoản quản trị tổ chức), Khách (`X-Participant-Token`).

### Health (E1)

| Phương thức | Đường dẫn | Quyền | Việc                               |
| ----------- | --------- | ----- | ---------------------------------- |
| GET         | `/health` | Mở    | Trạng thái API và kết nối database |

### Accounts, notifications (E2, SCRUM-90)

| Phương thức | Đường dẫn                            | Quyền     | Việc                                                                                                | Màn, quy tắc       |
| ----------- | ------------------------------------ | --------- | --------------------------------------------------------------------------------------------------- | ------------------ |
| GET         | `/me`                                | Đăng nhập | Hồ sơ, các tổ chức và vai trò, giao diện được dùng (`modes`)                                        | C-07; RB-43, RB-46 |
| PATCH       | `/me`                                | Đăng nhập | Đổi tên hiển thị                                                                                    | C-07; BR-TEA-01    |
| PATCH       | `/me/preferences`                    | Đăng nhập | Lưu giao diện `theme` (`LIGHT`, `DARK`, `SYSTEM`), ngôn ngữ `locale` (`VI`, `EN`); trả `MeResponse` | C-07; RB-96, RB-97 |
| PUT         | `/me/active-organization`            | Đăng nhập | Chọn tổ chức đang làm việc                                                                          | C-07; RB-31        |
| GET         | `/me/invitations`                    | Đăng nhập | Lời mời đang chờ gửi tới tôi                                                                        | N-01; BR-ORG-04    |
| GET         | `/me/notifications`                  | Đăng nhập | Thông báo (lọc `unread=true`)                                                                       | N-01               |
| PATCH       | `/me/notifications/{notificationId}` | Đăng nhập | Đánh dấu đã đọc                                                                                     | N-01               |
| POST        | `/me/notifications/mark-all-read`    | Đăng nhập | Đánh dấu tất cả đã đọc                                                                              | N-01               |

Lựa chọn cá nhân (F55, F54, BRD v1.0 RB-96, RB-97, DR-27): `GET /me` có thêm `theme` (mặc định `SYSTEM`) và `locale` (mặc định `VI`). Thông báo lỗi máy chủ (`detail`, lỗi theo trường) vẫn tiếng Việt; web tiếng Anh hiện câu theo `code` (`libs/shared/web-core/src/i18n/errors.ts`). Thông báo trong ứng dụng (`title`, `text`) được viết theo `locale` của người nhận lúc tạo (chữ đặt cạnh nơi tạo: `NotificationsService`, `PlatformAdminService`); tên do người dùng đặt và lý do quản trị nền tảng nhập giữ nguyên văn. Đổi ngôn ngữ sau đó không dịch lại thông báo cũ. Web áp lựa chọn của tài khoản khi tải `/me` và nhớ ở trình duyệt để lần tải sau không nháy sáng. Khách không có nút đổi: ngôn ngữ theo trình duyệt (tiếng Việt hoặc tiếng Anh, ngôn ngữ khác hiện tiếng Anh), giao diện Theo máy. Tự đăng ký thì web gửi ngôn ngữ đang hiển thị trong metadata đăng ký (`locale` = `VI` hoặc `EN`), trigger tạo `accounts` ghi vào `locale` (SCRUM-320); tài khoản do tổ chức hay lớp tạo hộ giữ `VI`.

Quyền dữ liệu cá nhân (F36, BRD v0.8 BR-14, RB-62 đến RB-66). `GET /me` có thêm `termsAcceptedVersion` và `mustAcceptTerms`: `mustAcceptTerms = true` thì web chặn trang làm việc, hiện trang điều khoản và gọi `POST /me/terms-acceptance`. Phiên bản hiện hành: `LEGAL_TERMS_VERSION` ở contracts. API cũng chặn mọi request có phiên đăng nhập chưa đồng ý bằng `403 TERMS_NOT_ACCEPTED`; chỉ cho qua `GET /me`, `POST /me/terms-acceptance`, `GET /me/deletion-check`, `DELETE /me` và `GET /me/export` để người dùng xem điều khoản, đồng ý hoặc thực hiện quyền dữ liệu (RB-62). Tài khoản chưa đồng ý không bắt tay Socket.IO với tư cách chủ phiên; kết nối khách live không gửi token vẫn hoạt động. Web xử lý `TERMS_NOT_ACCEPTED` chung ở lớp gọi API (`setApiErrorHandler` trong `@aquora/web-core`): đánh dấu `mustAcceptTerms` trên hồ sơ đang giữ và chặn mọi trang bằng trang điều khoản (`RequireTermsAccepted` ở `Providers`), kể cả trang khách như vào live bằng tài khoản, chỉ trừ `/terms`, `/privacy`, `/help`; nên người đã đăng nhập không bao giờ thấy 403 mà không có đường tới trang đồng ý. Guard từ chối tài khoản đã xoá (`accounts.deleted_at` khác null) như không có tài khoản; ở báo cáo, bảng điểm, danh sách lớp hiện tên `DELETED_ACCOUNT_NAME`.

| Phương thức | Đường dẫn              | Quyền     | Việc                                                                     | Màn, quy tắc      |
| ----------- | ---------------------- | --------- | ------------------------------------------------------------------------ | ----------------- |
| POST        | `/me/terms-acceptance` | Đăng nhập | Đồng ý điều khoản phiên bản hiện hành (`termsVersion`), trả `MeResponse` | RB-62             |
| GET         | `/me/deletion-check`   | Đăng nhập | Có xoá được tài khoản không, lý do chặn (`AccountDeletionCheck`)         | C-07; RB-65       |
| DELETE      | `/me`                  | Đăng nhập | Xoá tài khoản, body `confirmEmail`; `204`                                | C-07; RB-63–RB-65 |
| GET         | `/me/export`           | Đăng nhập | Tải dữ liệu của tôi (`AccountExport`, JSON)                              | C-07; RB-66       |

Lý do chặn `ORG_ADMIN_WITH_MEMBERS` (RB-65): tài khoản là quản trị viên (`ADMIN`, `JOINED`) của tổ chức còn thành viên khác ở `JOINED`, `INACTIVE` hay lời mời `PENDING`; không tính lời mời đã từ chối (`DECLINED`) và dòng của tài khoản đã xoá. Xoá được thì dòng `ADMIN` `JOINED` của tài khoản chuyển `DECLINED`, nên tổ chức không còn đếm tài khoản đã xoá là quản trị viên.

### Organizations (E9, SCRUM-96)

| Phương thức | Đường dẫn                                                     | Quyền                  | Việc                                                                                   | Màn, quy tắc           |
| ----------- | ------------------------------------------------------------- | ---------------------- | -------------------------------------------------------------------------------------- | ---------------------- |
| POST        | `/organizations`                                              | Đăng nhập              | Đăng ký tổ chức; tài khoản thành tài khoản quản trị; tên trùng → `409 ORG_NAME_EXISTS` | A-01; BR-ORG-01, RB-44 |
| GET         | `/organizations/{orgId}`                                      | QT                     | Thông tin tổ chức                                                                      | A-02                   |
| GET         | `/organizations/{orgId}/plan`                                 | QT                     | Gói dịch vụ, trạng thái gói, hạn mức và mức đã dùng (`OrgPlanUsage`)                   | A-02; RB-117           |
| PATCH       | `/organizations/{orgId}`                                      | QT                     | Sửa tên, tên miền; tên trùng tổ chức khác → `409 ORG_NAME_EXISTS`                      | A-02; BR-ORG-01        |
| GET         | `/organizations/{orgId}/members`                              | QT                     | Thành viên và lời mời chưa bị loại (lọc `role`, `status`, `q`)                         | A-02; BR-ORG-03        |
| PATCH       | `/organizations/{orgId}/members/{memberId}`                   | QT                     | Đổi vai trò giữa Giảng viên và Người học                                               | A-02; RB-44            |
| DELETE      | `/organizations/{orgId}/members/{memberId}`                   | QT                     | Ghi thời điểm loại, giữ MSSV và dữ liệu lịch sử; không xoá quiz, lớp, kết quả          | A-02; RB-34, RB-44     |
| POST        | `/organizations/{orgId}/invitations/preview`                  | QT                     | Xem trước từng email: TH1, TH2, bỏ qua, không mời được                                 | A-03; BR-ORG-02        |
| POST        | `/organizations/{orgId}/invitations`                          | QT                     | Gửi lời mời cho nhiều email, trả kết quả từng email                                    | A-03; RB-32, RB-44     |
| POST        | `/organizations/{orgId}/members/{memberId}/resend-invitation` | QT                     | Gửi lại hoặc mời lại                                                                   | A-02; RB-32            |
| GET         | `/invitations/{memberId}`                                     | Đăng nhập (người nhận) | Chi tiết lời mời                                                                       | I-01                   |
| POST        | `/invitations/{memberId}/accept`                              | Đăng nhập (người nhận) | Chấp nhận                                                                              | I-01; RB-33, RB-44     |
| POST        | `/invitations/{memberId}/decline`                             | Đăng nhập (người nhận) | Từ chối                                                                                | I-01; RB-33            |
| GET         | `/activations/{token}`                                        | Mở                     | Kiểm tra liên kết kích hoạt còn hạn                                                    | I-02; RB-32            |
| POST        | `/activations/{token}`                                        | Mở                     | Đặt tên, mật khẩu, kích hoạt tài khoản (TH2)                                           | I-02; BR-ORG-04        |
| POST        | `/activations/resend`                                         | Mở                     | Gửi lại email kích hoạt (tối đa 5 lần/giờ mỗi người), luôn `200 { resent: true }`      | I-02; F12              |
| POST        | `/activations/{token}/resend`                                 | Mở                     | Gửi lại email kích hoạt khi link hết hạn                                               | I-02; F12              |

Lời mời và kích hoạt (SCRUM-288): email được trim, chữ thường trước khi so và ghi; dòng `org_members`, tài khoản sẵn có so không phân biệt hoa thường, mời lại email từng lưu chữ hoa thì ghi đè dòng cũ chứ không tạo dòng trùng. `POST /organizations/{orgId}/invitations` xử lý từng email riêng: tạo tài khoản Supabase hay ghi lời mời của một email lỗi thì email đó có `outcome: "FAILED"` (chưa gửi, không tính vào `sent`), các email khác vẫn gửi; cả yêu cầu không trả `500`. `POST /activations/resend` luôn trả `200 { "resent": true }`, kể cả khi email không có, đã kích hoạt, không có lời mời chờ kích hoạt hay đã gửi đủ 5 lần trong giờ (RB-57; đếm bằng `activation_sent_at`, `activation_send_count` của dòng `org_members`), để không lộ email nào có trong hệ thống; vượt giới hạn theo IP của route vẫn là `429 RATE_LIMITED`. Dòng thành viên có `removed_at` khác null không còn được tính là thành viên hoặc cấp quyền; mời lại dùng dòng cũ, giữ MSSV và đặt `removed_at` về null. `class_members` được giữ làm dữ liệu lịch sử và đánh dấu `removed_at` khi người học bị loại; roster hiện hành chỉ gồm người còn membership trong tổ chức. Loại tài khoản được lưu tại `accounts.kind`; giá trị `ORG_ADMIN` không đổi khi thành viên bị loại khỏi tổ chức cuối cùng (RB-43, DR-01). `DELETE /organizations/{orgId}/members/{memberId}` đếm quản trị viên và ghi `removed_at` trong cùng một giao dịch có khoá, nên hai quản trị viên loại nhau cùng lúc thì một người nhận `422 LAST_ADMIN`. Quản trị viên không tính tài khoản đã xoá.

Gói dịch vụ của tổ chức (F69, RB-117): `GET /organizations/{orgId}/plan` trả cùng `OrgPlanUsage` mà quản trị nền tảng thấy ở chi tiết tổ chức; trang Thành viên hiện dải cảnh báo khi `state` là `EXPIRING`, `GRACE` hay `READ_ONLY`. Mời thành viên (`POST /organizations/{orgId}/invitations`) tính số email sẽ gửi (TH1, TH2) cộng thành viên `JOINED` và lời mời `PENDING`, `INACTIVE` còn hạn; vượt hạn mức của gói thì `422 ORG_MEMBER_LIMIT` và không gửi email nào. Mời lại người đã từ chối hay lời mời đã hết hạn cũng kiểm như mời mới. Nhập danh sách lớp (`POST /classes/{classId}/members/import`) tính số người chưa có dòng `org_members` (hoặc dòng đã từ chối). Gói `READ_ONLY` thì mọi thao tác trên trả `403 PLAN_READ_ONLY`.

Tên tổ chức không trùng (BR-ORG-01): máy chủ so tên đã chuẩn hoá (Unicode NFC, bỏ khoảng trắng đầu cuối, gộp khoảng trắng liền nhau, không phân biệt hoa thường) với mọi tổ chức khác. Trùng thì `409 ORG_NAME_EXISTS`, `errors` có `{ field: "name" }` để form hiện lỗi ở ô tên. Đổi tên về chính tên hiện tại (chỉ khác hoa thường hay khoảng trắng) thì được. Database không có ràng buộc unique vì staging đã có bản trùng từ trước.

Hiện trạng cần sửa (soát nghiệp vụ 21/11, `docs/testing/soat-nghiep-vu-2026-11-21.md`): loại thành viên đang xoá hẳn dòng `org_members` kèm MSSV, trái RB-34 (SCRUM-186); kích hoạt luôn chuyển dòng sang `PENDING` nên sinh viên do giảng viên nhập phải chấp nhận lời mời mới vào được lớp, trái RB-56, AC-21 (SCRUM-147).

### Quản trị nền tảng (F52, BRD v1.0 RB-98)

Chỉ tài khoản có `accounts.is_platform_admin = true` (đội vận hành đặt bằng SQL, `docs/operations/runbook.md` mục 7.1); người khác, kể cả quản trị tổ chức, nhận `403 PLATFORM_ADMIN_ONLY`. `GET /me` trả `isPlatformAdmin` để web hiện mục Quản trị nền tảng. Mỗi quyết định gửi thông báo trong ứng dụng cho chủ quiz và phát `EVENTS.auditAction` (`quiz.moderation_approve`, `quiz.moderation_reject`, `quiz.public_hide`, `quiz.public_unhide`, `quiz.reports_dismiss`). Request mẫu: `apps/api/http/platform-admin.http`.

| Phương thức | Đường dẫn                                            | Việc                                                                                                                                                                                   | Quy tắc       |
| ----------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| GET         | `/platform-admin/moderation-queue`                   | Lần kiểm `PENDING`, cũ nhất trước, kèm nhóm và lý do của AI                                                                                                                            | RB-99         |
| GET         | `/platform-admin/report-queue`                       | Quiz có báo cáo chưa xử lý (`quiz_reports.resolved_at` null), nhiều báo cáo trước                                                                                                      | RB-67         |
| GET         | `/platform-admin/quizzes/{quizId}`                   | Nội dung, lịch sử kiểm duyệt, báo cáo (không có người báo cáo)                                                                                                                         | RB-67         |
| POST        | `/platform-admin/moderations/{moderationId}/approve` | Duyệt: `MAKE_PUBLIC` thì quiz sang `PUBLIC` (409 `MODERATION_OUTDATED` khi nội dung đổi hay chủ quiz đã tắt); `REVISION` chỉ ghi duyệt                                                 | RB-98, RB-99  |
| POST        | `/platform-admin/moderations/{moderationId}/reject`  | Từ chối, body `reason` (1–500 ký tự); quiz về `PRIVATE`, chủ quiz thấy lý do                                                                                                           | RB-98, RB-99  |
| POST        | `/platform-admin/quizzes/{quizId}/hide`              | Ẩn, body `reason`: `public_hidden_at`, `PRIVATE`, đóng báo cáo và lần kiểm đang chờ, ghi lịch sử `ADMIN_HIDE`                                                                          | RB-68         |
| POST        | `/platform-admin/quizzes/{quizId}/unhide`            | Bỏ ẩn; quiz vẫn riêng tư, ghi lịch sử `ADMIN_UNHIDE`                                                                                                                                   | RB-68         |
| POST        | `/platform-admin/quizzes/{quizId}/reports/dismiss`   | Bỏ qua báo cáo không vi phạm                                                                                                                                                           | RB-98         |
| GET         | `/platform-admin/audit-logs`                         | Nhật ký thao tác, mới nhất trước; lọc `action`, `orgId`, `from` (tính cả mốc), `to` (không tính mốc), phân trang. Mỗi dòng chỉ có `id`, `actorId`, `action`, `targetId`, `orgId`, `at` | RB-69, NFR-07 |

Lần kiểm đã quyết định hay đã rút trả `409 MODERATION_ALREADY_DECIDED`; không có thì `404 MODERATION_NOT_FOUND`. Máy chủ kiểm lại trạng thái ngay lúc ghi (SCRUM-287): hai quản trị cùng duyệt hay từ chối một lần kiểm thì người sau nhận `409 MODERATION_ALREADY_DECIDED`, quiz vừa đổi nội dung, bị tắt Công khai hay bị ẩn trước lúc duyệt `MAKE_PUBLIC` thì `409 MODERATION_OUTDATED`; khi đó không ghi gì, không gửi thông báo, không ghi nhật ký thao tác. Ẩn quiz đã bị ẩn hay bỏ ẩn quiz không còn bị ẩn (kể cả do quản trị khác vừa làm) trả `200` với trạng thái hiện tại, không thêm lịch sử, thông báo hay nhật ký.

Lịch sử kiểm duyệt (`PlatformQuizView.moderations`, mới nhất trước, DR-28) gồm các lần AI kiểm (`MAKE_PUBLIC`, `REVISION`) và các thao tác ẩn, bỏ ẩn của quản trị nền tảng: mỗi lần ẩn thêm một dòng `trigger = ADMIN_HIDE`, `status = HIDDEN` có `decidedByName`, `decidedAt` và `decisionReason` là lý do ẩn; mỗi lần bỏ ẩn thêm `ADMIN_UNHIDE`, `UNHIDDEN` (không có lý do). Hai loại dòng này không gọi AI nên `verdict` là `null`. `QuizDetail.moderation` của chủ quiz là dòng mới nhất nên sau khi ẩn có `status = HIDDEN` (không kèm lý do; chủ quiz nhận lý do trong thông báo).

Nhật ký thao tác (`AuditLogEntry`, `AuditLogQuery` ở `@aquora/contracts`): `action` ngoài `AUDIT_ACTIONS`, `orgId` không phải UUID hay thời điểm sai ISO 8601 trả `400 VALIDATION_FAILED`; `from` không trước `to` cũng `400`, lỗi ở trường `to`. Không trả email, tên, đáp án hay token (RB-69); web hiện ở trang `/platform/audit`.

### Quản trị hệ thống (E16, F66–F72, BRD v1.0 BR-33..BR-38)

Dành cho đội vận hành Aquora ở app `apps/admin`, cùng quyền với mục trên: chỉ quản trị nền tảng, người khác nhận `403 PLATFORM_ADMIN_ONLY`. Kiểu request, response, hằng số ở `libs/shared/contracts/src/lib/platform-system.ts`. Chỉ trả số đếm tổng hợp, không trả bài làm, điểm hay đáp án của người học (RB-115). Mỗi thao tác ghi phát `EVENTS.auditAction` với các `action` `org.suspend`, `org.unsuspend`, `org.plan_assign`, `plan.create`, `plan.update`, `account.suspend`, `account.unsuspend`, `notice.create`, `notice.update`, `notice.remove`. Request mẫu: `apps/api/http/platform-system.http`.

| Phương thức | Đường dẫn                                             | Quyền             | Việc                                                                                                                                      | Quy tắc |
| ----------- | ----------------------------------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| GET         | `/platform-admin/overview`                            | Quản trị nền tảng | Số tài khoản, tổ chức, quiz, lượt live, lượt làm bài, người hoạt động 7 và 30 ngày, hàng chờ, trạng thái gói, ngân sách AI, dịch vụ       | RB-115  |
| GET         | `/platform-admin/overview/trends`                     | Quản trị nền tảng | Xu hướng theo ngày giờ Việt Nam, `days` 1–90 (mặc định 30), đủ mọi ngày                                                                   | RB-115  |
| GET         | `/platform-admin/organizations`                       | Quản trị nền tảng | Danh sách tổ chức; `q` (tên, tên miền), `planId`, `status` (`ACTIVE`, `SUSPENDED`), `planState`, phân trang                               | RB-116  |
| GET         | `/platform-admin/organizations/{orgId}`               | Quản trị nền tảng | Chi tiết: số thành viên theo vai trò, lớp, môn, hoạt động 30 ngày, gói và mức đã dùng, lịch sử gói, 20 thao tác gần nhất                  | RB-116  |
| POST        | `/platform-admin/organizations/{orgId}/suspend`       | Quản trị nền tảng | Tạm khoá, body `reason` (1–500 ký tự); thành viên nhận `403 ORG_SUSPENDED` ở tính năng của tổ chức                                        | RB-116  |
| POST        | `/platform-admin/organizations/{orgId}/unsuspend`     | Quản trị nền tảng | Mở khoá                                                                                                                                   | RB-116  |
| GET         | `/platform-admin/plans`                               | Quản trị nền tảng | Danh mục gói, kèm số tổ chức đang dùng                                                                                                    | RB-117  |
| POST        | `/platform-admin/plans`                               | Quản trị nền tảng | Tạo gói: `code` (duy nhất, 409 `PLAN_CODE_EXISTS`), `name`, `limits`, `priceNote`                                                         | RB-117  |
| PATCH       | `/platform-admin/plans/{planId}`                      | Quản trị nền tảng | Sửa tên, mô tả, hạn mức, ghi chú giá, `active` (ngừng bán); không đổi `code`                                                              | RB-117  |
| POST        | `/platform-admin/organizations/{orgId}/subscriptions` | Quản trị nền tảng | Gán, gia hạn, đổi gói: `planId`, `startsAt`, `expiresAt` (null là không hết hạn), `note`; gói ngừng bán trả `422 PLAN_INACTIVE`           | RB-117  |
| GET         | `/platform-admin/accounts`                            | Quản trị nền tảng | Tra cứu theo email, tên (`q` ít nhất 2 ký tự); `status` `ACTIVE`, `SUSPENDED`, `DELETED`; phân trang                                      | RB-118  |
| GET         | `/platform-admin/accounts/{accountId}`                | Quản trị nền tảng | Chi tiết: tổ chức và vai trò, số quiz công khai, số báo cáo, lần đăng nhập gần nhất, 20 thao tác gần nhất                                 | RB-118  |
| POST        | `/platform-admin/accounts/{accountId}/suspend`        | Quản trị nền tảng | Khoá, body `reason`; cấm đăng nhập ở Supabase Auth, API trả `403 ACCOUNT_SUSPENDED`; không khoá được quản trị nền tảng (422)              | RB-118  |
| POST        | `/platform-admin/accounts/{accountId}/unsuspend`      | Quản trị nền tảng | Mở khoá                                                                                                                                   | RB-118  |
| GET         | `/platform-admin/ai-usage`                            | Quản trị nền tảng | Lượt gọi AI, token, chi phí, tỉ lệ lỗi trong `[from, to)` (tối đa 92 ngày): theo ngày, mô hình, tính năng; 10 tổ chức, tài khoản tốn nhất | RB-119  |
| GET         | `/platform-admin/notices`                             | Quản trị nền tảng | Danh sách thông báo hệ thống, mới tạo trước, kèm trạng thái `SCHEDULED`, `ACTIVE`, `ENDED`, `REMOVED`                                     | RB-120  |
| POST        | `/platform-admin/notices`                             | Quản trị nền tảng | Tạo: `level` (`INFO`, `WARNING`), `textVi`, `textEn` (1–300 ký tự), `startsAt`, `endsAt`, `orgId` (null là mọi người)                     | RB-120  |
| PATCH       | `/platform-admin/notices/{noticeId}`                  | Quản trị nền tảng | Sửa thông báo chưa gỡ, chưa kết thúc                                                                                                      | RB-120  |
| DELETE      | `/platform-admin/notices/{noticeId}`                  | Quản trị nền tảng | Gỡ (ghi `removedAt`, giữ lịch sử); trả thông báo sau khi gỡ                                                                               | RB-120  |
| GET         | `/system-notices/active`                              | Mở                | Thông báo đang hiện cho mọi người, cộng thông báo của tổ chức người gọi khi có token                                                      | RB-120  |

Trạng thái gói (`PlanState`, RB-117): `NONE` chưa gán gói (dùng hạn mức gói `standard`); `ACTIVE`; `EXPIRING` còn từ 7 ngày trở xuống; `GRACE` đã hết hạn chưa quá 7 ngày, vẫn dùng bình thường; `READ_ONLY` quá 7 ngày ân hạn: tạo lớp, giao bài, mở live lớp, mời thành viên trả `403 PLAN_READ_ONLY`, xem dữ liệu vẫn được. Vượt hạn mức lớp, live lớp đồng thời trả `422 PLAN_LIMIT_REACHED`; vượt số thành viên vẫn trả `422 ORG_MEMBER_LIMIT`. Hạn mức so với số đang dùng: thành viên `JOINED` cộng lời mời còn hạn, lớp chưa lưu trữ, phiên live lớp `WAITING` hoặc `RUNNING`; hạ hạn mức không xoá dữ liệu, chỉ chặn tạo thêm. Thanh toán ghi tay ở `note`, hệ thống không thu tiền. Gói hiện tại là dòng lịch sử đã bắt đầu có `startsAt` muộn nhất: gán gói bắt đầu ngay thì đổi gói trong cùng giao dịch; gán trước (gia hạn sớm) thì tới ngày bắt đầu, lần kiểm hạn mức hay xem mức đã dùng đầu tiên của tổ chức chuyển gói.

Tạm khoá tổ chức hay tài khoản đã khoá, mở khoá cái không khoá (kể cả do quản trị khác vừa làm) trả `200` với trạng thái hiện tại, không ghi nhật ký lần hai. Tổ chức không tồn tại: `404 ORGANIZATION_NOT_FOUND`; tài khoản không tồn tại hay đã xoá: `404 ACCOUNT_NOT_FOUND`; gói: `404 PLAN_NOT_FOUND`; thông báo: `404 NOTICE_NOT_FOUND`.

Khi tổ chức bị tạm khoá (RB-116), thành viên gọi tính năng của tổ chức đó (lớp, môn, bài giao, live lớp, cổng quản trị tổ chức, chọn làm tổ chức đang làm việc qua `PUT /me/active-organization`) nhận `403 ORG_SUSPENDED` "Tổ chức đang bị tạm khoá. Liên hệ đội vận hành Aquora." thay cho lỗi thiếu vai trò. Endpoint cần vai trò ở một tổ chức bất kỳ (ví dụ `GET /me/assignments`) chỉ trả `ORG_SUSPENDED` khi người gọi không còn tổ chức hoạt động nào có vai trò đó. Quiz riêng, live PIN tự do, tài khoản cá nhân vẫn dùng được; `GET /me` vẫn trả tổ chức bị khoá trong `memberships` và `modes` không đổi, để màn của tổ chức hiện câu báo khoá. Người ngoài tổ chức vẫn nhận lỗi vai trò như cũ, không biết tổ chức bị khoá.

Thông báo hệ thống (RB-120): `endsAt` không sau `startsAt` trả `400 VALIDATION_FAILED` (lỗi ở trường `endsAt`); sửa thông báo đã gỡ hay đã kết thúc trả `400 VALIDATION_FAILED`; gỡ thông báo đã gỡ trả `200` với thông báo hiện tại, không ghi nhật ký lần hai. `GET /system-notices/active` xếp `WARNING` trước `INFO`; web cache 30 giây, tải lại khi quay lại tab.

### Tích hợp LMS (F95, SCRUM-351, ADR-0013)

Mở bài Aquora từ Moodle, Canvas và LMS khác qua LTI 1.3; điểm thang 10 về sổ điểm LMS khi đóng bài. Kiểu ở `libs/shared/contracts/src/lib/lti.ts`; quy tắc ở JSDoc `LtiService`, `LtiAdminService`; đăng ký trên LMS và biến môi trường ở [lti.md](lti.md). Công tắc chung (`feature_flags.lti`) mặc định tắt; tắt thì mọi route dưới `/lti` (trừ `jwks`) trả `503 LTI_DISABLED`, LMS bị tắt cũng vậy. Máy chủ thiếu `LTI_PRIVATE_KEY`, `LTI_KEY_ID`, `LTI_TOOL_URL` thì `503 AUTH_NOT_CONFIGURED`.

Quản trị (chỉ quản trị nền tảng, người khác `403 PLATFORM_ADMIN_ONLY`; mọi thay đổi ghi nhật ký `lti.*`):

| Phương thức | Đường dẫn                                    | Quyền             | Việc                                                                                                                                                                                 |
| ----------- | -------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET         | `/platform-admin/lti`                        | Quản trị nền tảng | `LtiAdminState`: công tắc chung, địa chỉ của Aquora để dán vào LMS (`tool`, kèm `keyConfigured`), danh sách LMS kèm số người đã ghép, số hoạt động, lần mở gần nhất                  |
| PATCH       | `/platform-admin/lti`                        | Quản trị nền tảng | Bật tắt công tắc chung, body `{ enabled }`; trả `LtiAdminState`                                                                                                                      |
| POST        | `/platform-admin/lti/platforms`              | Quản trị nền tảng | Thêm LMS (`SaveLtiPlatformRequest`); trùng (`issuer`, `clientId`) trả `409 LTI_PLATFORM_EXISTS`; `orgId` không tồn tại trả `404 ORGANIZATION_NOT_FOUND`; trả `201` `LtiPlatformView` |
| PATCH       | `/platform-admin/lti/platforms/{platformId}` | Quản trị nền tảng | Sửa toàn bộ cấu hình (cùng body với POST), gồm `enabled` để tắt riêng LMS này; không có thì `404 LTI_PLATFORM_NOT_FOUND`                                                             |
| DELETE      | `/platform-admin/lti/platforms/{platformId}` | Quản trị nền tảng | Xoá LMS cùng ghép người dùng, liên kết hoạt động; tài khoản Aquora giữ nguyên; `204`                                                                                                 |

Chuẩn hoá khi lưu: bỏ `/` cuối Platform ID, bỏ khoảng trắng và giá trị trùng trong `deploymentIds`, tên miền email về chữ thường và bỏ `@` đầu. URL chỉ nhận `http`, `https`; tối đa 20 Deployment ID, 20 tên miền (`LTI_LIMITS`).

Luồng LMS (LMS và trình duyệt gọi, không cần token Aquora):

| Phương thức | Đường dẫn                       | Quyền                    | Việc                                                                                                                                                                                                           |
| ----------- | ------------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET         | `/lti/jwks`                     | Mở                       | Khoá công khai của Aquora (JWKS); rỗng khi chưa có khoá; chạy cả khi công tắc tắt để LMS đăng ký trước                                                                                                         |
| GET, POST   | `/lti/login`                    | Mở                       | OIDC login do LMS khởi tạo (`iss`, `client_id`, `lti_deployment_id`, `login_hint`, `target_link_uri`); `302` tới Authentication request URL của LMS kèm `state`, `nonce` một lần                               |
| POST        | `/lti/launch`                   | Mở                       | Form `id_token`, `state`; kiểm chữ ký bằng JWKS của LMS và bảng kiểm ở báo cáo mục 2.4; `302` tới web `/lti/launch#t=<vé>` (vé 60 giây, một lần). Lỗi trả trang HTML có mã lỗi và tên LMS thay vì JSON         |
| POST        | `/lti/tickets/redeem`           | Mở (vé)                  | Đổi vé lấy `LtiTicketResult`: đường dẫn trang mở, chế độ, tên LMS, và `tokenHash` (có Supabase, web gọi `verifyOtp`) hoặc `accountId` (máy dev `AUTH_DEV_BYPASS`); `200`                                       |
| GET         | `/lti/deep-links/{id}`          | Giảng viên vừa mở từ LMS | Tên khoá học và LMS của phiên chọn nội dung (30 phút); tài khoản khác trả `401`                                                                                                                                |
| POST        | `/lti/deep-links/{id}/response` | Giảng viên vừa mở từ LMS | Body `{ assignmentId }`: bài giao đang mở của chính mình (`403 NOT_OWNER`, `409 ASSIGNMENT_CLOSED`); trả `LtiDeepLinkResponse` (`returnUrl`, `jwt` ký bằng khoá Aquora) để web POST về LMS. Phiên dùng một lần |

Bốn route mở giới hạn 30 lần **lỗi** mỗi phút theo IP (`RATE_LIMITS.ltiLaunch`). Hoạt động trên LMS gửi bài qua tham số custom `aquora_assignment=<assignmentId>` (Deep Linking tự điền); không có hay sai dạng trả lỗi `VALIDATION_FAILED`, bài không còn trả `ASSIGNMENT_NOT_FOUND`. Ghép tài khoản, thêm người học vào tổ chức và danh sách được giao, gửi điểm khi `assignment.closed` và `activity.regraded`: ADR-0013 mục Quyết định 6 đến 8. Người học chưa là thành viên tổ chức tính vào hạn mức gói như mời thành viên (RB-117): `403 PLAN_READ_ONLY`, `422 ORG_MEMBER_LIMIT`, không thêm gì. Request mẫu: `apps/api/http/lti.http`.

### Quizzes (E3, SCRUM-91)

| Phương thức | Đường dẫn                            | Quyền                     | Việc                                                               | Màn, quy tắc       |
| ----------- | ------------------------------------ | ------------------------- | ------------------------------------------------------------------ | ------------------ |
| GET         | `/quizzes`                           | Đăng nhập                 | Thư viện của tôi (lọc `status`, `q`)                               | T-01; BR-TEA-02    |
| POST        | `/quizzes`                           | Đăng nhập (không phải QT) | Tạo quiz nháp                                                      | T-01; RB-43        |
| GET         | `/quizzes/{quizId}`                  | Chủ sở hữu                | Nội dung đầy đủ, có đáp án                                         | T-02               |
| PUT         | `/quizzes/{quizId}`                  | Chủ sở hữu                | Lưu bản nháp (tên, mô tả, câu hỏi) kèm `version`                   | T-02; BR-TEA-03    |
| PATCH       | `/quizzes/{quizId}`                  | Chủ sở hữu                | Bật hoặc tắt công khai; bật thì qua AI kiểm duyệt                  | T-03; RB-45, RB-99 |
| DELETE      | `/quizzes/{quizId}`                  | Chủ sở hữu                | Xoá quiz chưa có hoạt động                                         | T-01               |
| GET         | `/quizzes/{quizId}/validation`       | Chủ sở hữu                | Danh sách lỗi cần sửa trước khi xuất bản                           | T-03; RB-01, RB-02 |
| POST        | `/quizzes/{quizId}/publish`          | Chủ sở hữu                | Xuất bản quiz nháp, chọn công khai hay không                       | T-03; RB-03, RB-45 |
| POST        | `/quizzes/{quizId}/duplicate`        | Đăng nhập                 | Nhân bản quiz của mình hoặc quiz công khai thành bản nháp riêng tư | T-01, P-02; RB-45  |
| GET         | `/quizzes/{quizId}/revision`         | Chủ sở hữu                | Bản sửa của quiz đã xuất bản (nếu có)                              | T-02; RB-04        |
| POST        | `/quizzes/{quizId}/revision`         | Chủ sở hữu                | Tạo bản sửa (hoặc trả bản đang có)                                 | T-02               |
| POST        | `/quizzes/{quizId}/revision/publish` | Chủ sở hữu                | Xuất bản bản sửa, hoạt động đã mở giữ bản cũ                       | T-03; RB-04        |
| PUT         | `/quizzes/{quizId}/cover`            | Chủ sở hữu                | Tải ảnh bìa (`multipart/form-data`, trường `file`), thay ảnh cũ    | T-02; RB-101       |
| DELETE      | `/quizzes/{quizId}/cover`            | Chủ sở hữu                | Gỡ ảnh bìa                                                         | T-02; RB-101       |

Kiểm duyệt quiz công khai (F53, BRD v1.0 BR-21, RB-99, DR-28): `visibility` có thêm `PENDING_REVIEW` (chỉ máy chủ đặt; request `PATCH /quizzes/{quizId}` và `POST /quizzes/{quizId}/publish` chỉ nhận `PRIVATE`, `PUBLIC`). Bật Công khai từ `PRIVATE` (kể cả xuất bản kèm `PUBLIC`): máy chủ gửi tên, mô tả, chữ của câu hỏi và lựa chọn tới AI (Gemini, `QUIZ_MODERATION_MODEL`, mặc định `gemini-3.5-flash-lite`); an toàn thì `PUBLIC`, nghi ngờ, AI lỗi hay chưa cấu hình `GEMINI_API_KEY` thì `PENDING_REVIEW` (không hiện ở trang chủ). Xuất bản bản sửa của quiz đang `PUBLIC` cũng kiểm lại nhưng không tự ẩn: nghi ngờ thì vào hàng chờ của quản trị nền tảng. Quiz bị ẩn (`publicHiddenAt`) bật Công khai thì `409 QUIZ_PUBLIC_BLOCKED`. Kết quả AI chỉ được ghi khi quiz còn đúng như lúc gửi đi kiểm (cùng `version`, `visibility`, chưa bị ẩn, không có lần ghi nào khác vào quiz): chủ quiz sửa nội dung, tắt Công khai hay quản trị nền tảng ẩn quiz trong lúc AI chạy thì máy chủ bỏ kết quả và ghi log, không bật Công khai, không báo lỗi; response trả trạng thái mới nhất (SCRUM-287). `POST /quizzes/{quizId}/publish` chỉ nhận quiz `DRAFT`: quiz đã xuất bản trả `409 VERSION_CONFLICT` và không đổi gì (sửa nội dung qua bản sửa, bật tắt Công khai qua `PATCH /quizzes/{quizId}`). `QuizDetail.moderation` là lần kiểm gần nhất (trạng thái, lý do từ chối), không có lý do của AI. `QuizSummary.rejectedReason` (danh sách `GET /quizzes`) là lý do từ chối khi quiz đang `PRIVATE` và lần kiểm gần nhất bị `REJECTED`, `null` ở trường hợp khác, để thư viện của chủ quiz báo quiz bị từ chối mà không phải mở từng quiz. Mỗi lần gọi AI ghi một dòng `ai_calls` (`question_index = -1`). `PATCH /quizzes/{quizId}`, `POST /quizzes/{quizId}/publish` và `POST /quizzes/{quizId}/revision/publish` dùng chung giới hạn `publishQuiz`: 30 lần mỗi giờ mỗi tài khoản (mỗi lần bật công khai gọi AI một lần), vượt ngưỡng trả `429 RATE_LIMITED` kèm `Retry-After`.

Ảnh bìa (BRD v1.0 BR-22, RB-101): mỗi quiz có tối đa một ảnh bìa. `PUT /quizzes/{quizId}/cover` nhận trường `file` là JPEG, PNG hoặc WebP, tối đa 2 MB (`QUIZ_COVER_MAX_BYTES`, `QUIZ_COVER_MIME_TYPES`); sai loại, quá cỡ hay tệp không đọc được thì `422 QUIZ_COVER_INVALID`. Máy chủ xoay theo EXIF, thu cạnh dài về 1600 điểm ảnh, nén WebP, bỏ metadata rồi lưu ở bucket riêng tư `quiz-covers` (đường dẫn `<quizId>/<uuid>.webp`, database chỉ giữ `quizzes.cover_image_path`); tải ảnh mới thì xoá ảnh cũ. Kho ảnh lỗi hay chưa tạo bucket thì `503 FILE_STORAGE_UNAVAILABLE`. Cả `PUT` và `DELETE` trả `200 QuizDetail` sau khi đổi (như `PUT /games/{gameId}/image`); `DELETE` khi chưa có ảnh vẫn trả `200`. Đổi ảnh bìa không cần bản sửa, không tăng `version`, không qua AI kiểm duyệt; quiz đang công khai hiện ảnh mới ngay. Bản sửa không có ảnh bìa riêng: gọi trên bản sửa trả `409 VERSION_CONFLICT`. Nhân bản (`POST /quizzes/{quizId}/duplicate`) chép ảnh bìa sang bản sao. `QuizDetail`, `QuizSummary`, `PublicQuizSummary`, `PublicQuizDetail` có `coverImageUrl` và `coverImageUrlExpiresAt` (URL ký có hạn 1 giờ, null khi chưa có ảnh); hết hạn thì tải lại danh sách hay chi tiết để có URL mới.

Giải thích đáp án (BRD v1.0 BR-24, RB-103): mỗi câu (mọi dạng) có trường tuỳ chọn `explanation`, chuỗi tối đa 1000 ký tự (`QUESTION_EXPLANATION_MAX_LENGTH`); `PUT /quizzes/{quizId}` nhận trường này trong từng câu, quá dài thì `400 VALIDATION_FAILED`, rỗng lưu là `null`. `QuizDetail.questions[].explanation` trả cho chủ quiz. Giải thích được chụp cùng câu khi mở hoạt động (RB-04) và không ảnh hưởng điều kiện xuất bản. Người học chỉ nhận giải thích sau khi công bố (RB-16): `GET /attempts/{attemptId}/result` (`items[].explanation`), `GET /live-sessions/{sessionId}/participants/me/result` sau khi phiên kết thúc, và `POST /public-quizzes/{quizId}/practice-answers` (`explanation` của câu vừa trả lời). Câu gửi cho người làm (`GET /attempts/{id}`, câu live, `GET /public-quizzes/{id}`) không bao giờ có giải thích. Báo cáo của chủ hoạt động có `questions[].explanation`. Nhập, xuất giải thích qua tệp câu hỏi: làm sau (`QUESTION_IMPORT_COLUMNS` không có cột này).

Cảnh báo khi bật Công khai (BRD v1.0 RB-45): `GET /quizzes/{quizId}` trả `QuizDetail.openActivityCount` là số bài tự làm đang `OPEN` cộng số phiên live chưa `ENDED` (`WAITING`, `RUNNING`) dùng quiz; gọi trên bản sửa thì đếm theo quiz gốc vì hoạt động gắn với quiz gốc. Các thao tác khác trả `QuizDetail` (tạo, lưu, xuất bản, đổi công khai, ảnh bìa) không đếm và trả `0`. Lớn hơn 0 thì màn Kiểm tra & xuất bản hiện hộp thoại cảnh báo khi bật Công khai cho quiz đang riêng tư vì trang tự chơi hiện đáp án (nút "Vẫn công khai", "Để sau"); API không chặn và trang tự chơi không đổi.

Nhập câu hỏi từ file (F9, BR-TEA-14, RB-61): `multipart/form-data`, trường `file` (.json, .csv UTF-8, .xlsx; tối đa 2 MB và 100 câu, bằng giới hạn một quiz `QUIZ_MAX_QUESTIONS` vì mỗi lần nhập chỉ ghi vào một quiz). `POST /quizzes/import/preview` với file quá 100 câu trả `200` có một phần tử `issues` (dòng 1, ghi số câu của file) và `questions` rỗng, nên giao diện khoá nút nhập ngay ở bước xem trước. Định dạng cột: `QUESTION_IMPORT_COLUMNS` ở contracts và [question-types.md](question-types.md) mục 6. File có dòng lỗi thì không nhập câu nào. File mẫu có đủ 8 dạng. Khi tạo quiz mới hoặc nhập nối, tổng số câu không vượt 100 (kiểm tra trước khi ghi). Nhập nối vào quiz chỉ có một câu trống mặc định (vừa tạo) thì thay câu trống đó, không nối sau nó. Bản nháp cho phép thiếu đáp án nhưng phải đúng kiểu và giới hạn; xuất bản kiểm tra đầy đủ từng dạng. Ghép cặp có 3–6 cặp theo QUESTION_LIMITS.

| Phương thức | Đường dẫn                            | Quyền                     | Việc                                                     | Màn, quy tắc     |
| ----------- | ------------------------------------ | ------------------------- | -------------------------------------------------------- | ---------------- |
| GET         | `/quizzes/import/templates/{format}` | Đăng nhập                 | Tải file mẫu (`json`, `csv`, `xlsx`)                     | BR-TEA-14        |
| POST        | `/quizzes/import/preview`            | Đăng nhập (không phải QT) | Đọc file, trả câu đọc được và lỗi từng dòng; chưa ghi gì | BR-TEA-14; RB-61 |
| POST        | `/quizzes/import`                    | Đăng nhập (không phải QT) | Tạo quiz nháp mới từ file (trường `title` tùy chọn)      | BR-TEA-14; RB-61 |
| POST        | `/quizzes/{quizId}/import`           | Chủ sở hữu                | Thêm câu vào cuối quiz nháp, kèm trường `version`        | BR-TEA-14; RB-61 |

Dạng câu hỏi (BRD v0.7 RB-02a đến RB-02h): mỗi câu có `type` (`SINGLE_CHOICE`, `MULTIPLE_CHOICE`, `TRUE_FALSE`, `FILL_IN`, `ORDERING`, `MATCHING`, `POLL`, `OPEN_ENDED`); thiếu `type` là `SINGLE_CHOICE`. Nội dung từng dạng, câu trả lời (`AnswerValue`) và cách chấm: [question-types.md](question-types.md). `SaveQuizRequest.questions` và `QuizDetail.questions` dùng `AnyQuestionInput` (8 dạng); F19, F20 thêm `response` vào câu trả lời live và bài tự làm (trường đã có trong contracts, tùy chọn).

### Public quizzes (BR-GST-06)

| Phương thức | Đường dẫn                                   | Quyền     | Việc                                                                                                                               | Màn, quy tắc |
| ----------- | ------------------------------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| GET         | `/public-quizzes`                           | Mở        | Danh sách quiz công khai (`q`, `sort=-plays`, phân trang)                                                                          | C-01, P-01   |
| GET         | `/public-quizzes/{quizId}`                  | Mở        | Thông tin và câu hỏi, **không có đáp án**                                                                                          | P-02         |
| POST        | `/public-quizzes/{quizId}/practice-answers` | Mở        | Gửi một câu, máy chủ trả đúng hay sai, đáp án đúng và `explanation` của câu đó (RB-103)                                            | P-02; RB-45  |
| POST        | `/public-quizzes/{quizId}/plays`            | Mở        | Ghi một lượt chơi xong (tăng `plays`)                                                                                              | P-02; RB-45  |
| POST        | `/public-quizzes/{quizId}/reports`          | Đăng nhập | Báo cáo vi phạm (`ReportQuizRequest`), trả `QuizReportReceipt`; vào hàng chờ của quản trị nền tảng, không gửi email (RB-95, RB-98) | P-02; RB-67  |
| PUT         | `/public-quizzes/{quizId}/rating`           | Đăng nhập | Chấm hoặc đổi số sao (`RateQuizRequest`, `stars` 1..5), trả `QuizRatingState`                                                      | P-02; RB-102 |
| DELETE      | `/public-quizzes/{quizId}/rating`           | Đăng nhập | Gỡ đánh giá của mình, trả `QuizRatingState` với `myRating: null`                                                                   | P-02; RB-102 |

Báo cáo trả `201 { reportedAt }`, nhận `reason` thuộc `SPAM`, `INAPPROPRIATE`, `COPYRIGHT`, `INCORRECT`, `OTHER`; `note` tuỳ chọn, trim và tối đa 500 ký tự. Tài khoản quản trị tổ chức cũng được báo cáo. Chủ quiz nhận `403 QUIZ_REPORT_OWN`; mỗi tài khoản chỉ báo cáo một lần cho mỗi quiz (kể cả báo cáo đã xử lý), gửi trùng hoặc đồng thời nhận `409 QUIZ_ALREADY_REPORTED`. Giới hạn 10 yêu cầu/giờ/tài khoản; khách chưa đăng nhập nhận 401. Báo cáo lưu vào `quiz_reports`, không tự ẩn quiz và không gửi email. Hàng chờ, ẩn và bỏ ẩn do quản trị nền tảng xử lý.

Tự chơi mọi dạng câu (SCRUM-283): `GET /public-quizzes/{quizId}` trả `questions` kiểu `AnyQuestionForPlayer` (câu Một đáp án giữ dạng cũ, không có `type`), không có đáp án; câu Sắp xếp, Ghép cặp đã trộn (`items`, `right`), thứ tự trộn cố định cho mỗi câu (băm theo id câu) nên tải lại vẫn giống và máy chủ chấm đúng theo vị trí trên màn hình. `POST .../practice-answers` nhận `questionIndex` và `choice` (câu chọn một, Đúng/Sai với 0 Đúng 1 Sai, thăm dò) hoặc `response` (`AnswerValue`, mọi dạng; có `response` thì bỏ qua `choice`); thiếu hay sai cấu trúc so với dạng câu thì `400 VALIDATION_FAILED` (trường `response`). Trả `200 { correct, grade, correctIndex, correctAnswer, explanation }`: chấm bằng `gradeAnswer` như bài giao và live; `correctIndex` chỉ có với câu chọn một và Đúng/Sai (dạng khác `null`), `correctAnswer` theo `correctAnswerOf` (cùng hệ vị trí trên màn hình); câu thăm dò, tự luận có `grade: "UNGRADED"`, `correct: false`, `correctAnswer: null`. Câu đã xuất bản mà thiếu đáp án (dữ liệu hỏng) thì `422 QUIZ_INVALID`.

Quiz của tài khoản bị quản trị nền tảng khoá (RB-118) thôi hiện ở `GET /public-quizzes` và mọi route `/public-quizzes/{quizId}` trả `404 QUIZ_NOT_PUBLIC` như quiz riêng tư, tới khi mở khoá; dữ liệu quiz không bị sửa.

`POST /public-quizzes/{quizId}/plays` (`204`): web gọi khi người chơi qua câu cuối (chơi xong), không gọi lúc bắt đầu. Giới hạn `recordPlay`: 60 lần mỗi 10 phút cho mỗi tài khoản (khách đếm theo IP), vượt ngưỡng trả `429 RATE_LIMITED` kèm `Retry-After` và không tăng `plays`; web bỏ qua lỗi này, màn kết quả vẫn hiện. Mọi lượt tăng `quizzes.plays` (RB-45). Request kèm token thì máy chủ ghi thêm tài khoản đã chơi xong quiz vào `quiz_plays` (một dòng cho mỗi tài khoản và quiz, cập nhật `completed_at` ở các lần sau; RB-102, DR-30); khách không ghi gì thêm. Không lưu điểm hay câu trả lời.

Đánh giá sao (BRD v1.0 BR-23, RB-102): chỉ tài khoản đã đăng nhập và đã tự chơi xong quiz (có dòng `quiz_plays`, tức đã gọi `POST .../plays` kèm token) mới chấm được; khách nhận `401`, chủ quiz và tài khoản chưa chơi xong nhận `403 QUIZ_RATING_NOT_ALLOWED`, tài khoản quản trị tổ chức nhận `403 REGULAR_ACCOUNT_ONLY` (không tự chơi, RB-43). Mỗi tài khoản một đánh giá cho mỗi quiz: `PUT` lần sau thay số sao cũ; `stars` ngoài 1..5 hay không phải số nguyên thì `400 VALIDATION_FAILED`. Quiz không còn công khai, chờ duyệt, nháp hay bị ẩn không nhận đánh giá mới (`404 QUIZ_NOT_PUBLIC`), đánh giá cũ vẫn giữ và người chấm vẫn gỡ được bằng `DELETE`. `PUT` và `DELETE` trả `200 { myRating, ratingAverage, ratingCount }` sau khi ghi; `DELETE` khi chưa chấm vẫn trả `200`.

`PublicQuizSummary`, `PublicQuizDetail` và `QuizSummary` (thư viện của chủ quiz) có `ratingCount` (số lượt) và `ratingAverage`: trung bình làm tròn 1 chữ số thập phân, **`null` khi ít hơn 3 lượt** (`QUIZ_RATING_MIN_COUNT_TO_SHOW`; web hiện "Chưa đủ đánh giá"). Làm tròn dùng `displayRatingAverage` ở contracts cho cả API và web. `GET /public-quizzes/{quizId}` có thêm `myRating`: số sao tài khoản đang xem đã chấm (gửi kèm token), `null` với khách hoặc khi chưa chấm. Quiz bị ẩn không có ở danh sách nên không hiện số liệu đánh giá.

`GET /public-quizzes`: `q` tìm trong tên quiz, mô tả và tên tác giả, không phân biệt hoa thường và dấu tiếng Việt (`cay avl va cay do` khớp "Cây AVL và cây đỏ-đen"; dấu câu như "-" vẫn phải khớp); bỏ khoảng trắng hai đầu, rỗng thì trả mọi quiz công khai. `sort` nhận `plays`, `updatedAt`, `title` (mặc định `-plays`), cùng thứ tự thì xếp theo id nên các trang không trùng, không sót. Phân trang `page`, `pageSize` (tối đa 100) như mục 1.

Quiz bị ẩn (`quizzes.public_hidden_at` khác null, RB-68) không có ở `GET /public-quizzes`, mọi route `/public-quizzes/{quizId}` trả `404 QUIZ_NOT_PUBLIC`; chủ quiz bật công khai (`PATCH /quizzes/{quizId}`, `POST .../publish` với `PUBLIC`) nhận `409 QUIZ_PUBLIC_BLOCKED`. Đội vận hành ẩn và bỏ ẩn theo `docs/operations/runbook.md` mục 7 (F38).

### Subjects (F10)

Môn học và kho quiz theo môn (BRD v0.7 BR-TEA-11, RB-54, RB-55). Môn thuộc tổ chức đang làm việc của người gọi; cần vai trò Giảng viên ở đó. Lớp "Chưa phân loại" là lớp có `subjectId` null. `ClassSummary` có thêm `subjectId`, `subjectCode`, `semester` (`HK1`, `HK2`, `HK3`), `academicYear` ("2026-2027"); `GET /classes?subjectId=none` lọc lớp chưa phân loại. Hiện mapper lớp chưa trả bốn trường này và `ClassQuery` chưa có `subjectId` (SCRUM-145).

| Phương thức | Đường dẫn                                 | Quyền   | Việc                                                                           | Quy tắc   |
| ----------- | ----------------------------------------- | ------- | ------------------------------------------------------------------------------ | --------- |
| GET         | `/subjects`                               | GV-TC   | Môn của tôi (`archived`, `q`, sort `code`, `name`, `createdAt`)                | BR-TEA-11 |
| POST        | `/subjects`                               | GV-TC   | Tạo môn: `code` (ví dụ CSC10004), `name`                                       | RB-54     |
| GET         | `/subjects/{subjectId}`                   | Chủ môn | Môn kèm lớp theo học kỳ (`terms`) và kho quiz                                  | BR-TEA-11 |
| PATCH       | `/subjects/{subjectId}`                   | Chủ môn | Đổi mã, tên, lưu trữ (`archived`)                                              | RB-54     |
| POST        | `/subjects/{subjectId}/quizzes`           | Chủ môn | Thêm quiz của tôi vào kho (`quizIds`), quiz đã có thì bỏ qua                   | RB-55     |
| DELETE      | `/subjects/{subjectId}/quizzes/{quizId}`  | Chủ môn | Bỏ quiz khỏi kho, không xoá quiz                                               | RB-55     |
| POST        | `/subjects/{subjectId}/classes`           | Chủ môn | Tạo lớp của môn: `name`, `semester`, `academicYear`, `copyLiveFormFromClassId` | RB-55     |
| PUT         | `/subjects/{subjectId}/classes/{classId}` | Chủ môn | Xếp lớp có sẵn vào môn và học kỳ                                               | RB-55     |

### Classes (E4, SCRUM-92)

| Phương thức | Đường dẫn                                                  | Quyền      | Việc                                                                | Màn, quy tắc           |
| ----------- | ---------------------------------------------------------- | ---------- | ------------------------------------------------------------------- | ---------------------- |
| GET         | `/class-enrollments/{code}`                                | Mở         | Tra cứu mã lớp cho link/QR, chỉ trả id và tên lớp                   | S-02; BR-CLS-02, RB-21 |
| GET         | `/classes`                                                 | GV-TC      | Lớp tôi dạy (lọc `archived`, `subjectId`; `none` là chưa phân loại) | T-11; RB-46; F10       |
| POST        | `/classes`                                                 | GV-TC      | Tạo lớp, sinh mã                                                    | T-11; BR-09            |
| GET         | `/classes/{classId}`                                       | Chủ sở hữu | Chi tiết lớp                                                        | T-12                   |
| PATCH       | `/classes/{classId}`                                       | Chủ sở hữu | Đổi tên                                                             | T-12                   |
| PATCH       | `/classes/{classId}/live-form`                             | Chủ sở hữu | Lưu biểu mẫu mặc định của lớp (`{ "form": { "fields": [...] } }`)   | F13                    |
| POST        | `/classes/{classId}/archive`                               | Chủ sở hữu | Lưu trữ lớp                                                         | T-12; RB-21            |
| POST        | `/classes/{classId}/unarchive`                             | Chủ sở hữu | Mở lại lớp đã lưu trữ                                               | T-12; BR-CLS-01, RB-24 |
| POST        | `/classes/{classId}/rotate-code`                           | Chủ sở hữu | Đổi mã, mã cũ hết hiệu lực                                          | T-12; RB-21            |
| GET         | `/classes/{classId}/members`                               | Chủ sở hữu | Danh sách lớp                                                       | T-12                   |
| POST        | `/classes/{classId}/members`                               | Chủ sở hữu | Thêm một sinh viên (MSSV, họ tên, email) không cần tệp              | RB-56, RB-106          |
| DELETE      | `/classes/{classId}/members/{accountId}`                   | Chủ sở hữu | Loại người học khỏi lớp                                             | T-12; RB-23            |
| GET         | `/classes/members/template`                                | GV-TC      | Tải file mẫu nhập danh sách lớp (CSV)                               | F11; RB-56             |
| POST        | `/classes/{classId}/members/import/preview`                | Chủ sở hữu | Xem trước từng dòng: hợp lệ, lỗi, đã có tài khoản                   | F11; RB-56             |
| POST        | `/classes/{classId}/members/import`                        | Chủ sở hữu | Nhập các dòng hợp lệ, tạo tài khoản chờ kích hoạt, gửi email        | F11; RB-56, RB-57      |
| POST        | `/classes/{classId}/members/{accountId}/resend-activation` | Chủ sở hữu | Gửi lại email kích hoạt một sinh viên                               | F12; RB-57             |
| POST        | `/classes/{classId}/members/resend-all-activations`        | Chủ sở hữu | Gửi lại cho mọi sinh viên chưa kích hoạt                            | F12; RB-57             |
| POST        | `/class-enrollments`                                       | NH-TC      | Vào lớp bằng mã (gọi lặp không tạo trùng)                           | S-02; RB-21, RB-46     |
| GET         | `/me/classes`                                              | NH-TC      | Lớp của tôi                                                         | S-11                   |

`GET /class-enrollments/{code}` chuẩn hóa mã không phân biệt hoa thường và trả `200` với `{ "id": "…", "name": "CSC10004 · Nhóm 2" }` khi mã hợp lệ. Mã không tồn tại hoặc đã bị đổi trả `404 CLASS_CODE_INVALID`; lớp đã lưu trữ trả `409 CLASS_ARCHIVED`. Endpoint không trả roster, email, tên giáo viên hay thông tin tổ chức. Endpoint này và `POST /class-enrollments` dùng chung giới hạn `joinClass` (20 lần sai mỗi phút mỗi IP, chỉ tính lần lỗi 4xx như mã sai, lớp đã lưu trữ; vào lớp thành công không tính): vượt ngưỡng trả `429 RATE_LIMITED` kèm `Retry-After`. Các route có giới hạn liệt kê ở `docs/operations/runbook.md` mục 8.1. Gửi lại email kích hoạt tối đa 5 lần mỗi giờ mỗi người (RB-57) chưa được kiểm (SCRUM-146).

`POST /classes/{classId}/archive` và `POST /classes/{classId}/unarchive` trả `200` với chi tiết lớp (như `GET /classes/{classId}`). Lưu trữ lớp đã lưu trữ trả `409 CLASS_ARCHIVED`; mở lại lớp chưa lưu trữ trả `409 CLASS_NOT_ARCHIVED`. Mở lại xoá mốc lưu trữ: mã lớp hiện tại nhận người mới, giảng viên đổi tên, giao bài và nhập danh sách như trước; roster và lịch sử giữ nguyên (RB-24). Cả hai ghi nhật ký (`class.archive`, `class.unarchive`, RB-69).

Nhập sinh viên vào lớp (F11, SCRUM-146):

- Tải file mẫu qua `GET /classes/members/template` (hoặc frontend tự sinh CSV), tối đa 500 dòng một lần nhập.
- `POST /classes/{classId}/members/import/preview`: kiểm tra và phân loại từng dòng theo kết quả `outcome` (`VALID`, `EXISTING_ACCOUNT`, `ALREADY_IN_CLASS`, `DUPLICATE_IN_FILE`, `DUPLICATE_STUDENT_ID_DIFF_EMAIL`, `INVALID_EMAIL`, `MISSING_STUDENT_ID`, `MISSING_NAME`). MSSV duy nhất trong tổ chức; cùng MSSV khác email thì báo lỗi.
- `POST /classes/{classId}/members/import`: thực hiện ghi nhận danh sách. Sinh viên chưa có tài khoản sẽ được tạo tài khoản chờ kích hoạt (`status: INACTIVE`), thêm vào tổ chức với vai trò `LEARNER`, gán vào lớp và bắn sự kiện `invitation.created` kèm token kích hoạt (F12). Sinh viên đã có tài khoản sẽ được thêm thẳng vào lớp (`status: JOINED`), nhận thông báo trong ứng dụng và email thông báo. Chỉ tài khoản đã kích hoạt thật (đã đồng ý điều khoản, có dòng tổ chức khác `INACTIVE`, hoặc chưa có dòng tổ chức nào nhưng Supabase báo email đã xác minh) mới là `EXISTING_ACCOUNT`; tài khoản có sẵn mà chưa kích hoạt, kể cả tài khoản Supabase tạo ở lần nhập trước mà ghi DB lỗi, là `VALID` và được xử lý như sinh viên mới (`INACTIVE`, token kích hoạt mới, email kích hoạt) nhưng không tạo lại người dùng Supabase. Nếu sinh viên được thêm vào nhiều lớp thì chỉ một tài khoản và chỉ kích hoạt một lần. Nhập lại cùng file không tạo trùng.
- `POST /classes/{classId}/members` (BRD v1.0 BR-27, RB-106): thêm một sinh viên, body `{ studentId, name, email }` (`AddClassMemberRequest`, cùng dạng một dòng nhập), trả `201 AddClassMemberResponse` (`member` là `ClassMemberView`, `accountCreated` cho biết đã tạo tài khoản chờ kích hoạt). MSSV không đủ 8 chữ số (`STUDENT_ID_PATTERN`), thiếu họ tên, email sai: `400 VALIDATION_FAILED`. MSSV đã thuộc email khác trong tổ chức hoặc email đã gắn MSSV khác: `409 STUDENT_ID_CONFLICT`. Đang trong lớp: `409 CLASS_MEMBER_EXISTS`. Email chưa có tài khoản xử lý như nhập tệp (tài khoản `INACTIVE`, email kích hoạt qua Supabase); Supabase chưa cấu hình thì `503 AUTH_NOT_CONFIGURED`.
- `POST /classes/{classId}/members/{accountId}/resend-activation` và `POST /classes/{classId}/members/resend-all-activations`: cập nhật token kích hoạt mới và gửi lại email kích hoạt cho một hoặc toàn bộ sinh viên chưa kích hoạt trong lớp.

### Assignments (E5, SCRUM-93)

| Phương thức | Đường dẫn                                                                | Quyền             | Việc                                                                                       | Màn, quy tắc                     |
| ----------- | ------------------------------------------------------------------------ | ----------------- | ------------------------------------------------------------------------------------------ | -------------------------------- |
| POST        | `/assignments`                                                           | GV-TC             | Giao bài cho một lớp hoặc mở link; chụp nội dung quiz                                      | T-04; RB-04, RB-22               |
| GET         | `/assignments`                                                           | GV-TC             | Bài tôi đã giao (lọc `classId`, `status`)                                                  | T-10                             |
| GET         | `/assignments/{assignmentId}`                                            | GV-TC, chủ sở hữu | Theo dõi: chưa làm, đang làm, đã nộp, chưa kích hoạt (`ORG_ROLE_REQUIRED` nếu mất vai trò) | T-08; RB-19, RB-30, RB-46, RB-59 |
| PATCH       | `/assignments/{assignmentId}`                                            | GV-TC, chủ sở hữu | Sửa tên bài (`title`), mở lại bài đã đóng (`status: "OPEN"`)                               | T-08; RB-04, RB-12, RB-105       |
| POST        | `/assignments/{assignmentId}/close`                                      | GV-TC, chủ sở hữu | Đóng bài, chốt mọi lượt đang làm, công bố (`ORG_ROLE_REQUIRED` nếu mất vai trò)            | T-08; RB-15, RB-19, RB-20, RB-46 |
| POST        | `/assignments/{assignmentId}/questions/{questionIndex}/accepted-answers` | GV-TC, chủ sở hữu | Thêm đáp án chấp nhận cho câu điền rồi chấm lại                                            | T-09; RB-104                     |
| GET         | `/me/assignments`                                                        | NH-TC             | Bài được giao từ mọi lớp và giảng viên                                                     | S-01; RB-11, RB-59               |
| POST        | `/assignments/{assignmentId}/attempts`                                   | NH-TC             | Bắt đầu lượt làm (đã có thì trả lượt cũ)                                                   | S-03; RB-11                      |
| GET         | `/attempts/{attemptId}`                                                  | Người làm         | Câu hỏi (không có đáp án), câu trả lời đã lưu, `version`                                   | S-04; RB-16                      |
| PUT         | `/attempts/{attemptId}/answers/{questionIndex}`                          | Người làm         | Lưu một câu trả lời kèm `version`                                                          | S-04, S-08; RB-13, RB-20         |
| PATCH       | `/attempts/{attemptId}`                                                  | Người làm         | Nhớ câu đang xem                                                                           | S-04                             |
| POST        | `/attempts/{attemptId}/submit`                                           | Người làm         | Nộp bài                                                                                    | S-05; RB-14                      |
| GET         | `/attempts/{attemptId}/result`                                           | Người làm         | Kết quả sau khi công bố                                                                    | S-06, S-07; RB-16                |
| POST        | `/attempts/{attemptId}/violations`                                       | Người làm         | Ghi một vi phạm khi làm bài; máy chủ đếm và tự chốt khi vượt giới hạn                      | S-04; RB-107, RB-108             |

Danh sách được giao gồm cả sinh viên chưa kích hoạt (RB-59). `GET /assignments/{assignmentId}` trả `RecipientProgress.activated = false` cho sinh viên đã được chốt vào lớp nhưng chưa kích hoạt; dòng này hiển thị là **Chưa kích hoạt** và không có lượt/điểm 0. Khi tài khoản được kích hoạt, sinh viên có thể xem và bắt đầu bài nếu bài còn `OPEN`. `GET /me/assignments` trả thêm `classId` để giao diện người học lọc bài theo lớp; danh sách được tổng hợp từ mọi lớp và giảng viên.

Sửa bài đã giao (BRD v1.0 BR-26, RB-105, AC-44): `PATCH /assignments/{assignmentId}` nhận `UpdateAssignmentRequest` (`title` 1–120 ký tự sau khi trim, `status` chỉ nhận `"OPEN"`), trả `200 AssignmentDetail`. Không có bài: `404 ASSIGNMENT_NOT_FOUND`; không còn vai trò Giảng viên ở tổ chức của lớp: `403 ORG_ROLE_REQUIRED`; không phải người giao: `403 NOT_OWNER`. Body không có `title` lẫn `status`: `400 VALIDATION_FAILED` "Cần gửi ít nhất một thay đổi.". `title` đổi tên hoạt động ở mọi trạng thái (danh sách bài, trang theo dõi, trang người học hiện tên mới); quiz gốc giữ tên, bản chụp câu hỏi không đổi; tên trùng tên hiện tại thì không ghi. `status: "OPEN"` mở lại bài `CLOSED` (`CLOSED → OPEN`, `closedAt` về `null`); bài đang `OPEN` thì bỏ qua, không lỗi. Lượt `SUBMITTED` và `AUTO_CLOSED` giữ nguyên, không mở cho làm tiếp (lưu, nộp vẫn trả `ATTEMPT_SUBMITTED`, `ASSIGNMENT_CLOSED`); người chưa bắt đầu bắt đầu được; vẫn một lượt mỗi tài khoản (RB-11). Kết quả ẩn lại cho tới khi đóng lần nữa (RB-16): `GET /attempts/{id}/result` và báo cáo bài trả `409 RESULT_NOT_PUBLISHED`, `GET /me/assignments` trả `correctCount: null`, bảng điểm lớp tạm bỏ cột của bài. Đóng lại bằng `POST /assignments/{id}/close` thì công bố lại và báo người học như lần đóng đầu. Bài giao cho lớp đã lưu trữ không mở lại được: `409 CLASS_ARCHIVED` (gửi kèm `title` thì cũng không ghi tên; chỉ đổi tên thì vẫn được). Hai yêu cầu mở lại cùng lúc: yêu cầu thua vẫn trả `200` với trạng thái hiện tại. Không đổi được câu hỏi (RB-04), lớp hay danh sách được giao (RB-22, RB-23). Đổi tên ghi nhật ký `assignment.update`, mở lại ghi `assignment.reopen` (RB-69).

Thêm đáp án chấp nhận rồi chấm lại (BRD v1.0 BR-25, RB-104): `POST /assignments/{assignmentId}/questions/{questionIndex}/accepted-answers` và `POST /live-sessions/{sessionId}/questions/{questionIndex}/accepted-answers` nhận `{ "answer": "…" }` (`AddAcceptedAnswerRequest`, 1–100 ký tự sau khi trim), trả `200 AcceptedAnswerRegradeResult` (`acceptedAnswers` sau khi thêm, `changedCount` số bài làm vừa tăng điểm). Chỉ sửa bản chụp của hoạt động, quiz gốc không đổi. Bài giao `OPEN` hay `CLOSED` đều được; live phải `ENDED` (`409 LIVE_NOT_ENDED`). Câu không phải `FILL_IN`: `422 QUESTION_NOT_FILL_IN`. Đáp án trùng theo cách so của câu: `409 ACCEPTED_ANSWER_EXISTS`. Đủ 10 đáp án hoặc câu số mà đáp án không phải số: `400 VALIDATION_FAILED`. Không có endpoint xoá đáp án: điểm chỉ tăng. Máy chủ chấm lại mọi bài làm (bài giao tính điểm từ bản chụp; live ghi lại `live_answers.correct`, `points`), người có điểm tăng ở kết quả đã công bố nhận thông báo "Điểm đã được cập nhật". **Đang làm:** trả `501` cho tới khi xong.

Lưu câu trả lời (RB-13, SCRUM-282): `PUT /attempts/{attemptId}/answers/{questionIndex}` nhận `SaveAnswerRequest`. `choice` cho một đáp án, Đúng/Sai, khảo sát, là chỉ số trong `[0, số lựa chọn của câu)` (Đúng/Sai: 0 Đúng, 1 Sai; khảo sát tới 6 lựa chọn); ngoài khoảng hoặc gửi cho dạng khác trả `400 VALIDATION_FAILED`. `response: AnswerValue` cho dạng khác. `null` tường minh là xoá: gửi `{ "choice": null, "response": null }` để bỏ chọn, câu thành chưa trả lời; thiếu `response` thì giữ nguyên `response` đã lưu. `response` phải đúng cấu trúc của dạng câu (`validateAnswerValue` với `partial: true`): nhận câu đang làm dở như `{ "choices": [] }`, `{ "text": "" }`, `matches` còn `null`, nhưng sai khoá, sai kiểu, thừa khoá, chỉ số ngoài khoảng, `matches` sai độ dài hay `order` không đủ mục trả `400 VALIDATION_FAILED`, không ghi. Dữ liệu cũ lưu sai cấu trúc được coi là chưa trả lời khi đọc, chấm điểm, báo cáo; không gây lỗi 500.

Giới hạn thời gian (BRD v1.0 BR-29, RB-109): `POST /assignments` nhận `timeLimitMinutes` (1–300, `null` hoặc bỏ trống là không giới hạn), chốt lúc giao. Lượt có `deadlineAt = startedAt + timeLimitMinutes`; `AttemptView` trả `deadlineAt` và `serverTime` để web đếm ngược theo giờ máy chủ (NFR-09). Tại hoặc sau hạn: `PUT /attempts/{attemptId}/answers/{questionIndex}` trả `409 ATTEMPT_TIME_UP` và lượt chuyển `AUTO_CLOSED` với `closeReason: "TIME_UP"`, giữ các câu đã lưu, `closedAt` bằng `deadlineAt`. Lượt hết giờ được chốt khi có yêu cầu chạm tới (mở lượt, lưu, trang theo dõi, đóng bài). `closeReason` (`ASSIGNMENT_CLOSED`, `TIME_UP`, `VIOLATIONS`) có trong `AttemptView`, `AttemptResult` và `RecipientProgress`. **Đang làm (SCRUM-280):** gửi `timeLimitMinutes` khác `null` trả `501`.

Chống gian lận (BRD v1.0 BR-28, RB-107, RB-108): `POST /assignments` nhận `antiCheat` (`AntiCheatSettings`: `detectLeavePage`, `requireFullscreen`, `blockCopy`, `blurOnLeave`, `watermark`, `maxViolations` 1–20 hoặc `null`), chốt lúc giao; `null` là không bật. `MyAssignmentView` và `AttemptView` trả cài đặt để người học thấy trước khi bắt đầu. Trình duyệt gửi từng sự kiện tới `POST /attempts/{attemptId}/violations` (`RecordViolationRequest`: `eventId` UUID, `type`, `clientAt` tuỳ chọn), trả `200 RecordViolationResponse` (`counted`, `violationCount`, `maxViolations`, `remaining`, `status`, `closeReason`). `LEAVE_PAGE`, `FULLSCREEN_EXIT`, `SCREENSHOT_KEY` tính vào giới hạn, cùng loại cách nhau dưới 2 giây (giờ máy chủ) tính một lần; `COPY`, `PASTE`, `CONTEXT_MENU` chỉ ghi nhận; gửi lặp cùng `eventId` không đếm thêm. Vượt `maxViolations` thì lượt chuyển `AUTO_CLOSED`, `closeReason: "VIOLATIONS"`, ghi nhật ký `attempt.violation_lock`; lưu đáp án sau đó trả `409 ATTEMPT_LOCKED_VIOLATIONS`. Sự kiện của lượt đã nộp, đã chốt hay bài không bật chống gian lận không được ghi (`counted: false`). Giới hạn tần suất `recordViolation` (120 sự kiện mỗi 10 phút mỗi tài khoản). `RecipientProgress` có `violationCount` và `violations` (số theo loại) cho trang theo dõi, báo cáo, tệp Excel. **Đang làm (SCRUM-275, SCRUM-276):** gửi `antiCheat` khác `null` và endpoint vi phạm trả `501`.

Câu hỏi chụp lúc giao hiện chỉ giữ trắc nghiệm một đáp án; chụp đủ dạng câu bằng `toQuestionSnapshot` và nhận `response` là việc của SCRUM-155.

### Live (E6, SCRUM-94)

Tạo phiên: nếu không gửi `advanceMode` thì dùng `TEACHER`; nếu không gửi `questionDuration` thì dùng 30 giây (RB-25).

Điểm theo tốc độ (BRD v1.0 BR-30, RB-110): `POST /live-sessions` nhận `speedScoring` (mặc định `false`), không đổi sau khi bắt đầu; `LiveHostView.speedScoring` trả lại. Khi bật, câu đúng được `speedPoints(t, questionDuration)` = round(100 × (1 − 0,5 × t / T)) điểm (50 đến 100; hàm ở `@aquora/contracts`), t tính từ lúc máy chủ mở câu cho người đó tới lúc máy chủ nhận đáp án đầu tiên. Bảng xếp hạng, kết quả người chơi và cột điểm của báo cáo dùng điểm này; độ chính xác, số đúng và bảng điểm lớp vẫn theo số câu đúng.

| Phương thức | Đường dẫn                                                               | Quyền                                         | Việc                                                                                                                                  | Màn, quy tắc                                  |
| ----------- | ----------------------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| GET         | `/live-avatars`                                                         | Mở                                            | Danh mục con vật, màu và phụ kiện từ cấu hình API                                                                                     | G-01, G-02; RB-35                             |
| POST        | `/live-sessions`                                                        | Đăng nhập (không phải QT); live lớp cần GV-TC | Tạo phiên: mở hoặc theo lớp, cách chuyển câu, thời lượng câu, biểu mẫu riêng nếu có; sinh PIN                                         | T-04; RB-04, RB-25, RB-38                     |
| GET         | `/live-sessions/{sessionId}`                                            | Chủ phiên                                     | Trạng thái cho màn host, câu hiện tại, `serverTime`                                                                                   | T-05 đến T-07                                 |
| PATCH       | `/live-sessions/{sessionId}`                                            | Chủ phiên                                     | Ẩn hoặc hiện nhân vật trên màn chiếu                                                                                                  | T-05; RB-42                                   |
| POST        | `/live-sessions/{sessionId}/start`                                      | Chủ phiên                                     | Bắt đầu (cần ít nhất một người)                                                                                                       | T-05; RB-07, RB-08                            |
| POST        | `/live-sessions/{sessionId}/next-question`                              | Chủ phiên                                     | Chuyển câu (chế độ giáo viên chuyển)                                                                                                  | T-06; RB-08                                   |
| POST        | `/live-sessions/{sessionId}/end`                                        | Chủ phiên                                     | Kết thúc phiên                                                                                                                        | T-06; RB-05                                   |
| POST        | `/live-sessions/{sessionId}/questions/{questionIndex}/accepted-answers` | Chủ phiên                                     | Phiên đã kết thúc: thêm đáp án chấp nhận cho câu điền rồi chấm lại (mục Assignments); đang làm, trả `501`                             | T-09; RB-104                                  |
| GET         | `/live-sessions/{sessionId}/participants`                               | Chủ phiên                                     | Người trong sảnh, tiến độ và giá trị biểu mẫu đã nhập                                                                                 | T-05, T-06                                    |
| DELETE      | `/live-sessions/{sessionId}/participants/{participantId}`               | Chủ phiên                                     | Loại người tham gia khi phòng còn CHỜ                                                                                                 | T-05; RB-41                                   |
| GET         | `/live-rooms/{pin}`                                                     | Mở                                            | Tìm phòng theo PIN và nhận biểu mẫu của phiên nếu là live lớp                                                                         | G-01, G-07; RB-06, RB-07                      |
| POST        | `/live-sessions/{sessionId}/participants`                               | Mở (cả live lớp, RB-58)                       | Vào phòng với tên, nhân vật và `formAnswers` nếu phiên có biểu mẫu; nhận `participantToken`; đủ 120 người thì `409 LIVE_ROOM_FULL`    | G-01, G-02, S-10; RB-22, RB-35, RB-40, RB-100 |
| GET         | `/live-sessions/{sessionId}/participants/me`                            | Khách                                         | Trạng thái của tôi: câu hiện tại (không có đáp án), đã trả lời chưa, `serverTime`, `lastResult` khi câu đã khoá; dùng khi kết nối lại | G-02 đến G-06; NFR-04; RB-16                  |
| GET         | `/live-sessions/{sessionId}/participants/me/result`                     | Khách                                         | Sau khi kết thúc: kết quả từng câu của tôi, đáp án đúng, giải thích (`LiveParticipantResult`); chưa kết thúc thì `409 LIVE_NOT_ENDED` | G-05; RB-16, RB-103                           |
| PATCH       | `/live-sessions/{sessionId}/participants/me`                            | Khách                                         | Đổi nhân vật khi phòng còn CHỜ                                                                                                        | G-02; RB-36                                   |
| PUT         | `/live-sessions/{sessionId}/participants/me/answers/{questionIndex}`    | Khách                                         | Trả lời một câu (idempotent)                                                                                                          | G-03, G-04; RB-09, RB-10, RB-26               |
| DELETE      | `/live-sessions/{sessionId}/participants/me`                            | Khách                                         | Tự rời phòng khi còn CHỜ: gỡ khỏi danh sách của chủ phiên, trả `204`                                                                  | G-02; RB-41, NFR-04                           |

Đúng sai từng câu (BRD v1.0 RB-16, RB-39, AC-58): `ParticipantStateView.lastResult` là `LiveQuestionOutcome` `{ questionIndex, answered, correct, correctAnswer }` của chính người gọi ở câu hiện tại, chỉ có khi phiên `RUNNING`, `advanceMode` là `TEACHER`, đã tới mốc `questionEndsAt` (câu khoá, RB-26) và giáo viên chưa chuyển câu; mọi trường hợp khác trả `null` (câu chưa khoá, chế độ tự động, phòng chờ, phiên đã kết thúc, người bị loại). `correct`: `true` đúng, `false` sai hoặc chưa trả lời (`answered: false`), `null` với câu không chấm điểm (`POLL`, `OPEN_ENDED`) để màn hình chỉ báo "đã ghi nhận". `correctAnswer` cùng dạng `AttemptResult.items[].correctAnswer` (chỉ số theo thứ tự hiển thị trên thiết bị), `null` khi `correct` là `null`; `correct` theo `live_answers.correct` đã lưu lúc chấm. Không có điểm, hạng (RB-28, RB-29) hay giải thích (RB-103 chỉ có ở `…/participants/me/result` sau khi kết thúc). Câu khoá không có tín hiệu Socket.IO: máy khách tự gọi lại `GET …/participants/me` ngay sau `questionEndsAt` như trước (ADR-0003).

Rời phòng (`DELETE …/participants/me`): khách bấm "Về trang đầu" ở sảnh thì web gọi endpoint này; API xoá người đó khỏi phiên, phát `participant.left` để chủ phiên tải lại danh sách, và tên được trả lại cho người vào sau (RB-40). Chỉ nhận khi phòng còn CHỜ: đã bắt đầu thì `409 LIVE_ALREADY_STARTED`, đã kết thúc thì `LIVE_ENDED`. Token cũ hết hiệu lực; muốn vào lại thì nhập PIN như người mới. Đóng tab hay mất mạng không gọi endpoint này nên vẫn giữ chỗ (NFR-04).

Tên trùng (RB-40): API đánh số `"test"`, `"test (2)"`, `"test (3)"` theo người **còn trong phòng**. Người đã rời (dòng bị xoá) hay bị loại (`kickedAt` khác null) không giữ tên, nên người vào sau đặt cùng tên trong phòng không còn ai tên đó thì nhận đúng `"test"`. Ràng buộc database: unique `(session_id, name)` chỉ áp cho người chưa bị loại (`live_participants_active_name_key`).

Live lớp không cần đăng nhập (F14, RB-22, RB-24, RB-58): người vào bằng PIN hoặc QR và form; mã định danh khớp MSSV của sinh viên trong lớp thì kết quả gắn vào sinh viên đó (`ParticipantView.linkedStudent`, chỉ host thấy), không khớp là "Ngoài danh sách". Cùng MSSV vào lần hai từ thiết bị khác trả `409 STUDENT_ALREADY_JOINED` cho tới khi host cho vào lại.

| Phương thức | Đường dẫn                           | Quyền     | Việc                                                          | Quy tắc |
| ----------- | ----------------------------------- | --------- | ------------------------------------------------------------- | ------- |
| GET         | `/live-sessions/{sessionId}/roster` | Chủ phiên | Đã gắn, "Ngoài danh sách", sinh viên vắng (chỉ phiên `CLASS`) | RB-58   |

Ghép tay với sinh viên trong lớp và cho vào lại từ thiết bị khác: bảng ở mục "Live lớp không cần đăng nhập (F14)" bên dưới.

Biểu mẫu live lớp (F13): `PATCH /classes/{classId}/live-form` nhận `{ "form": { "fields": [...] } }` và trả `ClassDetail.liveForm`. Mỗi trường có `id` ổn định, `type` (`NUMBER`, `LETTERS`, `TEXT`, `EMAIL`, `SELECT`), `label`, `required`; có thể thêm `placeholder`, `minLength`, `maxLength`, `minValue`, `maxValue`, `options`, `identifier`, `displayName`. Tối đa 6 trường; chỉ một trường được đánh dấu mã định danh và một trường tên hiển thị. `NUMBER` là **chuỗi chữ số** để giữ số 0 đầu MSSV. `SELECT` cần danh sách lựa chọn. Lưu mẫu của lớp chỉ dành cho chủ lớp đang hoạt động.

Khi `POST /live-sessions` tạo phiên `CLASS`, có thể gửi `form` riêng; bỏ trống thì chụp `liveForm` của lớp vào phiên. `GET /live-rooms/{pin}` và `GET /live-sessions/{id}` trả `form` của phiên. Người mới vào live lớp gửi `formAnswers` là đối tượng `id → chuỗi`; API kiểm tra lại mọi trường và trả `400 VALIDATION_FAILED` kèm `errors` theo trường khi sai. Mã định danh không trùng trong phiên; tên hiển thị dùng làm tên người chơi. Chỉ host thấy `formAnswers` ở danh sách người tham gia; CSV báo cáo phiên thêm cột theo thứ tự trường của biểu mẫu. Live mở bằng PIN giữ nguyên luồng cũ.

Realtime (Socket.IO, SCRUM-99, ADR-0003): máy chủ phát một sự kiện `live.changed` với `reason` là `participant.joined`, `participant.updated`, `participant.left`, `answer.received`, `session.updated`, `session.started`, `question.opened` hoặc `session.ended`. Tín hiệu chỉ báo "có thay đổi"; frontend gọi lại endpoint REST tương ứng. Người nhận và endpoint cần gọi của từng `reason` xem ADR-0003 mục 4. Hết giờ không có tín hiệu: máy khách tự khoá theo `questionEndsAt` và gọi lại REST.

Kết nối: namespace `/live`, path `/api/socket.io` (`LIVE_SOCKET`), trường `auth` là `{ sessionId, token }` (chủ phiên, JWT Supabase) hoặc `{ sessionId, participantToken }` (người tham gia). Bắt tay lỗi thì máy khách nhận `connect_error` có `message` tiếng Việt và `data.code`: `UNAUTHENTICATED`, `LIVE_NOT_FOUND`, `NOT_OWNER`, `PARTICIPANT_NOT_FOUND`, `PARTICIPANT_KICKED`. Khi bật `AUTH_DEV_BYPASS`, header `X-Dev-Account-Id` trong yêu cầu bắt tay thay được `token`. Cài đặt: `apps/api/src/modules/live/live.gateway.ts`.

Web nghe `LIVE_SOCKET.event` rồi lấy dữ liệu REST, không hỏi lại mỗi 2 giây (F34). Khi socket chưa nối hoặc bị ngắt, REST dự phòng mỗi 10 giây; `connect`, trở lại tab và có mạng lại đều đồng bộ ngay. Nhiều tín hiệu trong lúc chờ hoặc một request đang chạy được gộp, có một lần đồng bộ bổ sung sau đó; khi phiên kết thúc (`ENDED`) thì đóng kết nối socket. Bắt tay host lấy JWT mới nhất qua callback `auth`; người chơi dùng token đã lưu, không gọi lại API tạo người chơi. Timer và khoá đáp án vẫn dựa vào `serverTime`/`questionEndsAt`, có request đồng bộ một lần khi hết hạn vì hết giờ không phát socket.

Nhân vật (RB-35, RB-36): `GET /live-avatars` công khai trả `{ animals: [{ id, label }], colors: [{ hex, label }], accessories: [{ id, label }] }` từ cấu hình cố định phía API, không đọc database và không trả ảnh. Con vật `cat`, `bear`, `fox`, `penguin`, `slime`; màu `#FF9A3D`, `#FF8FB1`, `#5EE6C0`, `#B58CFF`, `#4DD0F5`, `#FFE14D`; phụ kiện `none`, `wizard`, `shades`, `crown`, `headset`, `bow`. FE lấy danh mục qua API và dùng SVG ở `Character.tsx` để vẽ. Bỏ `avatar` khi vào phòng hoặc đổi nhân vật để máy chủ chọn ngẫu nhiên. Giá trị ngoài danh mục trả `400 AVATAR_INVALID`. Không lưu nhân vật vào hồ sơ tài khoản.

#### Live lớp không cần đăng nhập (F14)

Live `CLASS` nhận khách bằng PIN/QR và biểu mẫu, không yêu cầu tài khoản hoặc tư cách thành viên lớp. Tài khoản đang đăng nhập chỉ hỗ trợ điền sẵn; không dùng tài khoản để thay thế MSSV đã nhập. Nếu lớp chưa có mẫu, phiên mới dùng mẫu MSSV và Họ tên mặc định.

Tên hiển thị sau khi bỏ khoảng trắng đầu/cuối phải có 1–16 ký tự cho cả live lớp và live mở (RB-40). Live lớp lấy tên từ trường `displayName` của biểu mẫu; nếu không có thì dùng tên tài khoản hoặc `name` đã nhập. Tên vượt 16 ký tự trả `400 NAME_INVALID`, kể cả khi các trường biểu mẫu khác hợp lệ.

API gắn mã định danh với `OrgMember.studentId` của tổ chức sở hữu lớp và chỉ nhận sinh viên đang trong lớp (`removedAt = null`, trạng thái tổ chức `JOINED` hoặc `INACTIVE`). MSSV giữ nguyên dạng chuỗi, chỉ bỏ khoảng trắng đầu/cuối. Không khớp vẫn chơi, host thấy `studentLink.status = UNMATCHED` (Ngoài danh sách). Liên kết kết quả (`linkedAccountId`, `linkedStudentId`) tách khỏi tài khoản đăng nhập; F16 dùng liên kết này làm nguồn bảng điểm, không dùng tên hiển thị hay `accountId` đăng nhập.

| Phương thức | Đường dẫn                                                       | Quyền     | Nội dung                                                                                                                                                                 |
| ----------- | --------------------------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET         | `/live-sessions/{id}/join-profile`                              | Đăng nhập | `{ name, email, studentId }` của chính người gọi; MSSV thuộc lớp của phiên, không khớp thì null.                                                                         |
| POST        | `/live-sessions/{id}/participants/{participantId}/allow-rejoin` | Host      | Cho người chưa bị loại vào lại một lần trên thiết bị khác khi phiên chưa kết thúc; trả 204.                                                                              |
| PATCH       | `/live-sessions/{id}/participants/{participantId}/link`         | Host      | Sau khi kết thúc, nhận `{ "accountId": "UUID sinh viên" }` để ghép tay, hoặc `{ "accountId": null }` để bỏ qua/bỏ liên kết; trả 200 với `ParticipantView.linkedStudent`. |

`POST /live-sessions/{id}/participants` nhận thêm `participantToken` tùy chọn trong body. Cùng trình duyệt gửi token đã lưu để khôi phục đúng người chơi, kể cả khi phiên đang chạy; không tạo dòng hoặc đặt lại đáp án/timer. Token sai/phòng khác trả `404 PARTICIPANT_NOT_FOUND`; người đã bị loại trả `403 PARTICIPANT_KICKED`; phiên đã kết thúc trả `409 LIVE_ENDED`.

Thiết bị khác gửi lại MSSV đã có trả `409 STUDENT_ALREADY_JOINED`: “MSSV này đã vào phòng, nếu bạn bị mất kết nối hãy báo giảng viên”. Sau khi host cấp quyền, lần vào kế tiếp dùng MSSV đó nhận token mới cho dòng người chơi cũ; token cũ hết hiệu lực, quyền vào lại được tiêu thụ nguyên tử. Không nhận người mới sau khi phiên bắt đầu.

Host nhận `studentLink: { accountId, studentId, status }` và `rejoinAllowed` ở danh sách người chơi; trạng thái là `MATCHED`, `UNMATCHED`, `IGNORED`. Người chơi khác không nhận các trường này. Báo cáo host nhận cùng `studentLink`; CSV bổ sung MSSV đã gắn và trạng thái ghép. Một sinh viên chỉ có một kết quả được gắn trong phiên; ghép trùng trả `409 STUDENT_ALREADY_LINKED`, phải bỏ liên kết cũ trước. Ghép sang người không có MSSV trong lớp trả `403 NOT_IN_CLASS_ROSTER`; ghép trước khi kết thúc trả `409 LIVE_NOT_ENDED`. Live `OPEN` giữ nguyên hành vi.

### Reports (E7, SCRUM-95)

Báo cáo và CSV chỉ dành cho chủ hoạt động sau khi live `ENDED` hoặc bài giao `CLOSED` (BR-TEA-08).
Bài còn `OPEN` trả `409 RESULT_NOT_PUBLISHED`, kể cả đã có lượt nộp; xem tiến độ qua `GET /assignments/{id}`.
Người khác chủ sở hữu vẫn bị từ chối quyền trước khi kiểm tra công bố (RB-19).

`denominator` là số lượt đã chốt (`SUBMITTED`, `AUTO_CLOSED`) của bài giao hoặc số người được tính trong live.
Khi `denominator = 0`, `participants` rỗng, các số đếm và tỷ lệ bằng 0; giao diện hiển thị **chưa có dữ liệu**,
phân biệt với `denominator > 0` nhưng tỷ lệ đúng 0%. Người chưa bắt đầu và lượt đang làm không vào mẫu số bài giao.
`gradedQuestionCount` là số câu được chấm; `POLL` và `OPEN_ENDED` không nằm trong mẫu số điểm (RB-17a).
Mỗi `questions[]` có `type`; câu khảo sát có `answerDistribution`, còn câu trả lời mở có `openEndedAnswers`.

| Phương thức | Đường dẫn                                | Quyền                                          | Việc                                                       | Màn, quy tắc             |
| ----------- | ---------------------------------------- | ---------------------------------------------- | ---------------------------------------------------------- | ------------------------ |
| GET         | `/activities`                            | Đăng nhập                                      | Danh sách hoạt động của tôi: live và bài giao (lọc `type`) | T-10                     |
| GET         | `/live-sessions/{sessionId}/leaderboard` | Chủ phiên: toàn bộ; Khách: top 10 và hạng mình | Bảng xếp hạng cuối phiên, đồng hạng 1, 1, 3                | T-07, G-05; RB-28, RB-29 |
| GET         | `/live-sessions/{sessionId}/report`      | Chủ phiên                                      | Báo cáo phiên live: từng người, từng câu                   | T-09; RB-17, RB-18       |
| GET         | `/assignments/{assignmentId}/report`     | Chủ sở hữu                                     | Báo cáo bài giao: lượt chốt, tỷ lệ đúng từng câu           | T-09; RB-30              |
| GET         | `/live-sessions/{sessionId}/report.csv`  | Chủ phiên                                      | Xuất CSV                                                   | T-09                     |
| GET         | `/assignments/{assignmentId}/report.csv` | Chủ sở hữu                                     | Xuất CSV                                                   | T-09                     |
| GET         | `/me/history`                            | Đăng nhập                                      | Lịch sử làm bài và live của tôi                            | S-09                     |

Leaderboard chỉ ẩn `rows[].avatar` ở response của chủ phiên khi bật `hideAvatars` (RB-42).
Người chơi hợp lệ dùng `X-Participant-Token` hoặc Bearer vẫn nhận nhân vật đã chọn trong `rows` và `me`,
kể cả khi hạng bản thân nằm ngoài top 10; dữ liệu không có nhân vật vẫn trả `null`.
Công tắc không sửa dữ liệu nhân vật, điểm, thứ hạng hay quyền xem leaderboard (RB-29, BR-LIV-02).
Công tắc ẩn bảng xếp hạng trên màn chiếu (RB-42) chỉ lưu ở trình duyệt của chủ phiên, không có endpoint; màn chiếu của chủ phiên (T-07) đọc endpoint này sau khi phiên kết thúc.

### Gradebook (F16)

Bảng điểm lớp tính từ hoạt động đã công bố, không lưu riêng (BRD v0.7 BR-TEA-13, BR-LRN-09, RB-60): bài về nhà đã đóng, live lớp đã kết thúc (chỉ người đã gắn sinh viên, người bị mời ra khỏi phòng không tính; RB-41), kiểm tra giấy đã công bố, bài tự luận đã công bố (`ESSAY_EXAM`: bài làm đã duyệt, `score` là tổng điểm đã duyệt, `grade10` của bài làm; RB-82). Hoạt động không có câu chấm điểm (chỉ khảo sát, trả lời mở) không thành cột, không tính vào trung bình. Ô sinh viên không tham gia là `null`, không tính 0; `average10` là trung bình thang 10 của các ô có điểm. Người gọi cần còn vai trò Giảng viên trong tổ chức của lớp (`ORG_ROLE_REQUIRED`, RB-46) và là chủ lớp (`NOT_OWNER`, RB-19).

| Phương thức | Đường dẫn                           | Quyền          | Việc                                            | Quy tắc                        |
| ----------- | ----------------------------------- | -------------- | ----------------------------------------------- | ------------------------------ |
| GET         | `/classes/{classId}/gradebook`      | GV-TC, chủ lớp | Bảng điểm; mất vai trò nhận `ORG_ROLE_REQUIRED` | BR-TEA-13; RB-19, RB-46, RB-60 |
| GET         | `/classes/{classId}/gradebook.xlsx` | GV-TC, chủ lớp | Xuất Excel, MSSV dạng chữ; cùng quyền bảng điểm | BR-TEA-13; RB-19, RB-46        |
| GET         | `/me/grades`                        | NH-TC          | Điểm đã công bố của tôi ở mọi lớp               | BR-LRN-09; RB-60               |

### Paper exams (E12, F21 đến F23)

Kiểm tra giấy và chấm bằng ảnh phiếu (BRD v0.7 BR-13, BR-TEA-10, RB-47 đến RB-53). Luồng, bố cục phiếu, nhận dạng, ảnh: [paper-exams.md](paper-exams.md). Danh sách cần vai trò Giảng viên ở một tổ chức (`ORG_ROLE_REQUIRED`, RB-46); mọi endpoint theo bài cần vai trò Giảng viên trong tổ chức của lớp và là chủ bài (`ORG_ROLE_REQUIRED`, `NOT_OWNER`, RB-19, RB-46). Trạng thái bài `DRAFT` → `SCANNING` → `PUBLISHED`.

| Phương thức | Đường dẫn                                 | Quyền   | Việc                                                                                                                                                                                  | Feature, quy tắc              |
| ----------- | ----------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| GET         | `/paper-exams`                            | GV-TC   | Bài tôi tạo (lọc `classId`, `status`, `q`)                                                                                                                                            | F21                           |
| POST        | `/paper-exams`                            | GV-TC   | Tạo bài từ quiz đã xuất bản cho một lớp: bố cục, số mã đề, cách trộn                                                                                                                  | F21; RB-47, RB-48             |
| GET         | `/paper-exams/{examId}`                   | Chủ bài | Câu (có đáp án), câu bị loại, mã đề                                                                                                                                                   | F21                           |
| PATCH       | `/paper-exams/{examId}`                   | Chủ bài | Đổi tên, bố cục, số mã đề, cách trộn (chỉ `DRAFT`, trừ đổi tên)                                                                                                                       | F21; RB-48                    |
| DELETE      | `/paper-exams/{examId}`                   | Chủ bài | Xoá bài chưa có phiếu                                                                                                                                                                 | F21                           |
| POST        | `/paper-exams/{examId}/versions`          | Chủ bài | Trộn lại mọi mã đề (chỉ `DRAFT`)                                                                                                                                                      | F21; RB-48                    |
| POST        | `/paper-exams/{examId}/lock`              | Chủ bài | Chốt đề, sang `SCANNING`                                                                                                                                                              | F21; RB-48                    |
| GET         | `/paper-exams/{examId}/pdf`               | Chủ bài | PDF: `kind=exam&version=101` (đề), `kind=sheet` (phiếu trống), `kind=roster-sheets` (phiếu in sẵn tên cả lớp; bài gắn buổi thi thì ghi phòng, ghế, mã đề và xếp theo chỗ)             | F21                           |
| POST        | `/paper-exams/{examId}/sheets`            | Chủ bài | `multipart/form-data`: `image` (JPEG, PNG, tối đa 10 MB), `source` (`CAMERA`, `UPLOAD`), `clientUploadId` (UUID, tùy chọn: gửi lại cùng mã thì trả phiếu đã có); nhận dạng, chấm, lưu | F22, F27; RB-49, RB-50, RB-73 |
| POST        | `/paper-exams/{examId}/sheet-files`       | Chủ bài | `multipart/form-data`: `file` là PDF quét, mỗi trang một phiếu                                                                                                                        | F22                           |
| GET         | `/paper-exams/{examId}/sheets`            | Chủ bài | Phiếu của bài (lọc `status`; hàng chờ là `NEEDS_REVIEW`)                                                                                                                              | F22; RB-50                    |
| GET         | `/paper-sheets/{sheetId}`                 | Chủ bài | Phiếu, URL ảnh có hạn 10 phút (`null` khi ảnh đã xoá 30 ngày sau công bố), kết quả nhận dạng thô                                                                                      | F22; RB-53                    |
| PATCH       | `/paper-sheets/{sheetId}`                 | Chủ bài | Sửa MSSV, mã đề, ô tô; xác nhận (`CONFIRMED`) hoặc loại (`REJECTED`); phiếu của bài khác chỉ loại được                                                                                | F22; RB-50                    |
| DELETE      | `/paper-sheets/{sheetId}`                 | Chủ bài | Xoá phiếu và ảnh                                                                                                                                                                      | F22                           |
| PATCH       | `/paper-exams/{examId}/questions/{index}` | Chủ bài | Sửa đáp án đúng của một câu, chấm lại mọi phiếu                                                                                                                                       | F23; RB-52                    |
| GET         | `/paper-exams/{examId}/results`           | Chủ bài | Kết quả từng sinh viên, thống kê từng câu, sinh viên chưa có phiếu                                                                                                                    | F23; RB-51                    |
| GET         | `/paper-exams/{examId}/results.xlsx`      | Chủ bài | Xuất Excel                                                                                                                                                                            | F23                           |
| POST        | `/paper-exams/{examId}/publish`           | Chủ bài | Công bố điểm vào bảng điểm lớp (còn phiếu `NEEDS_REVIEW` thì `409 PAPER_SHEETS_NEED_REVIEW`)                                                                                          | F23; RB-51                    |

Phiếu `NEEDS_REVIEW` có `issues`: `STUDENT_ID_UNREADABLE`, `VERSION_UNREADABLE`, `NOT_IN_ROSTER`, `DUPLICATE_STUDENT`, `LOW_CONFIDENCE`, `MULTIPLE_MARKS`, `WRONG_EXAM`. `marks[p]` luôn theo vị trí in trên phiếu (câu p của mã đề, ô 0 là A); kết quả (`PaperScore`) theo câu gốc. Request mẫu: `apps/api/http/paper-exams.http`.

### Essay exams (E13, F28 đến F30)

Bài kiểm tra tự luận trên giấy (BRD v0.9 BR-17, BR-TEA-15, RB-75 đến RB-82). Luồng, phiếu, đọc trang: [essay-exams.md](essay-exams.md). Danh sách cần vai trò Giảng viên ở một tổ chức (`ORG_ROLE_REQUIRED`, RB-46); mọi endpoint theo bài cần vai trò Giảng viên trong tổ chức của lớp và là chủ bài (`ORG_ROLE_REQUIRED`, `NOT_OWNER`, RB-19, RB-46). Riêng `my-result` cho sinh viên có bài làm đã duyệt trong bài đã công bố. Trạng thái `DRAFT` → `COLLECTING` → `PUBLISHED`.

| Phương thức | Đường dẫn                                 | Quyền     | Việc                                                                                                      | Feature, quy tắc         |
| ----------- | ----------------------------------------- | --------- | --------------------------------------------------------------------------------------------------------- | ------------------------ |
| GET         | `/essay-exams`                            | GV-TC     | Bài tôi tạo (lọc `classId`, `status`, `q`)                                                                | F28                      |
| POST        | `/essay-exams`                            | GV-TC     | Tạo bài cho một lớp: câu, điểm tối đa, đáp án mẫu, rubric, số dòng                                        | F28; RB-75               |
| GET         | `/essay-exams/{examId}`                   | Chủ bài   | Câu, rubric, đáp án mẫu, vùng trả lời từng câu trên phiếu                                                 | F28                      |
| PATCH       | `/essay-exams/{examId}`                   | Chủ bài   | Sửa tên, câu, rubric, bật tắt AI (sau khi chốt chỉ tên, AI, rubric, đáp án mẫu)                           | F28; RB-75               |
| DELETE      | `/essay-exams/{examId}`                   | Chủ bài   | Xoá bài nháp                                                                                              | F28                      |
| POST        | `/essay-exams/{examId}/lock`              | Chủ bài   | Chốt đề, sang `COLLECTING`                                                                                | F28; RB-75               |
| GET         | `/essay-exams/{examId}/pdf`               | Chủ bài   | PDF phiếu: `kind=sheet` (một bộ trống), `kind=roster-sheets` (mỗi sinh viên một bộ)                       | F28; RB-76               |
| POST        | `/essay-exams/{examId}/pages`             | Chủ bài   | `multipart/form-data`: `image`, `clientUploadId`; đọc trang, gom bài làm, xếp hàng gợi ý                  | F29; RB-76, RB-77        |
| GET         | `/essay-exams/{examId}/scripts`           | Chủ bài   | Bài làm: trạng thái, số trang đã nhận, điểm đã duyệt                                                      | F30                      |
| GET         | `/essay-scripts/{scriptId}`               | Chủ bài   | Từng câu: chữ AI chép, điểm gợi ý, độ tin cậy, lý do chấm tay, lịch sử điểm, URL ảnh vùng trả lời 10 phút | F30; RB-78, RB-79, RB-82 |
| PATCH       | `/essay-scripts/{scriptId}`               | Chủ bài   | Sửa điểm từng tiêu chí, nhận xét, duyệt                                                                   | F30; RB-78, RB-82        |
| POST        | `/essay-exams/{examId}/approve-confident` | Chủ bài   | Duyệt hàng loạt bài mà mọi câu trên ngưỡng tin cậy                                                        | F30; RB-79               |
| POST        | `/essay-exams/{examId}/publish`           | Chủ bài   | Công bố vào bảng điểm lớp (thang 10); còn bài chưa duyệt thì `409 ESSAY_SCRIPTS_NEED_REVIEW`              | F30; RB-82               |
| GET         | `/essay-exams/{examId}/pages`             | Chủ bài   | Trang ảnh đã nhận (lọc `status`, ví dụ `NEEDS_REVIEW`), URL ảnh 10 phút                                   | F30; RB-77               |
| PATCH       | `/essay-pages/{pageId}`                   | Chủ bài   | Gán trang chờ (hoặc trang gom nhầm) cho MSSV và số trang, hoặc `reject: true` để bỏ trang                 | F30; RB-77               |
| GET         | `/essay-exams/{examId}/my-result`         | Đăng nhập | Điểm từng câu, từng tiêu chí và nhận xét đã duyệt của tôi sau khi công bố                                 | F30; RB-78               |

### Games (E14, F42, F43)

Trò chơi lớp học trình chiếu (BRD v1.0 BR-18, BR-TEA-16, BR-TEA-17, RB-83 đến RB-86). Luồng, quy tắc, màn hình: [games.md](games.md). Mọi endpoint cần vai trò Giảng viên trong một tổ chức (GV-TC); sau khi tạo chỉ chủ trò chơi thao tác. Bản nháp lưu được khi còn lỗi: response có `issues` và `valid`; chỉ trình chiếu khi `valid`. Tiến độ lượt chơi không lưu ở máy chủ.

| Phương thức | Đường dẫn               | Quyền | Việc                                                                                                     | Feature, quy tắc       |
| ----------- | ----------------------- | ----- | -------------------------------------------------------------------------------------------------------- | ---------------------- |
| GET         | `/games`                | GV-TC | Trò chơi của tôi (lọc `kind`, tìm `q`), mới sửa trước                                                    | F42, F43; RB-83        |
| POST        | `/games`                | GV-TC | Tạo `KEYWORD` (ô chữ 5 hàng trống) hoặc `PICTURE` (lưới 3×3 trống)                                       | F42, F43; RB-83        |
| GET         | `/games/{gameId}`       | Chủ   | Nội dung, `issues`, `valid`; Lật tranh có URL ảnh 10 phút                                                | F42, F43; RB-85        |
| PATCH       | `/games/{gameId}`       | Chủ   | Đổi `title` hay thay `content` (cùng loại); sai cấu trúc thì `400 VALIDATION_FAILED`                     | F42, F43; RB-84, RB-85 |
| DELETE      | `/games/{gameId}`       | Chủ   | Xoá trò chơi và ảnh                                                                                      | F42, F43               |
| PUT         | `/games/{gameId}/image` | Chủ   | `multipart/form-data`: `image` (JPEG, PNG, tối đa 5 MB), thay ảnh cũ; Ô chữ thì `422 GAME_IMAGE_INVALID` | F43; RB-85             |
| DELETE      | `/games/{gameId}/image` | Chủ   | Bỏ ảnh của Lật tranh                                                                                     | F43; RB-85             |

### Exam rooms (E14, F45 đến F47)

Sơ đồ phòng thi, buổi thi, xếp chỗ, mã đề theo chỗ, coi thi (BRD v1.0 BR-19, BR-TEA-19 đến BR-TEA-21, RB-87 đến RB-92). Quy tắc, màn hình: [exam-rooms.md](exam-rooms.md). Mọi endpoint cần vai trò Giảng viên trong tổ chức (GV-TC); sau khi tạo chỉ chủ thao tác. Buổi đã kết thúc thì các thao tác sửa trả `409 SEATING_FINISHED`.

| Phương thức | Đường dẫn                                           | Quyền | Việc                                                                                    | Feature, quy tắc       |
| ----------- | --------------------------------------------------- | ----- | --------------------------------------------------------------------------------------- | ---------------------- |
| GET         | `/exam-rooms`                                       | GV-TC | Sơ đồ phòng của tôi                                                                     | F45; RB-87             |
| POST        | `/exam-rooms`                                       | GV-TC | Tạo sơ đồ (`name`, `layout`)                                                            | F45; RB-87             |
| GET         | `/exam-rooms/{roomId}`                              | Chủ   | Xem sơ đồ                                                                               | F45; RB-87             |
| PATCH       | `/exam-rooms/{roomId}`                              | Chủ   | Sửa sơ đồ; buổi thi đã tạo giữ bản sao                                                  | F45; RB-87             |
| DELETE      | `/exam-rooms/{roomId}`                              | Chủ   | Xoá sơ đồ; buổi thi đã tạo không đổi                                                    | F45; RB-87             |
| GET         | `/exam-seatings`                                    | GV-TC | Buổi thi của tôi (lọc `classId`)                                                        | F45                    |
| POST        | `/exam-seatings`                                    | GV-TC | Tạo buổi cho lớp của mình trên sơ đồ của mình, gắn bài giấy tuỳ chọn                    | F45; RB-88             |
| GET         | `/exam-seatings/{seatingId}`                        | Chủ   | Chi tiết: sơ đồ, người dự thi, ghế, mã đề, điểm danh, vi phạm                           | F45; RB-88             |
| PATCH       | `/exam-seatings/{seatingId}`                        | Chủ   | Sửa tên, giờ, ghi chú, `participantIds`                                                 | F45; RB-88             |
| DELETE      | `/exam-seatings/{seatingId}`                        | Chủ   | Xoá buổi thi                                                                            | F45; RB-88             |
| POST        | `/exam-seatings/{seatingId}/arrange`                | Chủ   | Xếp chỗ (`order`, `spacing`) và gán mã đề; thiếu ghế thì `409 SEATING_NOT_ENOUGH_SEATS` | F45, F46; RB-89, RB-90 |
| POST        | `/exam-seatings/{seatingId}/move`                   | Chủ   | Chuyển một người sang ghế; ghế có người thì đổi chỗ                                     | F45; RB-89             |
| PUT         | `/exam-seatings/{seatingId}/attendance`             | Chủ   | Điểm danh một người: `PRESENT`, `ABSENT`, `LATE` hay `null`                             | F47; RB-91             |
| POST        | `/exam-seatings/{seatingId}/incidents`              | Chủ   | Ghi vi phạm                                                                             | F47; RB-91             |
| DELETE      | `/exam-seatings/{seatingId}/incidents/{incidentId}` | Chủ   | Xoá một vi phạm ghi nhầm                                                                | F47; RB-91             |
| POST        | `/exam-seatings/{seatingId}/finish`                 | Chủ   | Kết thúc buổi thi, chốt điểm danh và vi phạm                                            | F47; RB-91             |
| POST        | `/exam-seatings/{seatingId}/reopen`                 | Chủ   | Mở lại trong 24 giờ sau khi kết thúc (`409 SEATING_REOPEN_EXPIRED`)                     | F47; RB-91             |
| GET         | `/exam-seatings/{seatingId}/pdf?kind=`              | Chủ   | `seat-list`, `sign-sheet`, `minutes`                                                    | F46, F47; RB-90, RB-91 |
| GET         | `/exam-seatings/{seatingId}/reconcile`              | Chủ   | Đối chiếu điểm danh với phiếu đã xác nhận của bài giấy                                  | F47; RB-92             |

Mã màn P-01 (Khám phá quiz công khai, `/explore`) và P-02 (Tự chơi, `/practice/[quizId]`) là mã mới cho hai màn thêm ngày 06/11/2026; cần bổ sung vào bản đồ màn hình ở `docs/design/02`.

### Tournaments (BR-31, SCRUM-278)

Giải đấu nhiều vòng (BRD v1.0 BR-31, RB-111 đến RB-113, DR-32, AC-50). **Mọi endpoint trả `501 NOT_IMPLEMENTED` tới khi SCRUM-278 xong; làm trên nhánh riêng, không chặn v1.0.** Kiểu request, response và hằng số: `libs/shared/contracts/src/lib/tournaments.ts`. Quy tắc chi tiết: JSDoc "Quy tắc" ở `apps/api/src/modules/tournaments/tournaments.service.ts`. Request mẫu: `apps/api/http/tournaments.http`.

Mọi route cần đăng nhập (khách không vào được giải); tài khoản quản trị tổ chức nhận `403 REGULAR_ACCOUNT_ONLY` (RB-43). Giải không thuộc tổ chức nên không cần vai trò Giảng viên. "Chủ giải" là người tạo giải; "Người chơi" là tài khoản đã vào giải bằng mã, kể cả đã bị loại.

| Phương thức | Đường dẫn                                                  | Quyền                | Việc                                                                                                                                                               | Quy tắc        |
| ----------- | ---------------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- |
| GET         | `/tournaments`                                             | Đăng nhập            | Giải tôi tạo (`owned: true`) và giải tôi tham gia, mới tạo trước                                                                                                   | BR-31          |
| POST        | `/tournaments`                                             | Đăng nhập            | Tạo giải: `name` (1–120 ký tự), `description` (tối đa 500); hệ thống cấp `code` 6 ký tự; trả `TournamentDetail`                                                    | RB-111         |
| GET         | `/tournaments/{tournamentId}`                              | Chủ giải, người chơi | Chi tiết và các vòng; chỉ chủ giải thấy `code`; người chơi có `me`; PIN vòng live đang chạy cho chủ giải và người còn trong giải                                   | RB-111, RB-112 |
| PATCH       | `/tournaments/{tournamentId}`                              | Chủ giải             | Đổi `name`, `description` (null: xoá) khi giải chưa kết thúc                                                                                                       | RB-111         |
| POST        | `/tournaments/join`                                        | Đăng nhập            | Vào giải bằng `code`, tên trong giải `name` (bỏ trống: tên tài khoản); vào lặp trả cùng `tournamentId`; giới hạn `joinTournament`                                  | RB-111, RB-40  |
| DELETE      | `/tournaments/{tournamentId}/participants/{participantId}` | Chủ giải             | Loại người chơi khi giải còn `REGISTRATION`; trả 204                                                                                                               | RB-111         |
| POST        | `/tournaments/{tournamentId}/rounds`                       | Chủ giải             | Thêm vòng kế tiếp: `quizId` (đã xuất bản), `kind` (`LIVE`, `ASSIGNMENT`), tuỳ chọn `live` hoặc `assignment` (lưu ở `tournament_rounds.settings`, dùng khi mở vòng) | RB-112         |
| POST        | `/tournaments/{tournamentId}/rounds/{roundIndex}/start`    | Chủ giải             | Mở vòng: tạo phiên live (PIN) hoặc bài giao cho người chơi còn trong giải; vòng đầu chuyển giải sang `RUNNING`                                                     | RB-112         |
| POST        | `/tournaments/{tournamentId}/rounds/{roundIndex}/finish`   | Chủ giải             | Chốt điểm vòng sau khi phiên live kết thúc hoặc bài đóng; `keepTopN` tuỳ chọn; trả bảng điểm đầy đủ                                                                | RB-113         |
| POST        | `/tournaments/{tournamentId}/end`                          | Chủ giải             | Kết thúc giải khi không có vòng đang chạy; bảng điểm chốt                                                                                                          | RB-113         |
| GET         | `/tournaments/{tournamentId}/standings`                    | Chủ giải, người chơi | Bảng điểm theo các vòng đã kết thúc; chủ giải thấy toàn bộ, người chơi thấy 10 dòng đầu và dòng của mình (`isMe`)                                                  | RB-113, RB-29  |

Quy tắc chính:

- Vòng đời giải `REGISTRATION` → `RUNNING` → `ENDED`; kết thúc được cả khi còn `REGISTRATION`. Vòng `PENDING` → `RUNNING` → `ENDED`, mỗi lúc chỉ một vòng `RUNNING`, mở theo thứ tự `roundIndex`. Giải đã kết thúc: mọi thao tác sửa trả `409 TOURNAMENT_ENDED`.
- Vào giải: mã sai hoặc giải đã kết thúc `404 TOURNAMENT_CODE_INVALID`; giải đã bắt đầu `409 TOURNAMENT_REGISTRATION_CLOSED`; đủ 120 người `409 TOURNAMENT_FULL` (RB-100). Tên trong giải 1–16 ký tự, tên trùng được đánh số (RB-40). Mã giải duy nhất giữa các giải chưa kết thúc.
- Vòng chọn quiz đã xuất bản của chủ giải (`QUIZ_NOT_FOUND`, `NOT_OWNER`, `QUIZ_NOT_PUBLISHED`). Vòng live là phiên live thường, chỉ nhận người chơi còn trong giải bằng tài khoản (`403 NOT_A_TOURNAMENT_PLAYER`, `403 TOURNAMENT_ELIMINATED`); chủ giải điều khiển phiên bằng các endpoint `/live`. Vòng bài tự làm giao cho đúng người chơi còn lại lúc mở vòng.
- Mở vòng khi đang có vòng khác chạy: `409 TOURNAMENT_ROUND_RUNNING`. Chốt vòng khi phiên live chưa kết thúc hoặc bài chưa đóng: `409 TOURNAMENT_ROUND_NOT_ENDED`. Kết thúc giải khi có vòng đang chạy: `409 TOURNAMENT_ROUND_RUNNING`.
- Điểm vòng: live là điểm của phiên (có điểm tốc độ nếu bật, RB-110), bài tự làm là số câu đúng × 100; không tham gia được 0. Điểm giải là tổng các vòng đã kết thúc, xếp hạng giảm dần, đồng hạng 1, 1, 3, không phá hoà bằng thời gian. Điểm chỉ công bố sau khi vòng kết thúc (RB-16).
- `keepTopN` (1 đến 120): người còn trong giải ngoài top N bị loại (`eliminatedAfterRound`); người đồng hạng ở vị trí N đều được giữ. Người bị loại vẫn xem giải và bảng điểm nhưng không vào được vòng sau.
- Người không phải chủ giải hay người chơi nhận `403 NOT_A_TOURNAMENT_PLAYER`; thao tác của chủ giải do người khác gọi nhận `403 NOT_OWNER`.
- Nhật ký (RB-69): `tournament.create`, `tournament.round_add`, `tournament.round_start`, `tournament.eliminate`, `tournament.end`. Kết quả giải không vào bảng điểm lớp.

### Hiển thị bảng điểm lớp và điểm cá nhân (F16)

Trên web, chi tiết lớp có bảng điểm và nút tải Excel có xác thực. Trang `/learn/grades` chỉ hiện điểm của người đăng nhập ở các lớp chưa bị loại. Các cột xếp theo mốc công bố; ô chưa tham gia là `null`, không tính vào trung bình. Câu khảo sát và trả lời mở không tính vào số câu chấm được. Excel giữ MSSV dạng chữ và giữ ô chưa tham gia trống.

### Live đa dạng câu hỏi (F19)

`POST /live-sessions` chụp mọi dạng câu hỏi bằng bộ chuyển đổi chung; thứ tự hiển thị của câu sắp xếp/ghép cặp được trộn một lần lúc mở phiên. `ParticipantStateView.question` và `LiveHostView.currentQuestion` dùng `AnyQuestionForPlayer`, không chứa đáp án đúng trước khi khoá. `GET participants/me` trả thêm `myResponse` để khôi phục câu trả lời đã gửi.

`PUT /live-sessions/{id}/participants/me/answers/{index}` nhận `response: AnswerValue`; vẫn nhận `choice` của client cũ. Cấu trúc: `{ choice }` cho một đáp án, Đúng/Sai và khảo sát; `{ choices }` cho nhiều đáp án; `{ text }` cho điền/trả lời mở; `{ order }` và `{ matches }` dùng chỉ số đã hiển thị trên thiết bị. Dữ liệu sai cấu trúc, trùng chỉ số, chỉ số vượt giới hạn hoặc vượt độ dài trả `400 VALIDATION_FAILED`. `choice` là số nguyên từ 0 đến `max(QUESTION_LIMITS.choiceOptionCount, QUESTION_LIMITS.pollOptions.max) - 1` (khảo sát có tới 6 lựa chọn) và phải thuộc câu: một đáp án, khảo sát theo số lựa chọn, Đúng/Sai 0 hoặc 1, dạng khác không nhận `choice` số; sai thì `400 VALIDATION_FAILED`. Gửi cả `choice` và `response` mà `choice` khác `response.choice` (hoặc `response` không phải dạng chọn một) cũng trả `400 VALIDATION_FAILED`; `choice` lưu luôn lấy từ câu trả lời được chấm nên thống kê theo `choice` khớp điểm. Gửi lại cùng câu giữ nguyên câu trả lời đầu; không ghi đè, không cộng điểm. `gradeAnswer` trong contracts là nguồn chấm chung; khảo sát/trả lời mở không có điểm và không nằm trong mẫu số độ chính xác. Báo cáo và leaderboard có `gradedQuestionCount` khi phiên chứa câu không chấm.

| Phương thức | Đường dẫn                                                       | Quyền | Kết quả                                                                                                                                                                                                                         |
| ----------- | --------------------------------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET         | `/live-sessions/{id}/questions/{index}/results`                 | Host  | `LiveQuestionResults`: số phiếu từng lựa chọn, phân bố `distribution` của câu điền/thứ tự/ghép cặp, tổng câu trả lời và câu mở (không kèm tên người gửi). Chỉ đọc khi câu đã khoá, nếu còn nhận đáp án trả `409 ANSWER_LOCKED`. |
| PATCH       | `/live-sessions/{id}/questions/{index}/answers/{participantId}` | Host  | `{ "hidden": true }` để ẩn câu mở trước khi chiếu; `false` để cho hiện lại. Trả 204, phát `session.updated` cho host.                                                                                                           |

Host xem được thống kê theo câu ở cả chế độ giáo viên và tự động. Câu mở mặc định chưa chiếu; host duyệt/ẩn rồi chủ động bật hiển thị. Giao diện điện thoại dùng nút lên/xuống cho thứ tự và danh sách chọn cho ghép cặp, hỗ trợ bàn phím và chạm.
