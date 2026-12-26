# Tích hợp LMS qua LTI 1.3: vận hành

Hướng dẫn cho người vận hành Classail và quản trị LMS của trường. Thiết kế và lý do: [ADR-0013](../adr/0013-tich-hop-lms-lti.md), phần tự nối theo gói ở BRD mục 7.9 (RB-136 đến RB-138, ADR-0015); endpoint: [rest-api.md](rest-api.md) mục "Tích hợp LMS"; nghiên cứu, kết quả bản thử với Moodle: [docs/research/lti-moodle.md](../research/lti-moodle.md).

Classail là **tool** LTI 1.3; Moodle, Canvas, Blackboard, Brightspace… là **platform**. Một Classail phục vụ nhiều LMS cùng lúc; mỗi LMS khai báo một lần, không cần sửa code hay deploy lại. Hai cách khai báo:

|             | Đã xác minh (`VERIFIED`)                                                                                                                                               | Tự khai báo (`SELF_DECLARED`)                                |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Ai thêm     | Đội vận hành ở trang quản trị, hoặc xác minh một LMS tự khai báo                                                                                                       | Tài khoản gói Cá nhân Pro, tối đa 3 LMS, dùng được ngay      |
| Người mở    | Chưa có tài khoản thì tạo theo email trong các tên miền đã khai báo và vào thẳng; đã có tài khoản cùng email thì đăng nhập, xác nhận nối một lần, lần sau tự đăng nhập | Phải tự đăng nhập Classail, xác nhận nối tài khoản ở lần đầu |
| Bài mở được | Bài của người khai báo; LMS đội vận hành thêm thì bài của mọi giảng viên có tính năng LMS                                                                              | Chỉ bài của người khai báo                                   |
| Địa chỉ     | LMS đội vận hành thêm: `http` hoặc `https`                                                                                                                             | Chỉ `https` công khai, kiểm ở mỗi lần gọi (mục 3)            |
| Khoá ký     | LMS đội vận hành thêm: khoá chung `…/lti/jwks`                                                                                                                         | Khoá riêng của người khai báo, `…/lti/jwks/{id}` (mục 3)     |

LMS tự khai báo không được tin về danh tính vì người khai báo kiểm soát khoá ký: họ dựng được một LMS gửi email hay `sub` của bất kỳ ai. Trên web, khai báo LMS ở hộp **Cài đặt**, mục **Tích hợp LMS** (`LmsSection`: hướng dẫn thêm công cụ theo Moodle, Canvas, LMS khác, ba địa chỉ để dán, form, sửa, tắt, xoá); chưa có gói Pro thì mục này giới thiệu tính năng. Người mở bài đi qua trang `/lti/launch` (`LmsLaunch`): đăng nhập, xác nhận nối ở lần đầu, báo khi sai tài khoản. Mã lần mở (`#l=…`) giữ trong `sessionStorage` của tab để qua được bước đăng nhập, đăng ký, và bị xoá khi mở xong hay hết hạn.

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
- **Công tắc từng LMS**: tạm dừng một LMS mà không ảnh hưởng LMS khác. Tắt LMS tự khai báo là khoá: người khai báo không tự bật, sửa hay xoá được tới khi đội vận hành bật lại. Tắt thay vì xoá khi chỉ muốn dừng: xoá LMS xoá luôn ghép tài khoản và liên kết hoạt động, các hoạt động đã tạo trên LMS không mở được nữa.

Mọi thay đổi ghi nhật ký (`lti.settings_update`, `lti.platform_create`, `lti.platform_update`, `lti.platform_verify`, `lti.platform_delete`), xem ở **Nền tảng → Nhật ký**.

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

- **Tên miền email**: chỉ email thuộc các tên miền này (kể cả tên miền con) được ghép hoặc tạo tài khoản; ví dụ `hcmus.edu.vn` nhận cả `fit.hcmus.edu.vn`, `student.hcmus.edu.vn`. Danh sách này áp cho mọi lần mở: bỏ một tên miền thì tài khoản Classail có email thuộc tên miền đó không vào được từ LMS nữa, kể cả đã ghép từ trước; thêm lại thì dùng tiếp.

Một LMS dùng nhiều Client ID (ví dụ hai tool trên cùng Moodle) thì khai báo hai dòng; cặp (Platform ID, Client ID) là duy nhất.

**Sửa một LMS đang có người dùng.** Mã người dùng và mã hoạt động chỉ có nghĩa trong một LMS, nên Classail xoá liên kết cũ khi đội vận hành đổi nơi cấp chúng; trang quản trị báo trước khi lưu:

| Đổi                                                 | Ghép người dùng                | Liên kết hoạt động |
| --------------------------------------------------- | ------------------------------ | ------------------ |
| Platform ID                                         | Xoá                            | Xoá                |
| Client ID, Public keyset URL                        | Xoá, ghép lại ở lần mở kế tiếp | Giữ                |
| Tên, loại, Deployment ID, tên miền, hai URL còn lại | Giữ                            | Giữ                |

