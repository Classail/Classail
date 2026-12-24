# Tích hợp LMS qua LTI 1.3: vận hành

Hướng dẫn cho người vận hành Classail và quản trị LMS của trường. Thiết kế và lý do: [ADR-0013](../adr/0013-tich-hop-lms-lti.md); endpoint: [rest-api.md](rest-api.md) mục "Tích hợp LMS"; nghiên cứu, kết quả bản thử với Moodle: [docs/research/lti-moodle.md](../research/lti-moodle.md).

Classail là **tool** LTI 1.3; Moodle, Canvas, Blackboard, Brightspace… là **platform**. Một Classail phục vụ nhiều LMS cùng lúc; mỗi LMS khai báo một lần trong trang quản trị, không cần sửa code hay deploy lại.

## 1. Chuẩn bị máy chủ (một lần cho mỗi môi trường)

Khoá riêng của Classail chỉ đặt ở biến môi trường của API (Render: Environment), không commit, không gửi qua chat:

| Biến              | Giá trị                                                                                                                        |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `LTI_PRIVATE_KEY` | Khoá RSA 2048 bit dạng PEM: `openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048`. Dán một dòng, xuống dòng viết `\n` |
| `LTI_KEY_ID`      | `kid` trong JWKS, ví dụ `classail-prod-2026-12`. Đổi khi xoay khoá                                                             |
| `LTI_TOOL_URL`    | `https://<api>/api/v1/lti/launch`. Initiate login URL (`…/lti/login`) và Public keyset URL (`…/lti/jwks`) suy ra cùng thư mục  |
| `LTI_WEB_URL`     | Tuỳ chọn: trang web nhận vé sau launch; bỏ trống thì lấy origin đầu tiên của `WEB_ORIGIN`                                      |

Thiếu một trong ba biến đầu: luồng LTI trả `503 AUTH_NOT_CONFIGURED`, trang quản trị hiện cảnh báo "Máy chủ chưa có khoá LTI". Xoay khoá: đặt khoá mới và `LTI_KEY_ID` mới, deploy; LMS đọc lại JWKS theo `kid` nên không cần đăng ký lại.

Trang `/lti/deep-link` của web chạy trong iframe của LMS: không thêm `X-Frame-Options: DENY` hay `frame-ancestors 'none'` cho đường dẫn này.

## 2. Bật tắt

Trang quản trị (`apps/admin`) → **Hệ thống → Tích hợp LMS**:

- **Công tắc chung** (mặc định tắt): tắt thì mọi LMS thấy trang "Tích hợp LMS của Classail đang tắt", Classail không gửi điểm. Bật lại có hiệu lực ngay ở lần mở kế tiếp.
- **Công tắc từng LMS**: tạm dừng một trường mà không ảnh hưởng trường khác. Tắt thay vì xoá khi chỉ muốn dừng: xoá LMS xoá luôn ghép tài khoản và liên kết hoạt động, các hoạt động đã tạo trên LMS không mở được nữa.

Mọi thay đổi ghi nhật ký (`lti.settings_update`, `lti.platform_create`, `lti.platform_update`, `lti.platform_delete`), xem ở **Nền tảng → Nhật ký**.

## 3. Thêm một LMS

Hai bên trao đổi giá trị: quản trị LMS dán địa chỉ của Classail vào LMS, rồi gửi lại cho quản trị Classail các giá trị LMS sinh ra.

**Bước 1, trên LMS.** Lấy ở khung "Thông tin của Classail cho LMS" (nút Chép):

