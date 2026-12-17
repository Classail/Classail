# Thêm Classail vào khoá học trên Moodle của khoa

Trang này dành cho thầy, cô quản lý khoá học trên Moodle của khoa. Làm một lần, khoảng 10 phút. Sau đó giảng viên thêm bài Classail vào khoá học như một hoạt động; sinh viên bấm vào là mở bài trên Classail, không cần đăng nhập lại; điểm tự về sổ điểm Moodle khi giảng viên đóng bài trên Classail.

Nên bắt đầu bằng **một khoá học thử** có thầy, cô và thành viên nhóm. Moodle gửi họ tên và email của người bấm sang Classail để ghép tài khoản (quyền riêng tư: [docs/backend/lti.md](../../docs/backend/lti.md) mục 6).

Nhóm gửi kèm địa chỉ API của Classail, gọi là `<API>` trong trang này (staging hay production, dạng `https://<api>`). Thay `<API>` bằng địa chỉ đó ở mọi ô bên dưới; các địa chỉ này cũng hiện ở trang quản trị Classail, mục **Tích hợp LMS**.

## 1. Mở form thêm công cụ

1. Vào khoá học thử, bật **Chế độ chỉnh sửa** (Edit mode).
2. Mở **Thêm** (More) → **LTI External tools** (Công cụ bên ngoài LTI) → **Thêm công cụ** (Add tool).

Nếu khoá học không có mục này, nhờ quản trị Moodle của khoa thêm ở **Site administration → Plugins → Activity modules → External tool → Manage tools**; các ô giống hệt bên dưới.

## 2. Điền form

### Cài đặt công cụ (Tool settings)

| Ô                                             | Giá trị                                                            |
| --------------------------------------------- | ------------------------------------------------------------------ |
| Tên công cụ (Tool name)                       | `Classail`                                                         |
| URL công cụ (Tool URL)                        | `<API>/api/v1/lti/launch`                                          |
| Mô tả (Tool description)                      | `Quiz Classail`                                                    |
| Phiên bản LTI (LTI version)                   | **LTI 1.3**                                                        |
| Kiểu khoá công khai (Public key type)         | **Keyset URL**                                                     |
| Keyset công khai (Public keyset)              | `<API>/api/v1/lti/jwks`                                            |
| URL khởi tạo đăng nhập (Initiate login URL)   | `<API>/api/v1/lti/login`                                           |
| URI chuyển hướng (Redirection URI(s))         | `<API>/api/v1/lti/launch`                                          |
| Tham số tuỳ chỉnh (Custom parameters)         | để trống (mỗi hoạt động tự có, mục 4)                              |
| Cách dùng cấu hình (Tool configuration usage) | **Hiện trong trình chọn hoạt động và như công cụ đã cấu hình sẵn** |
| Vùng mở mặc định (Default launch container)   | **Cửa sổ mới** (New window)                                        |
| Hỗ trợ Deep Linking (Supports Deep Linking)   | **Bật**                                                            |
| URL chọn nội dung (Content Selection URL)     | `<API>/api/v1/lti/launch`                                          |

Chọn **Cửa sổ mới** vì trình duyệt chặn phiên đăng nhập của Classail khi nằm trong khung của trang Moodle.

### Dịch vụ (Services)

| Ô                                     | Giá trị                                                     |
| ------------------------------------- | ----------------------------------------------------------- |
| IMS LTI Assignment and Grade Services | **Use this service for grade sync only** (chỉ đồng bộ điểm) |
| IMS LTI Names and Role Provisioning   | **Do not use this service**                                 |
| Tool Settings                         | **Do not use this service**                                 |

### Quyền riêng tư (Privacy)

