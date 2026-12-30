# Tích hợp Classail vào Moodle bằng LTI 1.3 (báo cáo khả thi)

- Ngày: 05/12/2026
- Task Jira: SCRUM-279 (F62)
- Trạng thái: **báo cáo nghiên cứu.** Quyết định làm thật ở [ADR-0013](../adr/0013-tich-hop-lms-lti.md) (11/12/2026): LMS cấu hình trong trang quản trị, bật tắt không cần sửa code, mọi LMS hỗ trợ LTI 1.3 đi chung một luồng. Biến `LTI_PLATFORM*`, `LTI_STATE_*`, `LTI_ORG_ID`, `LTI_EMAIL_DOMAINS` của bản thử (mục 10) không còn; vận hành ở [docs/backend/lti.md](../backend/lti.md).
- Căn cứ trong repo: ADR-0001, ADR-0002, ADR-0003, ADR-0008; `apps/api/prisma/schema.prisma`; `docs/backend/rest-api.md` (xác thực, Classes, Assignments, Gradebook); BRD v1.0 mục 5.2 (LMS/SIS nằm ngoài v1.0), RB-16, RB-22, RB-23, RB-57, RB-62 đến RB-64.
- Nguồn bên ngoài: danh sách ở mục 9. Thông tin về Moodle và thư viện được kiểm tra ngày 05/12/2026.
- Bản thử (SCRUM-349, 09/12/2026): chạy được đủ luồng trên Moodle 5.3 thật. Điều đã xác nhận, bác bỏ và việc cho v1.1 ở **mục 10**; demo chạy lại bằng repo riêng [Classail/lti-demo](https://github.com/Classail/lti-demo) (`docs/backend/lti.md` mục 7).

## 1. Mục tiêu và kết luận

**Mục tiêu:** giảng viên dạy trên Moodle của trường thêm một hoạt động "Classail" vào khoá học, chọn quiz của mình; sinh viên bấm vào hoạt động thì mở bài trên Classail mà không cần đăng nhập lần nữa; điểm tự về sổ điểm Moodle.

**Kết luận: khả thi cho v1.1, với phạm vi hẹp.**

| Hạng mục                                                   | v1.1     | Ghi chú                                                                |
| ---------------------------------------------------------- | -------- | ---------------------------------------------------------------------- |
| Mở Classail từ Moodle (launch LTI 1.3, OIDC)               | Có       | Moodle 5.3 hỗ trợ đầy đủ LTI 1.3 phía platform                         |
| Giảng viên chọn quiz khi thêm hoạt động (Deep Linking 2.0) | Có       | Moodle mở màn chọn nội dung của tool trong hộp thoại iframe            |
| Đẩy điểm về sổ điểm Moodle (AGS 2.0, chỉ Score)            | Có       | Gửi `grade10` (thang 10) khi bài đóng, khi chấm lại                    |
| Chỉ bài tự làm (assignment)                                | Có       | Live qua LTI để sau: PIN, sảnh và màn chiếu không hợp với cửa sổ nhúng |
| Đăng ký tool thủ công (copy URL, Client ID)                | Có       | Mỗi trường làm một lần                                                 |
| Đồng bộ danh sách lớp (NRPS 2.0)                           | Sau v1.1 | v1.1 thêm sinh viên vào lớp khi họ mở hoạt động lần đầu                |
| Đăng ký động (Dynamic Registration)                        | Sau v1.1 | Moodle hỗ trợ; tiết kiệm thao tác khi có nhiều trường                  |
| Chứng nhận 1EdTech                                         | Không    | Không cần cho đồ án                                                    |

Ba điều kiện để v1.1 làm được:

1. Chủ dự án duyệt mô-đun `lti` mới trong `apps/api/src` (cấu trúc đang khoá bởi `structure.json`), 6 đến 7 bảng mới và ADR.
2. Sửa hoặc thêm ngoại lệ cho vài quy tắc BRD: danh sách được giao chốt lúc giao bài (RB-22, RB-23), tài khoản chỉ kích hoạt qua link email (RB-57), đồng ý điều khoản (RB-62) khi người dùng đến từ Moodle.
3. Có một Moodle thật của trường (hoặc bản sandbox) để thử trước khi phát hành, và quản trị Moodle đồng ý chia sẻ email người dùng với tool.

Ước lượng: bản thử cho buổi demo 19/12 khoảng **7 người-ngày**; bản v1.1 (launch, Deep Linking, AGS) khoảng **30 đến 36 người-ngày** (mục 6).

## 2. LTI 1.3 hoạt động thế nào trong trường hợp của Classail

### 2.1 Vai trò

| Thuật ngữ LTI   | Trong dự án                                                                     |
| --------------- | ------------------------------------------------------------------------------- |
| Platform (LMS)  | Moodle của trường                                                               |
| Tool            | Classail: API NestJS trên Render nhận launch, web Next.js trên Vercel hiển thị  |
| `iss` (issuer)  | Địa chỉ gốc của Moodle (`$CFG->wwwroot`), ví dụ `https://moodle.example.edu.vn` |
| `client_id`     | Moodle sinh ra khi đăng ký tool; một Moodle một `client_id` cho Classail        |
| `deployment_id` | Moodle dùng id của loại tool (`typeid`); một đăng ký có thể có nhiều deployment |
| Resource link   | Một hoạt động Classail trong một khoá học Moodle                                |
| Context         | Khoá học Moodle                                                                 |

### 2.2 Đăng ký: thủ công và động

**Thủ công (đề xuất cho v1.1).** Quản trị Moodle vào _Site administration > Plugins > Activity modules > External tool > Manage tools > configure a tool manually_ và điền các URL của Classail:

| Trường trên Moodle                           | Giá trị Classail (staging, ví dụ)                                               |
| -------------------------------------------- | ------------------------------------------------------------------------------- |
| Tool URL                                     | `https://<api>/api/v1/lti/launch`                                               |
| LTI version                                  | LTI 1.3                                                                         |
| Public key type / Public keyset              | Keyset URL, `https://<api>/api/v1/lti/jwks`                                     |
| Initiate login URL                           | `https://<api>/api/v1/lti/login`                                                |
| Redirection URI(s)                           | `https://<api>/api/v1/lti/launch`                                               |
| Supports Deep Linking, Content Selection URL | Bật; `https://<api>/api/v1/lti/launch` (một URL nhận mọi loại message)          |
| Default launch container                     | New window (đề xuất v1.1, xem mục 5.2)                                          |
| Services: Assignment and Grade Services      | "Use this service for grade sync only" hoặc "…and column management"            |
| Services: Names and Role Provisioning        | Không dùng ở v1.1                                                               |
| Privacy                                      | Chia sẻ tên: Always; chia sẻ email: Always; Accept grades from the tool: Always |

Sau khi lưu, nút "View configuration details" của tool hiện các giá trị Classail cần nhập ngược lại: Platform ID (`iss`), Client ID, Deployment ID, Public keyset URL (`/mod/lti/certs.php`), Access token URL (`/mod/lti/token.php`), Authentication request URL (`/mod/lti/auth.php`). Giảng viên cũng có thể tự thêm tool ở mức khoá học nếu quản trị cho phép.

**Động (sau v1.1).** Quản trị Moodle dán URL đăng ký của Classail vào ô Tool URL và bấm "Add LTI Advantage". Moodle mở URL đó kèm `openid_configuration` và `registration_token`; Classail đọc cấu hình OpenID của Moodle (phải kiểm tra URL khớp issuer), POST bản đăng ký (gồm `initiate_login_uri`, `redirect_uris`, `jwks_uri`, `scope`, khối `https://purl.imsglobal.org/spec/lti-tool-configuration`), nhận `client_id`, rồi gọi `postMessage({subject:'org.imsglobal.lti.close'})`. Tool vào trạng thái chờ, quản trị Moodle duyệt mới chạy. Với Classail, URL đăng ký nên kèm mã một lần do quản trị tổ chức tạo trên Classail, để biết đăng ký này thuộc tổ chức nào.

### 2.3 Luồng launch (OIDC do bên thứ ba khởi tạo)

```
Trình duyệt          Moodle                         Classail API (Render)                Classail web (Vercel)
   │ bấm hoạt động     │                                   │                                   │
   │──────────────────▶│ form POST tới Initiate login URL  │                                   │
   │◀──────────────────│ iss, login_hint, target_link_uri, │                                   │
   │                   │ lti_message_hint, client_id,      │                                   │
   │                   │ lti_deployment_id                 │                                   │
   │──────────────────────────────────────────────────────▶│ 1. tìm đăng ký theo iss+client_id │
   │                                                       │    sinh state, nonce, lưu 10 phút │
   │◀──────────────────────────────────────────────────────│ 302 tới /mod/lti/auth.php         │
   │──────────────────▶│ scope=openid, response_type=id_token, response_mode=form_post,        │
   │                   │ prompt=none, client_id, redirect_uri, login_hint, lti_message_hint,   │
   │                   │ state, nonce                                                          │
   │◀──────────────────│ form tự gửi: id_token, state      │                                   │
   │──────────────────────────────────────────────────────▶│ 2. kiểm id_token (mục 2.4)        │
   │                                                       │ 3. ghép người dùng, lớp, hoạt động│
   │                                                       │ 4. tạo vé một lần (60 giây)       │
   │◀──────────────────────────────────────────────────────│ 302 tới web /lti/launch#t=<vé>    │
   │─────────────────────────────────────────────────────────────────────────────────────────▶│
   │                                                       │◀── POST /lti/sessions {vé} ───────│
   │                                                       │─── phiên Supabase, đường dẫn ────▶│ 5. vào trang bài
```

`login_hint` của Moodle là id người dùng Moodle; `lti_message_hint` là JSON Moodle tự đọc lại, Classail chỉ chuyển tiếp nguyên văn.

### 2.4 Kiểm id_token

Theo LTI Security Framework mục 5.1.3 và LTI Core 1.3 mục 5.3:

| Kiểm tra                                                                                      | Sai thì                          |
| --------------------------------------------------------------------------------------------- | -------------------------------- |
| Chữ ký RS256 bằng khoá trong JWKS của Moodle, chọn theo `kid`                                 | Từ chối                          |
| `iss` đúng Platform ID đã đăng ký; `aud` chứa `client_id`; có `azp` thì bằng `client_id`      | Từ chối                          |
| `exp` chưa qua, `iat` không quá xa (cho lệch tối đa 60 giây)                                  | Từ chối                          |
| `nonce` khớp bản đã lưu ở bước 1 và chưa dùng (xoá ngay khi dùng)                             | Từ chối (chống phát lại)         |
| `state` khớp, gắn với trình duyệt đã bắt đầu (mục 5.3)                                        | Từ chối                          |
| `deployment_id` thuộc đăng ký này                                                             | Từ chối                          |
| `message_type` là `LtiResourceLinkRequest` hoặc `LtiDeepLinkingRequest`; `version` là `1.3.0` | Từ chối                          |
| `target_link_uri` trong token là địa chỉ của Classail                                         | Từ chối                          |
| Không có `sub` (launch ẩn danh)                                                               | Báo lỗi tiếng Việt, không mở bài |

Moodle 5.3 đặt `exp = iat + 60` giây (`lti_sign_jwt` trong `mod/lti/locallib.php`), nên launch phải được xử lý trong vòng một phút sau khi Moodle ký.

Claim Classail dùng (tiền tố `https://purl.imsglobal.org/spec/lti/claim/`): `deployment_id`, `resource_link.id`, `context.id`, `context.title`, `context.label`, `roles`, `custom`, `lis.person_sourcedid` (Moodle điền `idnumber` của người dùng), cùng `sub`, `email`, `name` của OIDC. Claim AGS: `https://purl.imsglobal.org/spec/lti-ags/claim/endpoint`.

### 2.5 JWKS và xoay khoá

- Classail có một cặp khoá RSA 2048 bit (hoặc lớn hơn) để ký: phản hồi Deep Linking và client assertion khi xin access token. Khoá công khai công bố ở `GET /api/v1/lti/jwks`, mỗi khoá có `kid` riêng, không dùng lại `kid` cho khoá khác.
- Xoay khoá: thêm khoá mới vào JWKS trước, bắt đầu ký bằng khoá mới, giữ khoá cũ trong JWKS một thời gian chồng lấn (đề xuất 7 ngày), rồi bỏ. Spec không quy định chu kỳ; đề xuất 12 tháng hoặc ngay khi nghi lộ.
- JWKS của Moodle: tải theo `kid`, cache theo `cache-control`; gặp `kid` lạ thì tải lại một lần. Thư viện `jose` (đã có trong repo, `SupabaseJwtGuard` đang dùng `createRemoteJWKSet`) làm sẵn việc này.

### 2.6 Deep Linking 2.0: giảng viên chọn quiz

1. Trong form thêm hoạt động External tool, giảng viên bấm "Select content". Moodle gửi `LtiDeepLinkingRequest` qua cùng luồng OIDC, trong một hộp thoại iframe.
2. Claim `deep_linking_settings` có `deep_link_return_url`, `accept_types` (phải có `ltiResourceLink`), `accept_presentation_document_targets`, `accept_multiple`, `data`.
3. Classail hiện danh sách quiz đã xuất bản của giảng viên (dùng lại `GET /quizzes`), giảng viên chọn một quiz.
4. API ký JWT `LtiDeepLinkingResponse`: `iss` = `client_id`, `aud` = issuer của Moodle, `deployment_id`, `nonce` mới, `data` trả lại nguyên văn, `content_items`:

```json
[
  {
    "type": "ltiResourceLink",
    "title": "CSC10004 · Cây AVL",
    "url": "https://<api>/api/v1/lti/launch",
    "custom": { "classail_link": "<id liên kết>" },
    "lineItem": {
      "scoreMaximum": 10,
      "label": "CSC10004 · Cây AVL",
      "resourceId": "<id liên kết>",
      "tag": "classail"
    }
  }
]
```

5. Web gửi JWT về `deep_link_return_url` bằng form tự submit, tham số tên `JWT`. Moodle tạo hoạt động và cột điểm với điểm tối đa 10.

`resource_link.id` chỉ có ở lần launch đầu tiên sau đó, nên Classail ghép `classail_link` với `resource_link.id` khi hoạt động được mở lần đầu.

### 2.7 AGS 2.0: đẩy điểm về sổ điểm Moodle

- Launch có claim AGS với `scope`, `lineitems`, và `lineitem` khi hoạt động có đúng một cột điểm. Moodle có thể đổi URL nên lưu bản mới nhất mỗi lần launch.
- Xin access token: POST tới Access token URL của Moodle với `grant_type=client_credentials`, `client_assertion_type=urn:ietf:params:oauth:client-assertion-type:jwt-bearer`, `client_assertion` (JWT ký bằng khoá của Classail: `iss` = `sub` = `client_id`, `aud` = token URL, `iat`, `exp` 5 phút, `jti`), `scope` cần dùng. Cache token tới gần hạn (thường 3600 giây).
- Gửi điểm: `POST {lineitem}/scores`, `Content-Type: application/vnd.ims.lis.v1.score+json`.

| Trường Score       | Classail gửi                                                                                    |
| ------------------ | ----------------------------------------------------------------------------------------------- |
| `userId`           | `sub` của sinh viên trên Moodle                                                                 |
| `scoreGiven`       | `grade10` (= số câu đúng / số câu được chấm × 10, làm tròn 2 chữ số, như `gradebook.mapper.ts`) |
| `scoreMaximum`     | `10`                                                                                            |
| `activityProgress` | `Submitted` khi nộp, `Completed` khi bài đóng                                                   |
| `gradingProgress`  | `Pending` trước công bố (không gửi điểm), `FullyGraded` khi bài đóng                            |
| `timestamp`        | Giờ máy chủ ISO 8601 có phần nghìn giây; tăng dần cho mỗi người mỗi cột                         |

Quy tắc của spec cần nhớ: platform bỏ qua bản có `timestamp` cũ hơn bản đã ghi; không gửi hai bản cùng `timestamp`; `scoreGiven` vắng mặt nghĩa là xoá điểm. Moodle quy đổi theo `scoreMaximum` sang điểm tối đa của cột (cần xác nhận trong bản thử).

**Thang điểm.** Classail có `score` (100 điểm mỗi câu đúng, RB-17) và `grade10`. Gửi `grade10` với `scoreMaximum: 10` để khớp bảng điểm Classail và thói quen chấm thang 10. Nếu trường muốn cột Moodle thang 100 thì vẫn gửi thang 10, Moodle quy đổi.

**Không lộ điểm trước công bố (RB-16).** Chỉ gửi `scoreGiven` khi bài `CLOSED`. Lúc sinh viên nộp chỉ gửi trạng thái `Submitted` / `Pending`, không kèm điểm.

### 2.8 NRPS 2.0: danh sách lớp (sau v1.1)

- Claim `https://purl.imsglobal.org/spec/lti-nrps/claim/namesroleservice` có `context_memberships_url`; scope `https://purl.imsglobal.org/spec/lti-nrps/scope/contextmembership.readonly`; `Accept: application/vnd.ims.lti-nrps.v2.membershipcontainer+json`.
- Mỗi thành viên có `user_id` (bằng `sub`), `roles`, `status`; `name`, `email` chỉ có khi platform cho phép. Phân trang bằng header `Link` `rel="next"`; có link `rel="differences"` để lấy phần thay đổi.
- Dùng để: hiện sinh viên chưa từng mở hoạt động trong màn theo dõi bài, và để chốt danh sách được giao đúng nghĩa RB-22. v1.1 chưa cần vì sinh viên được thêm khi mở hoạt động lần đầu.

## 3. Ghép dữ liệu Moodle với Classail

### 3.1 Người dùng Moodle và tài khoản Classail

Khoá định danh duy nhất là cặp `(iss, sub)`. `sub` của Moodle là id người dùng dạng số, ổn định, không đổi khi đổi email. Email và tên **có thể vắng** nếu quản trị Moodle tắt chia sẻ.

Ràng buộc từ schema hiện tại: `accounts.id` trùng `auth.users.id` của Supabase (trigger `on_auth_user_created` tạo dòng), `accounts.email` bắt buộc và duy nhất. Vì vậy mỗi người đến từ Moodle vẫn phải có một người dùng Supabase.

Thứ tự ghép khi launch:

| Bước | Điều kiện                                                                                                             | Việc                                                                                                                               |
| ---- | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Có dòng `lti_user_links (platform, sub)`                                                                              | Dùng tài khoản đã ghép                                                                                                             |
| 2    | `lis.person_sourcedid` khớp `org_members.student_id` của tổ chức gắn với Moodle này, và email (nếu có) khớp dòng đó   | Ghép tự động, ghi `lti_user_links`                                                                                                 |
| 3    | Email có, thuộc tên miền của tổ chức (`organizations.domain`, ví dụ `hcmus.edu.vn`), có tài khoản Classail cùng email | Ghép tự động, ghi `lti_user_links`                                                                                                 |
| 4    | Email có, chưa có tài khoản Classail                                                                                  | Tạo người dùng Supabase bằng Admin API (`createUser`, đánh dấu email đã xác nhận), thêm vào tổ chức với vai trò theo `roles`       |
| 5    | Email khác tên miền tổ chức                                                                                           | Không ghép tự động; hỏi người dùng đăng nhập Classail một lần để xác nhận ghép                                                     |
| 6    | Không có email                                                                                                        | v1.1: báo "Moodle chưa chia sẻ email, liên hệ quản trị Moodle". Sau: email giả trên tên miền riêng, cần thử Supabase có nhận không |

Lý do không tin email tuyệt đối: người dùng hay quản trị Moodle có thể sửa email; ghép theo email khác tên miền tổ chức mở đường chiếm tài khoản. Chỉ tin email khi đăng ký Moodle do quản trị **chính tổ chức đó** tạo (mục 3.2).

Sinh viên chưa có tài khoản Supabase: tạo ở bước 4. Sau này họ muốn đăng nhập thẳng Classail thì dùng "Quên mật khẩu" với email thật. Cách này **đụng RB-57** (tài khoản do giảng viên nhập chỉ kích hoạt bằng link email): sinh viên đã được nhập vào lớp Classail với trạng thái `INACTIVE` mà mở từ Moodle thì có được coi là đã kích hoạt không là câu hỏi mở (mục 8). RB-62: lần đầu mở từ Moodle vẫn phải hiện màn đồng ý điều khoản.

### 3.2 Moodle, khoá học và tổ chức, lớp

| Moodle                           | Classail                                                                                                                                                     |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Một Moodle (`iss` + `client_id`) | Một **tổ chức** (`organizations`). Quản trị tổ chức tạo đăng ký trên Classail; quản trị nền tảng (RB-98) thấy mọi đăng ký                                    |
| `deployment_id`                  | Thuộc đăng ký; mặc định cùng tổ chức. Cho phép nhiều deployment phòng khi Moodle tạo thêm                                                                    |
| Khoá học (`context.id`)          | Một **lớp** (`classes`) trong tổ chức đó, tạo khi giảng viên mở hoạt động lần đầu; `owner_id` là giảng viên đó; tên lấy `context.title`                      |
| Giảng viên thứ hai cùng khoá học | Classail chưa có đồng giảng viên (BRD 5.2). v1.1: chỉ chủ lớp xem báo cáo; giảng viên khác mở được bài nhưng nhận thông báo "lớp do giảng viên khác quản lý" |

Lớp tạo từ Moodle vẫn cần `code` (mã vào lớp) theo schema; sinh viên không cần dùng mã đó.

### 3.3 Hoạt động Moodle và bài giao, phiên live

| Moodle                                  | Classail                                                                                                                                                                          |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Resource link (hoạt động)               | Một **bài giao** (`assignments`) gắn lớp của khoá học. Chụp nội dung quiz (RB-04) khi giảng viên chọn quiz ở Deep Linking                                                         |
| Sao chép khoá học, sao lưu và khôi phục | Moodle giữ `custom` nhưng sinh `resource_link.id` mới trong khoá học khác. Nếu `classail_link` trỏ tới bài thuộc lớp khác thì tạo bài mới cùng quiz cho lớp mới, không dùng chung |
| Phiên live                              | Sau v1.1. Hướng có thể: giảng viên mở hoạt động thì tạo phiên live lớp và vào màn host; sinh viên mở thì vào phòng với PIN điền sẵn và tự gắn tài khoản (RB-58)                   |

**Danh sách được giao.** Hiện danh sách được giao chốt lúc giao bài (RB-22, RB-23). Với Moodle, sinh viên vào khoá học sau vẫn mở hoạt động được, nên cần quy tắc: sinh viên có vai trò Learner trong khoá học mở hoạt động khi bài còn `OPEN` thì được thêm vào lớp và vào danh sách được giao. Đây là thay đổi quy tắc, cần ghi vào BRD.

### 3.4 Vai trò

| `roles` trong launch                                                                    | Classail                                                                                              |
| --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `http://purl.imsglobal.org/vocab/lis/v2/membership#Instructor`                          | `TEACHER` trong tổ chức (thêm nếu chưa có), chủ lớp nếu là người đầu tiên; mở màn theo dõi bài (T-08) |
| `http://purl.imsglobal.org/vocab/lis/v2/membership#Learner`                             | `LEARNER`; mở trang làm bài (S-03, S-04)                                                              |
| `…/institution/person#Administrator`, `…/system/person#Administrator` (quản trị Moodle) | Không cấp quyền quản trị tổ chức. Xử lý như Instructor nếu có Instructor, không thì từ chối           |
| Rỗng hoặc vai trò khác                                                                  | Coi như Learner, chỉ đọc                                                                              |

Moodle gán `Instructor` cho người có quyền `mod/lti:manage` ở hoạt động (thường là giảng viên có quyền sửa), còn lại là `Learner` (`lti_get_ims_role`). Vai trò trên Moodle không được nâng tài khoản thành quản trị tổ chức Classail (RB-43).

### 3.5 Tuỳ biến quiz theo khoá học

- Mỗi hoạt động là một bài giao có bản chụp riêng, nên mỗi khoá học chọn quiz khác nhau và sửa quiz sau đó không đổi bài đang mở (RB-04).
- Đổi tên bài, mở lại bài, thêm đáp án chấp nhận: dùng màn có sẵn của Classail (RB-104, RB-105). Mở trang Classail từ hoạt động bằng vai trò Instructor.
- Tham số thêm (ví dụ trộn câu, hiện giải thích) có thể đi qua `custom` của content item khi Classail có các tuỳ chọn đó. v1.1 không thêm tuỳ chọn mới.

## 4. Kiến trúc đề xuất

### 4.1 Mô-đun `lti` trong NestJS

Thêm mô-đun thứ 18 theo đúng bộ 9 tệp (`lti.controller.ts`, `lti.service.ts`, `lti.service.spec.ts`, `lti.repository.ts`, `lti.prisma-repository.ts`, `lti.policy.ts`, `lti.mapper.ts`, `lti.dto.ts`, `lti.module.ts`), cộng một adapter ký và kiểm JWT ở `infrastructure/lti-keys/` hoặc dùng trực tiếp `jose`. Cần chủ dự án sửa `structure.json` qua PR riêng và ADR-0011.

Mô-đun `lti` không import service khác (ADR-0002): tạo lớp, thêm thành viên, tạo bài giao qua repository riêng trong giao dịch, hoặc phát sự kiện. Nghe `assignment.closed`, `activity.regraded` để đẩy điểm.

### 4.2 Endpoint

| Phương thức              | Đường dẫn                                            | Quyền                            | Việc                                                                                       |
| ------------------------ | ---------------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------ |
| GET, POST                | `/api/v1/lti/login`                                  | Mở                               | Nhận OIDC initiation, lưu state và nonce, chuyển tới Authentication request URL của Moodle |
| POST                     | `/api/v1/lti/launch`                                 | Mở (form `id_token`, `state`)    | Kiểm id_token, ghép dữ liệu, tạo vé, chuyển sang web                                       |
| GET                      | `/api/v1/lti/jwks`                                   | Mở                               | JWKS công khai của Classail                                                                |
| POST                     | `/api/v1/lti/sessions`                               | Mở (vé một lần)                  | Đổi vé lấy thông tin đăng nhập cho web và đường dẫn đích                                   |
| GET                      | `/api/v1/lti/launches/{launchId}`                    | Đăng nhập, đúng người launch     | Ngữ cảnh launch cho web: vai trò, lớp, bài, có phải Deep Linking không                     |
| POST                     | `/api/v1/lti/deep-link-responses`                    | Đăng nhập, Instructor của launch | Nhận `quizId`, tạo bài giao, trả `{ returnUrl, jwt }` để web tự submit                     |
| POST                     | `/api/v1/lti/assignments/{assignmentId}/sync-scores` | Chủ bài                          | Gửi lại điểm thất bại                                                                      |
| GET, POST, PATCH, DELETE | `/api/v1/organizations/{orgId}/lti-platforms`        | Quản trị tổ chức                 | Quản lý đăng ký Moodle (nhập Platform ID, Client ID, Deployment ID, các URL)               |
| GET, POST                | `/api/v1/lti/register`                               | Mở, có mã một lần                | Đăng ký động (sau v1.1)                                                                    |

Mọi route mở có giới hạn tần suất theo `RATE_LIMITS` (F37). Request form của Moodle là `application/x-www-form-urlencoded`; Nest dùng Express nên body parser urlencoded có sẵn. Hợp đồng ở `libs/shared/contracts/src/lib/lti.ts`, ghi vào `docs/backend/rest-api.md` và `apps/api/http/lti.http` trong cùng PR.

### 4.3 Bảng mới

| Bảng                 | Cột chính                                                                                                                                                   | Ghi chú                                                                                     |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `lti_platforms`      | `id`, `org_id`, `issuer`, `client_id`, `auth_url`, `token_url`, `jwks_url`, `active`, `created_by_id`, `created_at`                                         | Duy nhất `(issuer, client_id)`                                                              |
| `lti_deployments`    | `platform_id`, `deployment_id`, `org_id`                                                                                                                    | Duy nhất `(platform_id, deployment_id)`                                                     |
| `lti_user_links`     | `platform_id`, `sub`, `account_id`, `linked_by` (`SOURCEDID`, `EMAIL`, `CREATED`, `MANUAL`), `linked_at`                                                    | Duy nhất `(platform_id, sub)` và `(platform_id, account_id)`; xoá khi xoá tài khoản (RB-63) |
| `lti_contexts`       | `platform_id`, `context_id`, `class_id`, `title`                                                                                                            | Duy nhất `(platform_id, context_id)`                                                        |
| `lti_resource_links` | `id` (giá trị `classail_link`), `platform_id`, `resource_link_id` (null tới lần launch đầu), `context_id`, `assignment_id`, `lineitem_url`, `lineitems_url` | Duy nhất `(platform_id, resource_link_id)`                                                  |
| `lti_score_outbox`   | `resource_link_id`, `account_id`, `payload`, `timestamp`, `status` (`PENDING`, `SENT`, `FAILED`), `attempts`, `last_error`                                  | Một dòng mỗi lần gửi; xem 4.5                                                               |
| `lti_launches` (tạm) | `id`, `ticket_hash`, `account_id`, `platform_id`, `message_type`, `claims` (JSON đã lọc), `expires_at`, `used_at`                                           | Vé 60 giây, ngữ cảnh 2 giờ; dọn khi đọc                                                     |

State và nonce của bước login: Redis (`lti:state:<state>`, `SET … EX 600`, xoá khi dùng) theo ADR-0008; không có `REDIS_URL` thì dùng một bảng nhỏ hoặc bộ nhớ (chỉ máy dev). Không lưu id_token gốc; chỉ lưu claim cần dùng. Khoá riêng của Classail không lưu trong database (mục 5.1).

### 4.4 Chuyển phiên sang Next.js

Next.js không có Route Handler nghiệp vụ (ADR-0001), nên launch kết thúc ở API rồi chuyển sang web. Không dựa vào cookie bên thứ ba.

**Phương án A (đề xuất): phiên Supabase thật.**

1. API tạo vé ngẫu nhiên 256 bit, lưu băm SHA-256, hạn 60 giây, chuyển `302` tới `https://<web>/lti/launch#t=<vé>`. Vé ở phần `#` nên không vào log của Vercel hay Render.
2. Trang `/lti/launch` của web gọi `POST /api/v1/lti/sessions { ticket }`. API đánh dấu vé đã dùng (nguyên tử), gọi Supabase Admin `generateLink({ type: 'magiclink', email })`, trả `token_hash` và đường dẫn đích (không gửi email).
3. Web gọi `supabase.auth.verifyOtp({ token_hash, type: 'email' })` (repo đã dùng `verifyOtp` cho mã OTP email), có phiên Supabase bình thường; mọi endpoint, socket live, `SupabaseJwtGuard` dùng như cũ.
4. Nếu trình duyệt đang đăng nhập tài khoản Classail khác: hỏi "Bạn đang đăng nhập bằng tài khoản khác, tiếp tục bằng tài khoản Moodle?" rồi mới đăng xuất và thay phiên.
5. Trong iframe (Deep Linking), dùng client Supabase riêng `persistSession: false` để phiên chỉ nằm trong bộ nhớ của khung đó.

Ưu: không sửa guard, `accounts.id` vẫn là `auth.users.id`, sinh viên sau này đăng nhập thẳng được. Nhược: cần email; phụ thuộc Admin API của Supabase (cần thử `generateLink` với tài khoản tạo bằng `createUser`).

**Phương án B: JWT riêng của Classail.** API ký access token ngắn hạn (ES256, 1 giờ, `iss` = Classail), `SupabaseJwtGuard` chấp nhận thêm issuer này. Ưu: không cần email, không gọi Supabase mỗi lần launch. Nhược: sửa guard dùng chung cho mọi route và socket; phải tự làm làm mới token; tài khoản không có người dùng Supabase thì phá giả định `accounts.id = auth.users.id` (xoá tài khoản, đăng nhập thẳng sau này). Chỉ chọn nếu trường không chia sẻ email.

Bản thử 19/12 dùng cách đơn giản hơn cả hai: `AUTH_DEV_BYPASS` (mục 7).

### 4.5 Đồng bộ điểm

| Sự kiện Classail                                             | Gửi Moodle                                                                                                       |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Sinh viên nộp bài                                            | `activityProgress: Submitted`, `gradingProgress: Pending`, không `scoreGiven`                                    |
| Bài đóng (`assignment.closed`)                               | Mỗi lượt đã chốt: `scoreGiven = grade10`, `scoreMaximum: 10`, `Completed`, `FullyGraded`                         |
| Chấm lại sau khi thêm đáp án chấp nhận (`activity.regraded`) | Gửi lại điểm mới cho người được tăng điểm, `timestamp` mới                                                       |
| Mở lại bài (RB-105)                                          | Kết quả ẩn lại: gửi `gradingProgress: Pending` không `scoreGiven` (xoá điểm trên Moodle). Cần chủ dự án xác nhận |
| Sinh viên không làm                                          | Không gửi (RB-60: ô trống, không phải 0)                                                                         |

Cách gửi: trong giao dịch đóng bài chỉ ghi dòng vào `lti_score_outbox`; sau khi commit, listener gửi lần lượt, cập nhật `SENT` hoặc `FAILED`. Máy chủ không có tiến trình nền (ADR-0003 mục 3), nên dòng `FAILED` được gửi lại khi: chủ bài bấm "Gửi lại điểm lên Moodle", giảng viên mở lại hoạt động từ Moodle, hoặc (tuỳ chọn) workflow GitHub Actions gọi một endpoint có khoá mỗi 15 phút như `health-check`. Moodle bỏ bản cũ theo `timestamp`, nên gửi lại không ghi đè điểm mới hơn.

Giảng viên sửa điểm tay trên Moodle rồi Classail gửi lại thì điểm Moodle bị ghi đè. Đây là hành vi chung của AGS; cần thống nhất với trường (mục 8).

## 5. Rủi ro

### 5.1 Bảo mật khoá riêng

- Khoá riêng của Classail ký mọi phản hồi Deep Linking và xin token AGS. Lộ khoá là kẻ khác ghi điểm được vào Moodle.
- Lưu ở biến môi trường của Render (`LTI_PRIVATE_KEY` dạng PEM, `LTI_KEY_ID`), giống `SUPABASE_SECRET_KEY`; không commit, không đưa lên Vercel. Khi xoay khoá thêm `LTI_PREVIOUS_PUBLIC_KEY` để JWKS còn khoá cũ trong thời gian chồng lấn.
- Production và staging dùng hai cặp khoá khác nhau. Runbook thêm mục "nghi lộ khoá LTI": sinh khoá mới, đổi biến, khoá cũ rời JWKS ngay.
- Không ghi `id_token`, access token AGS hay vé vào log; Sentry đã lọc token (NFR-11), thêm tên trường `id_token`, `JWT`, `client_assertion` vào bộ lọc.

### 5.2 Nhúng trong iframe

- Hiện cả web (Vercel) lẫn API không đặt `X-Frame-Options` hay `Content-Security-Policy: frame-ancestors`, nên trang nào cũng nhúng được Classail. Đây đã là rủi ro clickjacking, có hay không có LTI.
- Đề xuất: toàn web đặt `frame-ancestors 'self'`; riêng `/lti/*` cho phép thêm origin của các Moodle đã đăng ký (danh sách trong biến môi trường lúc build, ví dụ `LTI_FRAME_ANCESTORS`, đặt qua `headers()` của `next.config.js`). Không dùng `X-Frame-Options` cho `/lti/*` vì nó không cho liệt kê nhiều origin.
- v1.1 đặt launch container mặc định là **New window**: trang làm bài chạy ở cửa sổ riêng, không vướng iframe, phiên Supabase lưu như bình thường. Chỉ màn chọn quiz của Deep Linking bắt buộc chạy trong hộp thoại iframe của Moodle.

### 5.3 Cookie bên thứ ba và cách không dùng cookie

| Trình duyệt | Hiện trạng (12/2026)                                                                                |
| ----------- | --------------------------------------------------------------------------------------------------- |
| Safari      | Chặn cookie bên thứ ba mặc định; bộ nhớ trong iframe bên thứ ba bị phân vùng                        |
| Firefox     | Phân vùng cookie theo trang cấp cao (Total Cookie Protection)                                       |
| Chrome      | Google bỏ kế hoạch chặn cookie bên thứ ba (04/2025), người dùng tự chọn chặn; ẩn danh chặn mặc định |

Ảnh hưởng tới Classail:

- **State của OIDC.** Spec khuyên gắn `state` với trình duyệt (chống CSRF đăng nhập). Cách quen là cookie, nhưng cookie đặt ở bước login nằm trong iframe của Moodle là cookie bên thứ ba.
- **Moodle không hỗ trợ LTI Platform Storage.** Mã `lti_build_login_request` của Moodle 5.3 không gửi `lti_storage_target`, nên không dùng được cách `postMessage` `lti.put_data` / `lti.get_data` của 1EdTech như trên Canvas. Moodle chỉ thêm cookie Partitioned (CHIPS) cho chính nó (MDL-80835).
- Cách làm đề xuất:
  1. State và nonce lưu ở máy chủ (Redis), một lần, 10 phút; nonce trong id_token là lớp chống phát lại chính.
  2. Gắn trình duyệt bằng cookie `SameSite=None; Secure; Partitioned` (vẫn đọc được trong cùng khung iframe ở Chrome, Firefox). Nếu cookie không quay về (Safari), dùng `localStorage` của origin API trong cùng khung, như ltijs v7 làm.
  3. Cả hai không được: hiện nút "Mở Classail trong cửa sổ mới" (launch lại ở cửa sổ cấp cao).
- Sau launch, web không dùng cookie nào của API: phiên đi bằng vé một lần và Bearer token (mục 4.4).
- Thử trên máy với Moodle ở `localhost:8000` và Classail ở `localhost:3000`, `localhost:3333` **không** lộ lỗi cookie vì cùng site `localhost`. Phải thử thêm trên staging (Moodle khác tên miền) với Safari.

### 5.4 Lệch đồng hồ

- id_token Moodle sống 60 giây. Cho lệch `iat`, `exp` tối đa 60 giây; ghi log khi lệch quá 10 giây. Render và máy chủ trường đều đồng bộ NTP nên rủi ro thấp.
- `timestamp` của Score lấy `clock.now()` của Classail (NFR-09), không lấy giờ máy khách.
- Render gói miễn phí ngủ khi rảnh: bước login đầu tiên có thể chờ 30 đến 60 giây. Không làm hỏng id_token (id_token ký sau khi API đã thức) nhưng trải nghiệm kém; production cần gói không ngủ.

### 5.5 Nhiều trường (multi-tenant)

- Mọi tra cứu đi theo `(issuer, client_id, deployment_id)`; không suy ra tổ chức từ email.
- Một đăng ký chỉ tạo tài khoản, lớp, bài trong tổ chức của nó. Giảng viên của trường A không thấy quiz, lớp của trường B qua LTI.
- `sub` chỉ duy nhất trong một `iss`: khoá `lti_user_links` luôn kèm `platform_id`.
- Quản trị tổ chức tự đăng ký Moodle của mình; quản trị nền tảng tắt được đăng ký hỏng hay lạm dụng.

### 5.6 Phụ thuộc Supabase Auth

- Phương án A cần `createUser`, `generateLink` của Admin API cho mỗi người mới và mỗi lần launch. Supabase lỗi thì launch lỗi; trả trang lỗi tiếng Việt, cho thử lại.
- Người dùng tạo từ Moodle tính vào số người dùng hoạt động hằng tháng của Supabase.
- Xoá tài khoản (RB-63): xoá thêm `lti_user_links`. Moodle không báo khi xoá người dùng; lần launch sau với `sub` cũ mà tài khoản đã xoá thì tạo tài khoản mới (giống RB-63: email dùng lại được, không nhận lại dữ liệu cũ).

### 5.7 Quyền riêng tư (BRD BR-14, RB-62 đến RB-66, NFR-06)

- Dữ liệu mới nhận từ Moodle: `sub`, tên, email, `idnumber` (thường là MSSV), id và tên khoá học, vai trò. Thêm vào bảng "Dữ liệu thu thập" của `docs/operations/data-policy.md`.
- Dữ liệu mới gửi đi: điểm `grade10` và trạng thái nộp, gửi về Moodle của chính trường. Ghi Moodle của trường vào bảng nơi nhận dữ liệu; nêu trong chính sách quyền riêng tư phiên bản mới (RB-62).
- Tối thiểu dữ liệu: không bật NRPS khi chưa cần; không lưu id_token gốc; dọn `lti_launches` hết hạn.
- Ai chịu trách nhiệm dữ liệu (trường hay nhóm dự án) và có cần văn bản thoả thuận với trường cần hỏi giảng viên hướng dẫn (mục 8).

### 5.8 Rủi ro dự án

- Cấu trúc backend khoá: thêm mô-đun phải qua PR của chủ dự án; bản thử để trên nhánh riêng.
- Đội chưa ai làm LTI: rủi ro sai thứ tự kiểm token. Giảm bằng bảng kiểm mục 2.4, unit test cho từng trường hợp sai, thử với Moodle thật.
- Không có Moodle của trường thì v1.1 chỉ chứng minh được trên Moodle Docker.

### 5.9 Tự viết hay dùng thư viện

| Lựa chọn                                           | Giấy phép  | Tình trạng (05/12/2026)                                                                                  | Hợp với Classail                                                                                                                                                                                                                                                                |
| -------------------------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ltijs` 7.0.7                                      | Apache-2.0 | v7 viết lại hoàn toàn bằng TypeScript, phát hành 09/2026 (bản cuối 06/10/2026); trước đó 5.9.9 (12/2025) | Đủ launch, Deep Linking, AGS, NRPS, đăng ký động; state không dùng cookie. Nhưng mặc định MongoDB và Express riêng, kéo theo `mongoose`, `express`, `ioredis`; muốn dùng Prisma phải tự viết `DatabaseManager`, muốn chạy trong Nest phải tự viết `HttpHandler`. v7 còn rất mới |
| `ltijs-sequelize`                                  | Apache-2.0 | Bản cuối 2021, cho ltijs v5                                                                              | Không dùng                                                                                                                                                                                                                                                                      |
| `@atomicjolt/lti-server`, `@atomicjolt/lti-client` | MIT        | Cập nhật 03/12/2026; tác giả ghi "không hỗ trợ, không bảo hành"                                          | Chỉ phần launch, có cơ chế không cookie; tham khảo được                                                                                                                                                                                                                         |
| Tự viết bằng `jose` 6.x                            | MIT        | Đã có trong repo, cập nhật 11/2026                                                                       | **Đề xuất.** Phần tool cần cho v1.1 gồm khoảng 5 hàm (login, kiểm id_token, JWKS, ký phản hồi Deep Linking, xin token và gửi Score); khớp mẫu 9 tệp, Prisma, `clock.now()`, unit test bằng repository giả. Dùng mã của ltijs v7 làm đối chiếu                                   |

## 6. Ước lượng công sức

Đơn vị: người-ngày của sinh viên đã quen repo. Đã gồm unit test; chưa gồm thời gian chờ trường cấp Moodle.

### 6.1 Bản thử (demo 19/12)

| Việc                                                             | Người-ngày                    |
| ---------------------------------------------------------------- | ----------------------------- |
| Dựng Moodle Docker, tạo khoá học, người dùng, đăng ký tool       | 1                             |
| Khoá, JWKS, login, kiểm id_token bằng `jose`                     | 2                             |
| Trang `/lti/launch` của web, chuyển phiên bằng `AUTH_DEV_BYPASS` | 1                             |
| AGS: xin token, gửi Score khi đóng bài                           | 1,5                           |
| Deep Linking tối giản (tuỳ chọn, làm nếu còn thời gian)          | 1                             |
| Kịch bản demo, tập chạy                                          | 0,5                           |
| **Cộng**                                                         | **7** (6 nếu bỏ Deep Linking) |

### 6.2 v1.1 MVP: launch, Deep Linking, AGS

| Việc                                                                                                | Người-ngày    |
| --------------------------------------------------------------------------------------------------- | ------------- |
| ADR-0011, sửa BRD (RB-22, RB-57, RB-62), schema và migration, hợp đồng, `rest-api.md`, `.http`      | 3             |
| Quản lý đăng ký Moodle: API và màn của quản trị tổ chức                                             | 3             |
| Login, launch đủ kiểm tra, state và nonce trên Redis, cookie Partitioned và dự phòng                | 3             |
| Ghép tài khoản, tạo người dùng Supabase, chuyển phiên (phương án A), điều khoản, xung đột tài khoản | 4             |
| Khoá học thành lớp, thêm thành viên khi launch, vai trò, sao chép khoá học                          | 2,5           |
| Deep Linking: màn chọn quiz trong iframe, ký phản hồi                                               | 3             |
| AGS: outbox, nghe đóng bài, chấm lại, mở lại, nút gửi lại                                           | 4             |
| `frame-ancestors`, thử Safari, Chrome, Firefox trên staging                                         | 1,5           |
| Test tích hợp với platform giả lập trong e2e, thử với Moodle của trường                             | 3             |
| Tài liệu: hướng dẫn quản trị Moodle, runbook, chính sách dữ liệu                                    | 1             |
| **Cộng**                                                                                            | **28**        |
| Dự phòng 20%                                                                                        | 6             |
| **Tổng**                                                                                            | **30 đến 36** |

Hai người làm song song (một backend LTI, một web và tài khoản) mất khoảng 3 đến 4 tuần lịch.

### 6.3 Sau v1.1

| Việc                                                    | Người-ngày |
| ------------------------------------------------------- | ---------- |
| NRPS: đồng bộ danh sách lớp, hiện sinh viên chưa mở bài | 4 đến 5    |
| Đăng ký động                                            | 4 đến 6    |
| Live qua LTI (host và người chơi, gắn kết quả)          | 5 đến 7    |
| Người dùng không có email (phương án B hoặc email giả)  | 3 đến 4    |

## 7. Kế hoạch bản thử cho demo 19/12

**Mục tiêu demo:** trên Moodle chạy ở máy, sinh viên bấm hoạt động Classail trong khoá học CSC10004, làm quiz trên Classail, giảng viên đóng bài trên Classail, điểm hiện trong sổ điểm Moodle.

**Giới hạn để kịp:** một Moodle cấu hình bằng biến môi trường (không bảng mới, không migration); Postgres Docker trên máy (`docs/testing/e2e.md` mục 2), không ghi vào Supabase dev dùng chung; đăng nhập bằng `AUTH_DEV_BYPASS`; ghép người dùng theo email với tài khoản mẫu HCMUS do `db-seed` tạo; chọn bài bằng tham số tuỳ chỉnh thay cho Deep Linking. Code trên nhánh `spike/SCRUM-279-lti-prototype`, không mở PR vào `main` (thêm tệp trong `apps/api/src` làm `check-structure` đỏ).

### 7.1 Các bước

Chuẩn bị Moodle (một người, khoảng nửa ngày; cần tải mã Moodle và image Docker, nên làm trước trên máy có mạng ổn định):

1. Clone `moodlehq/moodle-docker` và mã Moodle nhánh `MOODLE_503_STABLE` (Moodle 5.3 LTS, 10/2026) với `--depth 1`.
2. Đặt `MOODLE_DOCKER_WWWROOT=<thư mục mã Moodle>`, `MOODLE_DOCKER_DB=pgsql`; chép `config.docker-template.php` thành `config.php` trong thư mục mã Moodle.
3. `bin/moodle-docker-compose up -d`, `bin/moodle-docker-wait-for-db`, rồi chạy `admin/cli/install_database.php --agree-license --adminpass=<mật khẩu dev>` trong container `webserver`. Moodle ở `http://localhost:8000`.
4. Vào _Site administration > General > Security > HTTP security_: nếu "cURL blocked hosts list" chặn dải mạng riêng hoặc "cURL allowed ports" chỉ có 80, 443 thì bỏ chặn (chỉ trên máy dev). Moodle cần gọi JWKS của Classail từ trong container.
5. Tạo khoá học `CSC10004` (Cấu trúc dữ liệu và giải thuật), một giảng viên và hai sinh viên. Email của họ trùng email một giảng viên và hai sinh viên mẫu do `db-seed` tạo (bảng ở `apps/api/README.md`); đặt `ID number` của sinh viên bằng MSSV trong dữ liệu mẫu.

Chuẩn bị Classail:

6. Postgres Docker trên máy, `pnpm nx run api:db-migrate` và `api:db-seed` trỏ vào database đó; `AUTH_DEV_BYPASS=true` ở API, `NEXT_PUBLIC_AUTH_DEV_BYPASS=true` ở web.
7. Sinh khoá RSA cho tool trên máy (`openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048`), đặt vào `apps/api/.env` (không commit).
8. Chạy `pnpm nx serve api` (cổng 3333) và `pnpm nx dev @classail/web` (cổng 3000) trực tiếp trên máy, không trong Docker, để cả trình duyệt lẫn API gọi được `localhost:8000`.
9. Trên Classail, giảng viên mẫu giao một bài từ quiz mẫu cho lớp CSC10004 · Nhóm 2; ghi lại `assignmentId`.

Đăng ký tool trên Moodle:

10. _Manage tools > configure a tool manually_: Tool URL và Redirection URI `http://localhost:3333/api/v1/lti/launch`; Initiate login URL `http://localhost:3333/api/v1/lti/login`; Public key type Keyset URL, `http://host.docker.internal:3333/api/v1/lti/jwks` (Moodle trong container gọi ra máy chủ; trên Linux thêm `extra_hosts: host-gateway`); AGS "grade sync only"; Privacy: chia sẻ tên, email Always, Accept grades Always; launch container New window.
11. Mở "View configuration details", chép Platform ID, Client ID, Deployment ID, các URL vào `apps/api/.env` (bảng 7.2).
12. Trong khoá học, thêm hoạt động External tool chọn tool Classail, điểm tối đa 10, Custom parameters `assignment_id=<assignmentId>`.

Chạy demo:

13. Đăng nhập Moodle bằng sinh viên, bấm hoạt động: Classail mở trang làm bài đúng tài khoản sinh viên mẫu. Làm và nộp.
14. Đăng nhập Moodle bằng giảng viên, bấm hoạt động: Classail mở màn theo dõi bài. Đóng bài.
15. Mở sổ điểm khoá học trên Moodle: cột Classail có điểm thang 10 của sinh viên.
16. (Tuỳ chọn) Bật Supports Deep Linking, Content Selection URL như Tool URL; giảng viên thêm hoạt động bằng "Select content" và chọn quiz.

### 7.2 Biến môi trường của bản thử

```bash
LTI_PLATFORM_ISSUER=http://localhost:8000
LTI_CLIENT_ID=<Client ID từ Moodle>
LTI_DEPLOYMENT_ID=<Deployment ID từ Moodle>
LTI_PLATFORM_AUTH_URL=http://localhost:8000/mod/lti/auth.php
LTI_PLATFORM_TOKEN_URL=http://localhost:8000/mod/lti/token.php
LTI_PLATFORM_JWKS_URL=http://localhost:8000/mod/lti/certs.php
LTI_TOOL_URL=http://localhost:3333/api/v1/lti/launch
LTI_PRIVATE_KEY="<PEM, chỉ trên máy>"
LTI_KEY_ID=classail-dev-1
```

Thêm các biến này vào `config/env.validation.ts` dạng tuỳ chọn.

### 7.3 Code tối thiểu

Tệp mới trên nhánh thử: `apps/api/src/modules/lti/lti.module.ts`, `lti.controller.ts`, `lti.service.ts`, `lti.service.spec.ts`; `apps/web/src/app/lti/launch/page.tsx`. Đăng ký `LtiModule` trong `app.module.ts`.

Controller (route `@Public()`, trả HTML hoặc chuyển hướng):

```ts
@Public()
@Controller('lti')
export class LtiController {
  constructor(private readonly lti: LtiService) {}

  @Get('jwks') jwks() {
    return this.lti.jwks();
  }

  @All('login') // Moodle gửi GET hoặc POST form
  async login(@Req() req: Request, @Res() res: Response) {
    const p = { ...req.query, ...req.body } as Record<string, string>;
    res.redirect(302, await this.lti.buildAuthRedirect(p));
  }

  @Post('launch')
  async launch(
    @Body() body: { id_token: string; state: string },
    @Res() res: Response,
  ) {
    res.redirect(302, await this.lti.handleLaunch(body.id_token, body.state));
  }

  @Post('tickets/redeem') // chỉ bản thử: trả accountId cho chế độ dev bypass
  redeem(@Body() body: { ticket: string }) {
    return this.lti.redeem(body.ticket);
  }
}
```

Service, phần login và kiểm token (state, nonce, vé để trong `Map` có hạn vì bản thử chạy một instance):

```ts
import { createRemoteJWKSet, jwtVerify, importPKCS8, exportJWK, SignJWT, importSPKI } from 'jose';

const C = 'https://purl.imsglobal.org/spec/lti/claim/';
const AGS = 'https://purl.imsglobal.org/spec/lti-ags/claim/endpoint';

async buildAuthRedirect(p: Record<string, string>) {
  if (p.iss !== env.LTI_PLATFORM_ISSUER || p.client_id !== env.LTI_CLIENT_ID) throw new AppError('FORBIDDEN', 'Moodle chưa được đăng ký.');
  const state = randomUUID(), nonce = randomUUID();
  this.pending.set(state, { nonce, exp: this.clock.now().getTime() + 600_000 });
  const q = new URLSearchParams({
    scope: 'openid', response_type: 'id_token', response_mode: 'form_post', prompt: 'none',
    client_id: env.LTI_CLIENT_ID, redirect_uri: env.LTI_TOOL_URL, login_hint: p.login_hint,
    state, nonce, ...(p.lti_message_hint ? { lti_message_hint: p.lti_message_hint } : {}),
  });
  return `${env.LTI_PLATFORM_AUTH_URL}?${q}`;
}

async handleLaunch(idToken: string, state: string) {
  const pending = this.pending.get(state);
  this.pending.delete(state);
  if (!pending || pending.exp < this.clock.now().getTime()) throw new AppError('UNAUTHENTICATED', 'Phiên mở từ Moodle đã hết hạn, hãy mở lại.');
  const { payload: t } = await jwtVerify(idToken, this.platformJwks, {
    issuer: env.LTI_PLATFORM_ISSUER, audience: env.LTI_CLIENT_ID, clockTolerance: 60,
    currentDate: this.clock.now(),
  });
  if (t.nonce !== pending.nonce || t[`${C}deployment_id`] !== env.LTI_DEPLOYMENT_ID || t[`${C}version`] !== '1.3.0')
    throw new AppError('UNAUTHENTICATED', 'Thông tin mở từ Moodle không hợp lệ.');
  const account = await this.repo.findAccountByEmail(String(t.email ?? ''));   // bản thử: ghép theo email
  const assignmentId = (t[`${C}custom`] as Record<string, string>)?.assignment_id;
  const instructor = (t[`${C}roles`] as string[]).some((r) => r.endsWith('#Instructor'));
  const ags = t[AGS] as { lineitem?: string } | undefined;
  if (ags?.lineitem && !instructor) this.lineItems.set(`${assignmentId}:${account.id}`, { lineitem: ags.lineitem, sub: t.sub! });
  const ticket = randomBytes(32).toString('base64url');
  this.tickets.set(ticket, { accountId: account.id, path: instructor ? `/teacher/assignments/${assignmentId}` : `/learn/assignments/${assignmentId}`, exp: this.clock.now().getTime() + 60_000 });
  return `${env.WEB_ORIGIN}/lti/launch#t=${ticket}`;
}
```

Service, phần gửi điểm khi đóng bài:

```ts
@OnEvent(EVENTS.assignmentClosed)
async pushScores(e: AssignmentClosedEvent) {
  const token = await this.agsToken('https://purl.imsglobal.org/spec/lti-ags/scope/score');
  for (const row of await this.repo.finalizedGrades(e.assignmentId)) {   // { accountId, grade10 } như gradebook.mapper
    const link = this.lineItems.get(`${e.assignmentId}:${row.accountId}`);
    if (!link) continue;
    const url = new URL(link.lineitem); url.pathname += '/scores';
    await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/vnd.ims.lis.v1.score+json' },
      body: JSON.stringify({ userId: link.sub, scoreGiven: row.grade10, scoreMaximum: 10,
        activityProgress: 'Completed', gradingProgress: 'FullyGraded', timestamp: this.clock.now().toISOString() }),
    });
  }
}