LMS được cài lại từ đầu mà giữ nguyên địa chỉ thì Classail không tự biết: xoá LMS rồi khai báo lại, không dùng tiếp dòng cũ.

**LMS tự khai báo** (`/lti/platforms`) thêm các ràng buộc sau; sai thì báo lỗi ngay ở ô đó:

- Mọi địa chỉ là `https` và mở được từ Internet. Máy chủ từ chối `localhost`, IP nội bộ, link-local (gồm địa chỉ metadata của máy chủ đám mây), không theo chuyển hướng, và kiểm lại ở mỗi lần gọi. Moodle trong mạng nội bộ của trường thì nhờ đội vận hành khai báo.
- Public keyset URL của Classail để dán vào LMS là địa chỉ riêng của từng người, lấy ở `tool.jwksUrl` của `GET /lti/platforms`. Dán địa chỉ chung `…/lti/jwks` thì LMS báo sai chữ ký.

Vì sao mỗi người một khoá: Classail ký yêu cầu xin token gửi điểm rồi gửi tới Access token URL đã khai báo, và Moodle cấp token theo Client ID cùng chữ ký mà không kiểm yêu cầu đó ký cho ai (`aud`; đọc `mod/lti/token.php` ngày 24/12/2026). Nếu dùng khoá chung, một người khai báo LMS của mình với Client ID của trường khác sẽ nhận được yêu cầu đã ký và chuyển tiếp sang Moodle của trường đó để ghi điểm giả. Khoá riêng lưu ở bảng `lti_tool_keys`, mã hoá AES-256-GCM bằng khoá suy ra từ `LTI_PRIVATE_KEY`; đổi `LTI_PRIVATE_KEY` thì khoá của từng người được thay ở lần dùng kế tiếp, địa chỉ giữ nguyên nên không phải sửa trên LMS.

Quản trị LMS nên biết: dán Public keyset URL của một người vào công cụ dùng cho cả trường là tin người đó với quyền gửi điểm của công cụ ở mọi khoá học. Muốn dùng chung cả trường thì nhờ đội vận hành khai báo LMS.

**Xác minh một LMS tự khai báo**: `PATCH /platform-admin/lti/platforms/{platformId}` với `status: "VERIFIED"` và `emailDomains`, hoặc nút **Xác minh** ở trang quản trị, mục Tích hợp LMS (có cảnh báo khi các địa chỉ nằm khác máy chủ với Platform ID hoặc Platform ID không thuộc tên miền đã nhập). Nút **Bỏ xác minh** đưa LMS về Tự khai báo và xoá danh sách tên miền. Chỉ xác minh khi đã liên hệ được với người quản trị LMS và cả bốn địa chỉ đúng là của trường, nhất là Public keyset URL: từ lúc đó LMS tạo được tài khoản cho email thuộc các tên miền và tự đăng nhập các tài khoản đã nối. Xác minh xoá các ghép người dùng tạo trước đó. Người khai báo sửa kết nối thì LMS về Tự khai báo, cần xác minh lại.

## 4. Giảng viên và người học dùng thế nào

1. Giảng viên thêm hoạt động "External tool" Classail vào khoá học, bấm **Chọn nội dung** (Select content), chọn một bài giao đang mở của mình. LMS điền sẵn tên hoạt động và cột điểm thang 10.
2. Người học bấm hoạt động: chưa có tài khoản Classail thì được tạo theo email (khi máy chủ có Supabase) và vào thẳng; đã có tài khoản cùng email thì đăng nhập đúng tài khoản đó, xác nhận nối một lần, các lần sau vào thẳng. Classail thêm họ vào lớp và danh sách được giao rồi mở trang làm bài. Tài khoản quản trị tổ chức, quản trị nền tảng không nối được. LMS Tự khai báo: người học đăng nhập Classail và xác nhận nối tài khoản ở lần đầu.
3. Giảng viên đóng bài trên Classail: điểm thang 10 về sổ điểm LMS. Chấm lại câu sau khi đóng: gửi lại cho người được tăng điểm. Người học không làm bài thì để trống (RB-60).

Người học vào lớp bằng LMS tính vào hạn mức người học của chủ lớp như vào bằng mã (RB-125). Chủ bài hết gói Pro (sau 7 ngày gia hạn): không khai báo LMS, không gắn bài mới; hoạt động đã mở vẫn chạy và gửi điểm tới khi đóng bài (RB-138). Hoạt động của LMS tự khai báo nên đặt mở ở **cửa sổ mới**: trình duyệt chặn cookie bên thứ ba nên không giữ được phiên đăng nhập trong iframe.

## 5. Xử lý sự cố