| Trường trên LMS                                                                   | Giá trị của Classail                                                                                                        |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Tool URL, Redirection URI(s), Deep Linking/Content Selection URL, Target link URI | `https://<api>/api/v1/lti/launch`                                                                                           |
| Initiate login URL / OpenID Connect Initiation Url                                | `https://<api>/api/v1/lti/login`                                                                                            |
| Public keyset URL / JWK Method: Public JWK URL                                    | `https://<api>/api/v1/lti/jwks`                                                                                             |
| LTI version                                                                       | LTI 1.3                                                                                                                     |
| Dịch vụ                                                                           | Deep Linking (chọn nội dung); Assignment and Grade Services ở mức gửi điểm (Moodle: "Use this service for grade sync only") |
| Quyền riêng tư                                                                    | Gửi tên và email **luôn luôn** (Moodle: "Always"; "Delegate to teacher" làm hỏng Deep Linking, báo cáo mục 10.3)            |

**Bước 2, trên Classail.** Bấm **Thêm LMS**, điền:

| Ô trong Classail           | Moodle                                                         | Canvas                                                    | Blackboard Learn                                                                 |
| -------------------------- | -------------------------------------------------------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Platform ID (issuer)       | Địa chỉ trang Moodle, ví dụ `https://courses.fit.hcmus.edu.vn` | `https://canvas.instructure.com` (Canvas Cloud)           | `https://blackboard.com`                                                         |
| Client ID                  | Mục "Tool configuration details" sau khi lưu tool              | Số của Developer Key                                      | Application ID ở Anthology Developer Portal                                      |
| Deployment ID              | Cùng mục, thường là `1` ở máy mới                              | Mỗi nơi cài một ID (`12:abc…`), nhập mỗi dòng một giá trị | Mỗi trường một ID                                                                |
| Authentication request URL | `<moodle>/mod/lti/auth.php`                                    | `https://sso.canvaslms.com/api/lti/authorize_redirect`    | `https://developer.blackboard.com/api/v1/gateway/oidcauth`                       |
| Access token URL           | `<moodle>/mod/lti/token.php`                                   | `https://sso.canvaslms.com/login/oauth2/token`            | `https://developer.blackboard.com/api/v1/gateway/oauth2/jwttoken`                |
| Public keyset URL          | `<moodle>/mod/lti/certs.php`                                   | `https://sso.canvaslms.com/api/lti/security/jwks`         | `https://developer.blackboard.com/api/v1/management/applications/<id>/jwks.json` |

Giá trị Canvas và Blackboard ở đây lấy từ tài liệu công khai của hai hãng, chưa thử trên hệ thống thật; luôn kiểm lại theo trang cấu hình của LMS.

- **Tên miền email**: chỉ email thuộc các tên miền này (kể cả tên miền con) được ghép hoặc tạo tài khoản; ví dụ `hcmus.edu.vn` nhận cả `fit.hcmus.edu.vn`, `student.hcmus.edu.vn`.
- **Tổ chức nhận người học** (tuỳ chọn): người học mở bài giao bằng link từ LMS được thêm vào tổ chức này với vai trò Người học. Bài theo lớp của tổ chức thì vào tổ chức của lớp; lớp trong không gian cá nhân thì chỉ vào lớp, không thêm vào tổ chức nào.

Một LMS dùng nhiều Client ID (ví dụ hai tool trên cùng Moodle) thì khai báo hai dòng; cặp (Platform ID, Client ID) là duy nhất.

## 4. Giảng viên và người học dùng thế nào

1. Giảng viên thêm hoạt động "External tool" Classail vào khoá học, bấm **Chọn nội dung** (Select content), chọn một bài giao đang mở của mình. LMS điền sẵn tên hoạt động và cột điểm thang 10.
2. Người học bấm hoạt động: Classail ghép tài khoản theo email (chưa có thì tạo, khi máy chủ có Supabase), thêm vào tổ chức và danh sách được giao, mở trang làm bài.
3. Giảng viên đóng bài trên Classail: điểm thang 10 về sổ điểm LMS. Chấm lại câu sau khi đóng: gửi lại cho người được tăng điểm. Người học không làm bài thì để trống (RB-60).

## 5. Xử lý sự cố