private async agsToken(scope: string) {
  const now = Math.floor(this.clock.now().getTime() / 1000);
  const assertion = await new SignJWT({})
    .setProtectedHeader({ alg: 'RS256', kid: env.LTI_KEY_ID })
    .setIssuer(env.LTI_CLIENT_ID).setSubject(env.LTI_CLIENT_ID).setAudience(env.LTI_PLATFORM_TOKEN_URL)
    .setIssuedAt(now).setExpirationTime(now + 300).setJti(randomUUID())
    .sign(this.privateKey);
  const res = await fetch(env.LTI_PLATFORM_TOKEN_URL, { method: 'POST', body: new URLSearchParams({
    grant_type: 'client_credentials',
    client_assertion_type: 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer',
    client_assertion: assertion, scope,
  }) });
  return (await res.json()).access_token as string;
}
```

`jwks()` trả `{ keys: [{ ...(await exportJWK(publicKey)), kid: env.LTI_KEY_ID, alg: 'RS256', use: 'sig' }] }`. `finalizedGrades` đọc lượt `SUBMITTED`, `AUTO_CLOSED` và tính `grade10` bằng `common/scoring.ts`. Bản thử bỏ qua: lưu bền `lineItems` (khởi động lại API thì sinh viên phải mở lại hoạt động trước khi đóng bài), gửi lại khi lỗi, kiểm cookie trình duyệt.

Trang web `apps/web/src/app/lti/launch/page.tsx` (client component):

```tsx
'use client';
export default function LtiLaunchPage() {
  const router = useRouter();
  useEffect(() => {
    const ticket = new URLSearchParams(window.location.hash.slice(1)).get('t');
    history.replaceState(null, '', '/lti/launch'); // bỏ vé khỏi lịch sử
    if (!ticket) return;
    api<{ accountId: string; path: string }>('/lti/tickets/redeem', {
      method: 'POST',
      body: { ticket },
    }).then(({ accountId, path }) => {
      setDevAccountId(accountId);
      router.replace(path);
    });
  }, [router]);
  return <p>Đang mở bài từ Moodle…</p>;
}
```

Unit test tối thiểu trong `lti.service.spec.ts`: token đúng thì ra vé; sai `iss`, sai `aud`, hết hạn, nonce lặp, sai `deployment_id`, state không có thì bị từ chối. Ký token giả bằng một cặp khoá sinh trong test (`generateKeyPair` của `jose`).

### 7.4 Rủi ro của buổi demo

| Rủi ro                                                 | Cách tránh                                                  |
| ------------------------------------------------------ | ----------------------------------------------------------- |
| Moodle trong container không gọi được JWKS của máy chủ | `host.docker.internal`, bước 4 về cURL; thử trước 2 ngày    |
| Moodle cần JWKS của tool cả khi chỉ gửi điểm           | Có: Moodle kiểm client assertion bằng Keyset URL đã đăng ký |
| API khởi động lại giữa demo làm mất `Map`              | Sinh viên mở lại hoạt động trước khi giảng viên đóng bài    |
| Moodle quy đổi điểm khác mong đợi                      | Đặt điểm tối đa của hoạt động là 10                         |
| Mạng chậm khi tải mã Moodle, image                     | Dựng sẵn từ trước, không dựng tại buổi demo                 |

## 8. Câu hỏi mở

Cho chủ dự án:

1. Có đưa LTI vào v1.1 không, hay chỉ dừng ở bản thử và báo cáo cho đồ án?
2. Duyệt mô-đun `lti` mới, 6 đến 7 bảng, biến môi trường khoá riêng, và ADR-0011?
3. Phạm vi v1.1: chỉ bài tự làm, hay cần cả live?
4. Người đến từ Moodle chưa có tài khoản: tự tạo tài khoản Classail (phương án A) có được không? Sinh viên đã được nhập vào lớp với trạng thái chưa kích hoạt mà mở từ Moodle thì coi là đã kích hoạt (sửa RB-57) hay vẫn bắt kích hoạt qua email?
5. Sinh viên vào khoá học Moodle sau khi giao bài: thêm vào danh sách được giao khi mở hoạt động (sửa RB-22, RB-23)?
6. Đẩy điểm lúc nào: chỉ khi đóng bài (giữ RB-16) hay cả lúc nộp? Mở lại bài thì xoá điểm trên Moodle? Điểm Classail có được ghi đè điểm giảng viên sửa tay trên Moodle?
7. Ai đăng ký Moodle trên Classail: quản trị tổ chức hay chỉ quản trị nền tảng?
8. Cho nhúng Classail trong iframe của Moodle (ngoài màn chọn quiz) hay chỉ mở cửa sổ mới?
9. Tên miền production cho API trước khi đăng ký với trường (URL đã đăng ký trên Moodle đổi về sau thì trường phải sửa lại)?

Cho giảng viên hướng dẫn và nhà trường:

10. Đơn vị nào của HCMUS chạy Moodle, phiên bản nào? Có bản sandbox để thử, và ai là quản trị có quyền đăng ký tool?
11. Moodle của trường có chia sẻ tên, email người dùng với tool không? Trường `ID number` của sinh viên có phải MSSV không?
12. Gửi điểm và danh tính sinh viên giữa Moodle của trường và Classail cần văn bản đồng ý hay thoả thuận xử lý dữ liệu không? Bên nào là bên kiểm soát dữ liệu theo quy định bảo vệ dữ liệu cá nhân (Luật 91/2025/QH15 và Nghị định 356/2025/NĐ-CP, thay Nghị định 13/2023/NĐ-CP từ 01/01/2026)?
13. Có yêu cầu chứng nhận LTI Advantage của 1EdTech, hay chạy được với Moodle của trường là đủ cho đồ án?
14. Khi sao chép khoá học sang học kỳ mới, giảng viên muốn bài Classail tạo mới theo khoá học mới (đề xuất) hay giữ chung?

## 9. Nguồn

Chuẩn 1EdTech:

- LTI Core 1.3: https://www.imsglobal.org/spec/lti/v1p3
- LTI Security Framework 1.0 (OIDC, kiểm id_token, client credentials, quản lý khoá): https://www.imsglobal.org/spec/security/v1p0/
- LTI Deep Linking 2.0: https://www.imsglobal.org/spec/lti-dl/v2p0
- LTI Assignment and Grade Services 2.0: https://www.imsglobal.org/spec/lti-ags/v2p0
- LTI Names and Role Provisioning Services 2.0: https://www.imsglobal.org/spec/lti-nrps/v2p0
- LTI Dynamic Registration 1.0: https://www.imsglobal.org/spec/lti-dr/v1p0
- LTI OIDC Login with LTI Client Side postMessages (`lti_storage_target`): https://www.imsglobal.org/spec/lti-cs-oidc/v0p1
- Cách Canvas dùng `lti.put_data`, `lti.get_data` (đối chiếu): https://developerdocs.instructure.com/services/canvas/external-tools/lti/file.lti_window_post_message

Moodle:

- Managing LTI External tools (đăng ký động, tool mức khoá học): https://docs.moodle.org/en/Managing_LTI_External_tools
- LTI External tool activity: https://docs.moodle.org/en/External_tool_settings
- HTTP security (cURL blocked hosts, allowed ports): https://docs.moodle.org/503/en/HTTP_security
- Mã `mod/lti/locallib.php` nhánh 5.3 (`lti_build_login_request`, `lti_get_ims_role`, `lti_sign_jwt`): https://github.com/moodle/moodle/blob/MOODLE_503_STABLE/public/mod/lti/locallib.php
- MDL-80835, cookie Partitioned cho LTI: https://tracker.moodle.org/browse/MDL-80835
- Lịch phát hành Moodle: https://moodledev.io/general/releases/5.2, https://endoflife.date/moodle
- moodle-docker (GPL-3.0): https://github.com/moodlehq/moodle-docker
- Ví dụ đăng ký thủ công LTI 1.3 trên Moodle của một nhà cung cấp tool (tên trường, URL `/mod/lti/*.php`): https://www.mathworks.com/help/matlabgrader/ug/integrate-matlab-grader-with-moodle-lti-1-3.html

Thư viện và dịch vụ:

- ltijs: https://github.com/Cvmcosta/ltijs, https://www.npmjs.com/package/ltijs; thay database, HTTP: https://github.com/Cvmcosta/ltijs/blob/master/website/guides/swapping-backends.md; launch không cookie: https://github.com/Cvmcosta/ltijs/blob/master/website/guides/handling-launches.md
- ltijs-sequelize: https://www.npmjs.com/package/ltijs-sequelize
- Atomic Jolt LTI: https://www.npmjs.com/package/@atomicjolt/lti-server, https://www.npmjs.com/package/@atomicjolt/lti-client
- jose: https://www.npmjs.com/package/jose
- Supabase Admin `generateLink`, `createUser`: https://supabase.com/docs/reference/javascript/auth-admin-generatelink, https://supabase.com/docs/reference/javascript/auth-admin-createuser
- Chrome và cookie bên thứ ba: https://privacysandbox.google.com/blog/update-on-plans-for-privacy-sandbox-technologies

## 10. Kết quả bản thử (SCRUM-349, 09/12/2026)

Code bản thử trên nhánh `spike/SCRUM-279-lti-prototype`; bản đưa vào `main` theo ADR-0013. Demo, kịch bản quay video và ảnh: repo riêng [Classail/lti-demo](https://github.com/Classail/lti-demo) (từ 17/12/2026; trước đó ở `tools/lti-moodle/` của repo này).

### 10.1 Môi trường và kết quả

- Moodle 5.3 (`MOODLE_503_STABLE`, PHP 8.4, Postgres) chạy bằng `moodlehq/moodle-docker` ở `localhost:8000`. Khoá học `CSC10004`, giảng viên `ha.nt`, sinh viên `minh.tran`, `trang.lt` (email trùng tài khoản mẫu). Toàn bộ dựng bằng `setup-moodle.php` (nay ở repo [Classail/lti-demo](https://github.com/Classail/lti-demo)) thay cho bấm tay, kể cả đăng ký tool và thêm hoạt động.
- Classail: API và web chạy trên máy, database `classail_lti` trong Postgres Docker (`classail-e2e-pg`), đăng nhập web bằng `AUTH_DEV_BYPASS`. Không ghi gì vào Supabase dev.
- Luồng đã chạy trên Moodle thật, theo đúng thứ tự "Xong khi" của task:

| Bước                                                        | Kết quả                                                                                                                      |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Sinh viên `minh.tran` bấm hoạt động Classail trong CSC10004 | Classail mở trang bài "Cây AVL và cây đỏ-đen" đúng tài khoản Trần Minh, không hỏi đăng nhập Classail                         |
| Làm 4 câu (3 đúng), nộp                                     | Lượt `SUBMITTED`; Moodle chưa có điểm                                                                                        |
| Giảng viên `ha.nt` bấm cùng hoạt động                       | Classail mở màn theo dõi bài của Nguyễn Thu Hà (vai trò Instructor); phiên dev của sinh viên trên cùng trình duyệt được thay |
| Giảng viên đóng bài trên Classail                           | API xin token AGS, gửi Score; Moodle trả 200                                                                                 |
| Sổ điểm Moodle (_Grader report_)                            | Minh Trần **7.50**; Thu Trang Lê để trống (không làm bài, đúng RB-60)                                                        |

- Deep Linking, chạy sau đó trên cùng Moodle:

| Bước                                                                          | Kết quả                                                                                                                                                            |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Giảng viên `ha.nt` thêm External tool "Classail", bấm _Select content_        | Moodle mở hộp thoại iframe, gửi `LtiDeepLinkingRequest`; Classail hiện màn chọn bài với tên khoá học và các bài đang mở của Nguyễn Thu Hà                          |
| Chọn bài "Cây AVL và cây đỏ-đen", bấm _Thêm vào Moodle_                       | Moodle kiểm chữ ký phản hồi qua JWKS của Classail, đóng hộp thoại, điền sẵn tên, Custom parameters `assignment_id=<id>`, điểm tối đa 10, `lineitemresourceid=<id>` |
| Lưu hoạt động                                                                 | Cột điểm mới "Cây AVL và cây đỏ-đen", thang 10                                                                                                                     |
| Sinh viên `minh.tran` mở hoạt động mới, làm 3/4 câu đúng, giảng viên đóng bài | Launch có claim AGS của cột mới; Moodle trả 200; cột mới: Minh Trần **7.50**                                                                                       |

Bước sinh viên ở đây chạy bằng script HTTP giả trình duyệt (đăng nhập Moodle, mở `launch.php`, đi qua `/lti/login`, `auth.php`, `/lti/launch`), mở vé trên trình duyệt thật, còn làm bài, nộp, đóng bài gọi API trực tiếp; luồng sinh viên bấm trên giao diện đã chạy ở bảng trên.

- 55 unit test cho `lti.service.ts` (13 test Deep Linking: thiếu `deep_linking_settings` hay `deep_link_return_url`, URL trả về không phải http(s), Moodle không nhận `ltiResourceLink`, sinh viên gửi yêu cầu Deep Linking, phản hồi kiểm được bằng JWKS của Classail, phiên chọn bài dùng một lần, quá 30 phút, tài khoản khác, bài không tồn tại, của người khác, đã đóng). Phần còn lại: mỗi điều kiện ở bảng 2.4 có ít nhất một test sai (chữ ký khoá khác, `kid` lạ, sai `iss`, sai `aud`, nhiều `aud` thiếu `azp`, `azp` sai, hết hạn quá 60 giây, `iat` ở tương lai, nonce sai hoặc thiếu, state lạ, phát lại, state quá 10 phút, sai hoặc thiếu `deployment_id`, sai `version`, `message_type` lạ, `target_link_uri` ngoài Classail, thiếu `roles`, `resource_link`, `sub`), cộng vé một lần, client assertion và Score.

### 10.2 Điều đã xác nhận

| Điểm trong báo cáo                                         | Kết quả bản thử                                                                                                                                                                                                                                                                              |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tự viết bằng `jose` là đủ (5.9)                            | Đúng. Phần tool khoảng 700 dòng TypeScript (service, controller, module), chưa kể test. `jose` 6 chỉ có ESM: unit test cần `transformIgnorePatterns` trong `apps/api/jest.config.cjs` để SWC biên dịch gói này                                                                               |
| `exp = iat + 60` (2.4)                                     | Đúng (`lti_sign_jwt`, `mod/lti/locallib.php`). Launch trên máy xử lý ngay nên không vướng                                                                                                                                                                                                    |
| Moodle không gửi `lti_storage_target` (5.3)                | Đúng, không có trong mã 5.3. Bản thử giữ state ở máy chủ, không dùng cookie                                                                                                                                                                                                                  |
| `sub`, `login_hint` là id người dùng Moodle (2.3, 3.1)     | Đúng: `sub=4` (minh.tran), `sub=3` (ha.nt)                                                                                                                                                                                                                                                   |
| Tên, email đi kèm khi bật Privacy "Always" (3.1)           | Đúng; ghép theo email với tài khoản mẫu chạy được                                                                                                                                                                                                                                            |
| Custom parameter thay Deep Linking (7)                     | Được: `assignment_id` nằm trong claim `custom`                                                                                                                                                                                                                                               |
| Deep Linking 2.0 với Moodle 5.3 (2.6)                      | Chạy được. Moodle gửi `LtiDeepLinkingRequest` qua cùng login, launch (Content Selection URL trùng Tool URL), `deep_link_return_url` trỏ `contentitem_return.php` có `sesskey`; nhận phản hồi ở trường form `JWT`, kiểm chữ ký bằng Keyset URL của tool. Moodle 5.3 không gửi `data` (đọc mã) |
| `lineItem.scoreMaximum` thành điểm tối đa của cột (2.6)    | Đúng: `content_item_to_form` đặt điểm tối đa 10, `resourceId` vào `lineitemresourceid`. Claim `msg` hiện thành thông báo trên Moodle                                                                                                                                                         |
| Hộp thoại chọn nội dung là iframe (2.6, 5.3)               | Đúng. Trang của web chạy trong iframe được vì web không đặt `X-Frame-Options`/`frame-ancestors`; v1.1 phải giữ trang `/lti/deep-link` nhúng được khi thêm header bảo mật                                                                                                                     |
| Vai trò (3.4)                                              | Giảng viên ghi danh `editingteacher` nhận `…membership#Instructor`; sinh viên nhận `…membership#Learner`                                                                                                                                                                                     |
| Claim AGS có `lineitem` khi hoạt động có điểm (2.7)        | Đúng, với "grade sync only"; cả launch của giảng viên cũng có. URL dạng `/mod/lti/services.php/<course>/lineitems/<item>/lineitem?type_id=<tool>`; Score gửi tới `…/lineitem/scores?type_id=<tool>`                                                                                          |
| Moodle cần JWKS của tool cả khi chỉ gửi điểm (7.4)         | Đúng: token.php kiểm client assertion bằng Keyset URL đã đăng ký. Token trả `expires_in: 3600`                                                                                                                                                                                               |
| Moodle trong container gọi JWKS qua `host.docker.internal` | Được, sau khi bỏ chặn cURL ở _HTTP security_ (bước 4 mục 7.1). Chưa thử với cấu hình mặc định                                                                                                                                                                                                |
| Launch container "New window"                              | Moodle mở cửa sổ mới bằng JavaScript; trình duyệt chặn popup thì mở thẳng `mod/lti/view.php?id=<cmid>` vẫn chạy cùng luồng                                                                                                                                                                   |

**Điểm chưa rõ 1: Moodle quy đổi `scoreGiven` và `scoreMaximum` thế nào.** Đã rõ, bằng mã (`gradebookservices::save_grade_item`) và thử thật (`tools/lti/probes/ags-probe.mjs`):

- `scoreMaximum` khác điểm tối đa của cột thì Moodle quy đổi: điểm ghi = `scoreGiven × grademax / scoreMaximum`. Thử: cột thang 100, gửi 7,5/10 → Moodle ghi **75**; cột thang 10 → **7.5**. Vậy gửi `grade10` với `scoreMaximum: 10` dùng được cho cột thang nào cũng được, như báo cáo đề xuất (2.7).
- `gradingProgress` khác `FullyGraded` thì Moodle bỏ `scoreGiven` (đặt null), tức là xoá điểm đang có. Cách "Pending, không gửi điểm trước công bố" (RB-16) an toàn; "mở lại bài thì gửi Pending để xoá điểm" (4.5) cũng đúng hướng (đọc mã, chưa thử thật).
- `userId` phải là người có điểm trong khoá học (đã ghi danh, có quyền nhận điểm), không thì 400 (đọc mã).

**Điểm chưa rõ 2: `generateLink` của Supabase khi bàn giao phiên (phương án A, 4.4).** Thử trên GoTrue v2.177.0 (máy chủ Auth mã nguồn mở của Supabase) chạy riêng trong Docker, database tạm, **không phải Supabase đã host** (`tools/lti-moodle/probes/generatelink-probe.mjs`):

| Thử                                                        | Kết quả                                                                                                                    |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `admin.createUser({ email, email_confirm: true })`         | Tạo người dùng đã xác nhận email                                                                                           |
| `admin.generateLink({ type: 'magiclink', email })`         | Trả `hashed_token`, `email_otp`, `action_link`; **không gửi email** (SMTP trỏ vào cổng không có máy chủ mà vẫn thành công) |
| `auth.verifyOtp({ token_hash, type: 'email' })` ở phía web | Có phiên Supabase bình thường, `aud = authenticated`, `sub` đúng id người dùng; `type: 'magiclink'` cũng được              |
| Dùng lại cùng `token_hash`                                 | Bị từ chối: dùng một lần                                                                                                   |
| Sinh link mới rồi dùng link cũ chưa dùng                   | Link cũ bị từ chối: mỗi người chỉ có một link còn hiệu lực                                                                 |
| `generateLink` magiclink với email **chưa có** người dùng  | **Tự tạo người dùng mới**, kể cả khi tắt đăng ký (`DISABLE_SIGNUP=true`)                                                   |

Kết luận: phương án A khả thi, và không cần `AUTH_DEV_BYPASS`. Bản thử đã làm theo phương án này (10.6). Hai điều phải làm đúng ở v1.1: (1) tra tài khoản trước, chỉ gọi `generateLink` cho người đã ghép, nếu không mỗi email lạ từ Moodle tạo một người dùng Supabase (và một dòng `accounts` qua trigger); (2) gọi `generateLink` lúc web đổi vé, không gọi lúc launch, vì hai launch gần nhau của cùng người (hai tab) làm link trước mất hiệu lực. Còn phải thử trên Supabase đã host: giới hạn tần suất của Admin API, hạn token (`Email OTP Expiration` của dự án) và trigger `on_auth_user_created`.

### 10.3 Điều cần sửa trong báo cáo

| Báo cáo nói                                                | Thực tế                                                                                                                                                                                                                                                                                                               |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2.7: "không gửi hai bản cùng `timestamp`"                  | Chặt hơn: Moodle so `timestamp` theo **giây** và từ chối (409) bản có `timestamp` không mới hơn bản đã ghi (`>=`). Thử: lặp cùng `timestamp` → 409; cùng giây, lệch 500 ms → 409. Outbox v1.1 phải bảo đảm mỗi bản sau cách bản trước ít nhất 1 giây theo từng người, từng cột (ví dụ chấm lại ngay sau khi đóng bài) |
| 7.1 bước 4, 5, 10 đến 12 cần bấm tay trên giao diện Moodle | Làm được hết bằng CLI (`lti_add_type`, `create_module`, `\core\user::create_user`); `setup-moodle.php` chạy lại được, dùng cho cả môi trường thử v1.1                                                                                                                                                                 |
| 7.3: tham số `Deployment ID`                               | Moodle dùng id của loại tool (`lti_types.id`), ở máy mới là `1`                                                                                                                                                                                                                                                       |
| 2.6 bước 3: chọn quiz đã xuất bản                          | Bản thử chọn **bài giao đang mở** (`GET /assignments?status=OPEN`) cho gọn: không cần tạo bài lúc chọn, không cần biết lớp Classail nào ứng với khoá Moodle. v1.1 vẫn nên chọn quiz rồi tạo bài gắn lớp như 2.6, vì giảng viên mới dùng Classail qua Moodle chưa có bài nào                                           |
| 3.1: quyền riêng tư "Always" hoặc "Delegate to teacher"    | Chỉ **"Always"** dùng được với Deep Linking: `content_item_to_form` đặt lựa chọn của hoạt động là "Never" gửi tên, email; với "Delegate" thì hoạt động tạo bằng Deep Linking không gửi email và không ghép được tài khoản. Hướng dẫn quản trị Moodle ở v1.1 phải ghi rõ                                               |
| 3: launch container theo nội dung                          | Từ Moodle 4.3, launch container lấy theo cấu hình tool, phản hồi Deep Linking không đổi được (`iframe`, `window` trong content item bị bỏ qua)                                                                                                                                                                        |

### 10.4 Chưa làm, chưa thử

- Deep Linking: chỉ chọn bài đã giao, một bài mỗi lần (`accept_multiple` bỏ qua); chưa chọn quiz rồi tạo bài, chưa gắn khoá Moodle với lớp Classail.
- Cookie bên thứ ba, Safari, iframe: chưa thử. Moodle và Classail cùng site `localhost` nên không lộ lỗi (5.3): trong hộp thoại Deep Linking, iframe dùng chung `localStorage` với tab Classail, nên tài khoản dev của tab Classail bị thay. Khác site thì bộ nhớ của iframe bị tách (storage partitioning), cần client Supabase `persistSession: false` như 4.4 bước 5; cần staging với tên miền khác để thử.
- `state` chưa gắn với trình duyệt (cookie Partitioned): bản thử chỉ dựa vào state một lần lưu ở máy chủ và nonce.
- Gửi `Submitted` lúc sinh viên nộp, gửi lại khi chấm lại (`activity.regraded`), outbox và gửi lại khi lỗi: chưa làm.
- Chưa giới hạn tần suất các route `/lti/*`; chưa có hợp đồng trong `@classail/contracts`, chưa có `apps/api/http/lti.http`.
- State, nonce, vé nằm trong bộ nhớ một instance; liên kết cột điểm ghi ra tệp JSON (`LTI_STATE_FILE`) hoặc tệp trong bucket Storage (`LTI_STATE_BUCKET`) thay cho bảng `lti_resource_links`, `lti_user_links`.
- `api:check-structure` đỏ vì thêm `apps/api/src/modules/lti/*`, đúng như dự kiến; đó là lý do nhánh không mở PR.

### 10.5 Ảnh hưởng tới v1.1

Không có phát hiện nào làm đổi kết luận "khả thi cho bài tự làm" hay ước lượng 30 đến 36 người-ngày (6.2). Thêm vào phạm vi v1.1: luật `timestamp` theo giây trong outbox AGS; tra tài khoản trước `generateLink` và gọi lúc đổi vé; dùng lại `setup-moodle.php` làm môi trường thử; một test tích hợp chạy Moodle Docker trong CI nếu thời gian CI cho phép (dựng Moodle mất vài phút).

### 10.6 Chuyển phiên Supabase thật và bản song song trên staging (09/12/2026)

Để demo trên Moodle của khoa (Moodle 4.3 trở lên, giảng viên tự thêm "LTI External tool" ở khoá học), bản thử bỏ phụ thuộc `AUTH_DEV_BYPASS` và chạy được trên một API riêng dùng chung Supabase `classail-staging`. Việc của chủ dự án: `tools/lti-moodle/staging-song-song.md`; hướng dẫn thầy: `docs/backend/lti-moodle-khoa.md`.

| Thay đổi                        | Cách làm                                                                                                                                                                                                                                                                                                    |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chuyển phiên (phương án A, 4.4) | Web đổi vé ở `POST /lti/tickets/redeem`; API có Supabase thì gọi `admin.generateLink` **lúc này** (không phải lúc launch) và trả `tokenHash`; web gọi `verifyOtp({ token_hash, type: 'email' })`. Không có Supabase (máy dev) thì trả id tài khoản cho `AUTH_DEV_BYPASS` như trước, không có cả hai thì 503 |
| Tạo tài khoản                   | Tra theo email trước. Chưa có thì `admin.createUser` (email đã xác nhận, `user_metadata.created_via = 'lti-moodle'`, `lti_issuer`); trigger `on_auth_user_created` tạo dòng `accounts`. `generateLink` chỉ gọi cho tài khoản đã có, nên không tạo người dùng ngoài ý muốn (10.2)                            |
| Tên miền email                  | `LTI_EMAIL_DOMAINS` (mặc định `hcmus.edu.vn`): nhận tên miền đó và mọi tên miền con (`fit.hcmus.edu.vn`, `student.hcmus.edu.vn`). Ghép đúng email, không gộp `x@fit.hcmus.edu.vn` với `x@hcmus.edu.vn` vì có thể là hai người                                                                               |
| Tổ chức                         | Người học tạo từ Moodle là tài khoản Cá nhân, không mở được trang Người học (kể cả bài giao qua link). `LTI_ORG_ID`: thêm họ vào tổ chức đó với vai trò Người học. Không áp cho giảng viên và tài khoản có sẵn (không tự nâng quyền); giảng viên được cấp vai trò bằng SQL của chủ dự án                    |
| Nhiều Moodle                    | `LTI_PLATFORMS` (mảng JSON) thay bộ biến `LTI_PLATFORM_*` (vẫn nhận): Moodle Docker và Moodle của khoa cùng lúc; state nhớ Moodle nào, JWKS, token AGS theo từng Moodle. Mảng rỗng vẫn phục vụ JWKS để Moodle của khoa đăng ký trước khi có Client ID                                                       |
| Tham số bài                     | `classail_assignment` (Deep Linking gửi tên này; vẫn nhận `assignment_id`), kiểm dạng UUID                                                                                                                                                                                                                  |
| Liên kết cột điểm               | `LTI_STATE_BUCKET`: tệp `line-items.json` trong bucket riêng tư, vì đĩa của Render Free mất khi deploy, ngủ dậy                                                                                                                                                                                             |
| Xoá sau demo                    | `tools/lti/cleanup-lti-accounts.sql`: xoá người dùng Supabase có `created_via = 'lti-moodle'` cùng dòng `accounts`, thành viên tổ chức (mọi khoá ngoại tới `accounts` là CASCADE hoặc SET NULL)                                                                                                             |

Thử trên máy: GoTrue v2.177.0 trong Docker trỏ vào Postgres Docker (schema `auth`, trigger lấy từ migration đầu), proxy nhỏ giả đường dẫn `/auth/v1` và CORS như Supabase; web tắt `AUTH_DEV_BYPASS`. Sinh viên `lan.pham@fit.hcmus.edu.vn` chưa có tài khoản bấm hoạt động trên Moodle Docker: tài khoản được tạo, vào tổ chức HCMUS với vai trò Người học, web có phiên do GoTrue cấp (`amr: otp`), mở trang bài; làm bài, nộp; giảng viên đóng bài; sổ điểm Moodle **5.00**. Script xoá chạy trên cùng database: xoá đúng tài khoản đó, ba tài khoản mẫu còn nguyên. 77 unit test cho `lti.service.ts`.

Chưa thử: Render, Vercel preview, Supabase đã host (giới hạn tần suất Admin API, hạn token), Moodle của khoa, Moodle Docker qua đường hầm HTTPS. Các bước đó cần tài khoản của chủ dự án.