| Triệu chứng trên LMS hay Classail                                               | Nguyên nhân thường gặp                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| "Tích hợp LMS của Classail đang tắt" hoặc "Kết nối giữa … và Classail đang tắt" | Công tắc chung, hoặc công tắc của LMS đó, đang tắt                                                                                                                                                                       |
| `503 AUTH_NOT_CONFIGURED`                                                       | Máy chủ thiếu `LTI_PRIVATE_KEY`, `LTI_KEY_ID` hoặc `LTI_TOOL_URL`                                                                                                                                                        |
| "LMS này chưa được đăng ký với Classail", "Client ID không khớp…"               | Platform ID, Client ID hoặc Deployment ID trên Classail khác giá trị LMS gửi                                                                                                                                             |
| "chưa chia sẻ email"                                                            | Quyền riêng tư của tool trên LMS chưa đặt gửi email luôn luôn                                                                                                                                                            |
| `NOT_FOUND` khi người học mở                                                    | Email ngoài tên miền đã khai báo, hoặc máy chủ chưa có Supabase nên không tạo được tài khoản mới                                                                                                                         |
| `422 CLASS_FULL` khi người học mở                                               | Chủ lớp đã đủ số người học theo gói (RB-125): nâng gói hoặc bớt người học rồi mở lại                                                                                                                                     |
| `403 PLAN_FEATURE_REQUIRED` khi mở hoạt động mới                                | Chủ bài không có gói Cá nhân Pro (RB-138)                                                                                                                                                                                |
| `409 LTI_ACCOUNT_MISMATCH`                                                      | Người dùng LMS đã nối với tài khoản Classail khác, trình duyệt đang đăng nhập tài khoản của người khác (máy dùng chung), hoặc tài khoản khác email LMS gửi (LMS Đã xác minh): đăng nhập đúng tài khoản rồi mở lại từ LMS |
| `ASSIGNMENT_NOT_FOUND` dù bài còn                                               | Bài không phải của người khai báo LMS (RB-138)                                                                                                                                                                           |
| LMS tự khai báo mở được trước đó, nay lỗi ở bước mở hoặc điểm không về          | Địa chỉ LMS không còn công khai, chuyển hướng sang nơi khác, hoặc chứng chỉ `https` hỏng                                                                                                                                 |
| LMS báo không kiểm được chữ ký phản hồi chọn nội dung                           | LMS không đọc được `…/lti/jwks` (Moodle chặn dải IP riêng, cổng lạ ở cURL security: _Site administration > General > Security > HTTP security_)                                                                          |
| Điểm không về                                                                   | Hoạt động không có cột điểm (không có claim AGS), người học chưa mở hoạt động từ LMS, hoặc LMS trả lỗi: log API `LtiService` ghi mã trả về, cột `lti_resource_link_members.score_status`                                 |
| Moodle trả 409 khi gửi điểm                                                     | `timestamp` không mới hơn bản đã ghi (Moodle so theo giây); thường do gửi lại trong cùng giây, bản sau sẽ được nhận                                                                                                      |

## 6. Dữ liệu và quyền riêng tư

Classail lưu: cấu hình LMS (`lti_platforms`, không có bí mật; người khai báo, mức tin, người và lúc xác minh), ghép (LMS, `sub`) → tài khoản (`lti_user_links`), hoạt động LMS → bài giao và URL cột điểm (`lti_resource_links`), người đã mở và mã trả về lần gửi điểm cuối (`lti_resource_link_members`), state và vé ngắn hạn (`lti_sessions`, tự dọn). Tên khoá học lưu cùng hoạt động. Không lưu id_token, email từ LMS. Riêng lần mở từ LMS Tự khai báo giữ tên người dùng, vai trò, khoá học tối đa 30 phút để hiện màn xác nhận. Tài khoản tạo từ LMS có `user_metadata.created_via = 'lti'` trong Supabase Auth. Xoá tài khoản Classail xoá luôn các ghép và các LMS tự khai báo của tài khoản đó.

## 7. Hướng dẫn cho LMS, demo, dọn dữ liệu thử

- Thầy cô hay quản trị Moodle thêm Classail vào khoá học: [lti-moodle-khoa.md](lti-moodle-khoa.md).
- Demo với Moodle: repo riêng [Classail/lti-demo](https://github.com/Classail/lti-demo). Repo đó là hệ thống bên ngoài: chạy Moodle Docker ra Internet qua Cloudflare Tunnel, chỉ gọi API công khai của Classail (khai báo LMS, bật công tắc bằng `/platform-admin/lti`; soạn quiz, giao bài bằng API giảng viên), không chạy mã nguồn hay đọc ghi database của Classail. Bản Classail dùng để demo phải có khoá LTI (mục 1).
- Xoá tài khoản do LMS tạo sau buổi demo, thử nghiệm: [tools/lti/cleanup-lti-accounts.sql](../../tools/lti/cleanup-lti-accounts.sql) (chủ dự án chạy trong Supabase Dashboard). Công cụ thử AGS, GoTrue cho người phát triển: [tools/lti/README.md](../../tools/lti/README.md).