| Triệu chứng trên LMS hay Classail                                               | Nguyên nhân thường gặp                                                                                                                                                                   |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Tích hợp LMS của Classail đang tắt" hoặc "Kết nối giữa … và Classail đang tắt" | Công tắc chung, hoặc công tắc của LMS đó, đang tắt                                                                                                                                       |
| `503 AUTH_NOT_CONFIGURED`                                                       | Máy chủ thiếu `LTI_PRIVATE_KEY`, `LTI_KEY_ID` hoặc `LTI_TOOL_URL`                                                                                                                        |
| "LMS này chưa được đăng ký với Classail", "Client ID không khớp…"               | Platform ID, Client ID hoặc Deployment ID trên Classail khác giá trị LMS gửi                                                                                                             |
| "chưa chia sẻ email"                                                            | Quyền riêng tư của tool trên LMS chưa đặt gửi email luôn luôn                                                                                                                            |
| `NOT_FOUND` khi người học mở                                                    | Email ngoài tên miền đã khai báo, hoặc máy chủ chưa có Supabase nên không tạo được tài khoản mới                                                                                         |
| "đã đủ số thành viên theo gói" hoặc "Gói dịch vụ của tổ chức đã hết hạn"        | Người học chưa là thành viên tổ chức và tổ chức đã chạm hạn mức gói (`422 ORG_MEMBER_LIMIT`) hoặc gói READ_ONLY (`403 PLAN_READ_ONLY`, RB-117); nâng gói hoặc bớt thành viên rồi mở lại  |
| LMS báo không kiểm được chữ ký phản hồi chọn nội dung                           | LMS không đọc được `…/lti/jwks` (Moodle chặn dải IP riêng, cổng lạ ở cURL security: _Site administration > General > Security > HTTP security_)                                          |
| Điểm không về                                                                   | Hoạt động không có cột điểm (không có claim AGS), người học chưa mở hoạt động từ LMS, hoặc LMS trả lỗi: log API `LtiService` ghi mã trả về, cột `lti_resource_link_members.score_status` |
| Moodle trả 409 khi gửi điểm                                                     | `timestamp` không mới hơn bản đã ghi (Moodle so theo giây); thường do gửi lại trong cùng giây, bản sau sẽ được nhận                                                                      |

## 6. Dữ liệu và quyền riêng tư

Classail lưu: cấu hình LMS (`lti_platforms`, không có bí mật), ghép (LMS, `sub`) → tài khoản (`lti_user_links`), hoạt động LMS → bài giao và URL cột điểm (`lti_resource_links`), người đã mở và mã trả về lần gửi điểm cuối (`lti_resource_link_members`), state và vé ngắn hạn (`lti_sessions`, tự dọn). Không lưu tên, vai trò hay khoá học từ LMS. Tài khoản tạo từ LMS có `user_metadata.created_via = 'lti'` trong Supabase Auth. Xoá tài khoản Classail xoá luôn các ghép của tài khoản đó.

## 7. Hướng dẫn cho LMS, demo, dọn dữ liệu thử

- Thầy cô hay quản trị Moodle thêm Classail vào khoá học: [lti-moodle-khoa.md](lti-moodle-khoa.md).
- Demo với Moodle: repo riêng [Classail/lti-demo](https://github.com/Classail/lti-demo). Repo đó là hệ thống bên ngoài: chạy Moodle Docker ra Internet qua Cloudflare Tunnel, chỉ gọi API công khai của Classail (khai báo LMS, bật công tắc bằng `/platform-admin/lti`; soạn quiz, giao bài bằng API giảng viên), không chạy mã nguồn hay đọc ghi database của Classail. Bản Classail dùng để demo phải có khoá LTI (mục 1).
- Xoá tài khoản do LMS tạo sau buổi demo, thử nghiệm: [tools/lti/cleanup-lti-accounts.sql](../../tools/lti/cleanup-lti-accounts.sql) (chủ dự án chạy trong Supabase Dashboard). Công cụ thử AGS, GoTrue cho người phát triển: [tools/lti/README.md](../../tools/lti/README.md).