| Ô                                                         | Giá trị                |
| --------------------------------------------------------- | ---------------------- |
| Chia sẻ tên người mở (Share launcher's name with tool)    | **Luôn luôn** (Always) |
| Chia sẻ email người mở (Share launcher's email with tool) | **Luôn luôn** (Always) |
| Nhận điểm từ công cụ (Accept grades from the tool)        | **Luôn luôn** (Always) |

Phải là **Luôn luôn**, không chọn "Để giảng viên quyết định" (Delegate to teacher): khi thêm bài bằng Deep Linking, Moodle tự đặt hai ô tên, email của hoạt động thành "Không bao giờ", Classail không biết ai đang mở bài.

Bấm **Lưu thay đổi** (Save changes).

## 3. Gửi lại cho nhóm

Trong danh sách công cụ, ở thẻ **Classail**, bấm biểu tượng **Xem chi tiết cấu hình** (View configuration details, hình chiếc kính lúp hoặc chữ i). Chép và gửi cho nhóm toàn bộ các dòng:

- Platform ID
- Client ID
- Deployment ID
- Public keyset URL
- Access token URL
- Authentication request URL

Các giá trị này không phải mật khẩu. Quản trị Classail khai báo chúng ở trang quản trị (**Hệ thống → Tích hợp LMS → Thêm LMS**), có hiệu lực ngay, không cần chờ deploy. Nhóm báo đã khai báo xong thì làm mục 4.

## 4. Thêm bài Classail vào khoá học

Cách 1, chọn bài (Deep Linking):

1. **Thêm hoạt động** → **Classail**.
2. Bấm **Chọn nội dung** (Select content). Cửa sổ Classail hiện danh sách bài đang mở của giảng viên; chọn một bài, bấm **Thêm vào Moodle**.
3. Moodle tự điền tên hoạt động, điểm tối đa 10. Bấm **Lưu và quay lại khoá học**.

Lần đầu bấm Chọn nội dung, Classail tạo tài khoản theo email Moodle của người bấm (nếu chưa có). Nhóm cần cấp vai trò Giảng viên cho tài khoản này rồi giảng viên tạo bài trên Classail (mở bằng hoạt động bất kỳ trong khoá học), sau đó mới có bài để chọn.

Cách 2, nhập mã bài (khi nhóm đã tạo bài sẵn): thêm hoạt động Classail, mở **Hiện thêm** (Show more), ô **Tham số tuỳ chỉnh** (Custom parameters) ghi `classail_assignment=<mã bài>` do nhóm gửi, **Điểm tối đa** 10.

## 5. Khi dùng

- Sinh viên bấm hoạt động: cửa sổ Classail mở bài, không cần đăng nhập. Người chưa có tài khoản Classail được tạo tài khoản theo email Moodle (email phải thuộc `hcmus.edu.vn`, gồm cả `fit.hcmus.edu.vn`, `student.hcmus.edu.vn`).
- Giảng viên bấm hoạt động: mở trang theo dõi bài trên Classail.
- Giảng viên **đóng bài** trên Classail: điểm thang 10 của mọi lượt đã nộp về cột của hoạt động trong sổ điểm Moodle.

## 6. Lỗi thường gặp

| Thấy gì                                       | Làm gì                                                                                           |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| "LMS này chưa được đăng ký với Classail"      | Nhóm chưa khai báo các giá trị ở mục 3, hoặc đã sửa công cụ sau khi gửi (Client ID đổi): gửi lại |
| "… đang tắt. Liên hệ quản trị Classail."      | Quản trị Classail đang tắt tích hợp hoặc tắt riêng Moodle của khoa                               |
| "Classail chỉ nhận email thuộc hcmus.edu.vn…" | Tài khoản Moodle không có email thuộc tên miền nhóm đã khai báo                                  |
| Moodle báo không hiện được trang trong khung  | Ô Vùng mở của hoạt động phải là **Cửa sổ mới**                                                   |
| Điểm không về sổ điểm                         | Hoạt động thêm trước khi bật "grade sync only": sửa hoạt động, lưu lại, rồi sinh viên mở lại bài |

Gỡ sau buổi demo: **LTI External tools** → thẻ Classail → **Xoá** (Delete); các hoạt động Classail trong khoá học cũng xoá được như mọi hoạt động.
