# ADR-0015: Quyền theo gói cá nhân, LMS do người dùng tự khai báo

- Ngày: 23/12/2026
- Trạng thái: **đề xuất** (mô hình nghiệp vụ chủ dự án đã chốt 23/12; phần kỹ thuật chờ duyệt)
- Căn cứ: BRD v1.0 mục 7.9 (BR-39 đến BR-41, BR-44, RB-46, RB-122 đến RB-127, RB-134 đến RB-138); sửa quyết định 3, 4, 6 và 7 của [ADR-0013](0013-tich-hop-lms-lti.md)
- Task Jira: epic SCRUM-321

## Bối cảnh

Lớp, giao bài, bảng điểm và LTI đang kiểm quyền bằng vai trò Giảng viên, Người học trong một tổ chức (`requireTeacherRole`, `requireLearnerRole` ở `apps/api/src/common/access/org-access.ts`). Chủ dự án chốt: ai cũng tạo được lớp, gói của người tạo quyết định tính năng, LTI thuộc gói Cá nhân Pro và dùng được ngay, phần tổ chức để sau.

Hai ràng buộc kỹ thuật:

- `org_members` không chỉ giữ vai trò mà còn giữ MSSV, trạng thái chờ kích hoạt và mã kích hoạt của sinh viên được nhập. Bỏ hẳn bảng này là viết lại luồng nhập danh sách và kích hoạt.
- Luồng LTI hiện tin email trong `id_token` rồi cấp phiên cho tài khoản trùng email. Điều này chỉ an toàn vì LMS do đội vận hành khai báo. Người dùng tự khai báo thì người giữ LMS ký được `id_token` với email hay `sub` bất kỳ, tức là vào được tài khoản người khác.

## Quyết định

1. **Quyền trên lớp = chủ lớp + gói của chủ; quyền học = thành viên lớp hoặc người được giao.** Không chỗ nào ngoài mô-đun `organizations` và giải cấp tổ chức được đọc vai trò trong tổ chức để cho phép hay chặn.
2. **Giữ `org_id` làm chỗ chứa, không làm nguồn quyền.** Mỗi chủ lớp có một dòng `organizations` loại Cá nhân, tự tạo khi cần (RB-122). `org_members` trong đó chỉ là danh bạ sinh viên (MSSV, kích hoạt). Lớp cũ trong tổ chức Enterprise giữ nguyên chỗ (RB-135).
3. **Tính năng Pro kiểm ở một chỗ**: một hàm nhận chỗ chứa và tên tính năng, đọc danh sách tính năng của gói, ném một mã lỗi riêng. Service gọi hàm này thay cho kiểm vai trò; web đọc cùng danh sách trong `/me` để hiện nhãn Pro.
4. **LMS có hai mức tin cậy.** `Tự khai báo`: không cấp phiên, không tạo tài khoản, không ghép theo email; launch chỉ nhận người đang đăng nhập Classail và so với tài khoản đã nối (RB-137). `Đã xác minh`: giữ luồng của ADR-0013. LMS đang có do đội vận hành khai báo chuyển thành Đã xác minh.
5. **Launch của LMS tự khai báo chỉ mở bài của người khai báo.** Tham số `classail_assignment` do LMS gửi nên không được tin; máy chủ so chủ bài với người khai báo LMS (RB-138).
6. **Chặn gọi vào mạng nội bộ** với `jwksUrl` và `tokenUrl` do người dùng nhập, cả cột điểm (`lineitem`) lấy từ launch: chỉ https, phân giải tên rồi từ chối địa chỉ riêng, loopback, link-local, kết nối đúng địa chỉ đã kiểm, không theo chuyển hướng, có giới hạn thời gian và dung lượng.
7. **Mỗi người khai báo một khoá ký riêng** (bổ sung 24/12/2026), công bố ở địa chỉ JWKS riêng `/lti/jwks/{id}`; khoá chung ở biến môi trường (ADR-0013 quyết định 4) chỉ dùng cho LMS đội vận hành khai báo. Lý do: Moodle cấp token gửi điểm theo Client ID và chữ ký mà không kiểm `aud`, nên với khoá chung, người khai báo LMS của mình bằng Client ID của trường khác nhận được yêu cầu đã ký rồi chuyển tiếp sang Moodle của trường đó để ghi điểm giả. Khoá lưu trong database, mã hoá AES-256-GCM bằng khoá suy ra từ `LTI_PRIVATE_KEY` (DR-37); đổi `LTI_PRIVATE_KEY` thì khoá của từng người được thay, địa chỉ giữ nguyên.

## Phương án đã cân nhắc

| Phương án                                                        | Lý do không chọn                                                                                                                                             |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Cho `org_id` nhận null, bỏ không gian cá nhân                    | Phải viết lại nhập danh sách, kích hoạt, hạn mức; `requireTeacherRole(user, undefined)` lại hiểu là "tổ chức nào cũng được" nên dễ hở quyền trong lúc chuyển |
| Tự cấp vai trò Giảng viên trong không gian cá nhân cho mọi người | Vẫn phụ thuộc vai trò; gói Miễn phí có ngay mọi tính năng dạy                                                                                                |
| Đội vận hành duyệt từng LMS trước khi dùng                       | Trái yêu cầu "có gói Pro là dùng được ngay"                                                                                                                  |
| Tự xác minh LMS bằng bản ghi DNS của tên miền                    | Giảng viên thường không quản DNS của trường; làm sau cùng phần tổ chức nếu cần                                                                               |
| Một khoá ký chung, bắt bốn địa chỉ của LMS cùng máy chủ          | Không chặn được việc chuyển tiếp chữ ký ở quyết định 7; còn chặn nhầm LMS dùng nhiều máy chủ                                                                 |
| Nhiều khoá trong cùng một địa chỉ JWKS                           | Moodle nhận mọi khoá có trong địa chỉ đó nên không tách được quyền                                                                                           |

## Hệ quả

- Sinh viên mở bài từ LMS tự khai báo phải đăng nhập Classail một lần trên mỗi trình duyệt. Trong iframe có thể mất cookie, nên hoạt động phải mở ở cửa sổ mới.
- Moodle dùng để demo ngày 26/12 không đổi hành vi vì là LMS đã xác minh.
- Mã lỗi `ORG_ROLE_REQUIRED` không còn dùng cho lớp, giao bài, LTI; `docs/backend/rest-api.md`, test case và `@classail/contracts` sửa cùng PR của từng task.
- `apps/api/src` có khung tệp cố định: phần khai báo LMS của người dùng và kiểm gói đặt trong tệp đang có; cần tệp mới thì hỏi chủ dự án.
