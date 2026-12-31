# ADR-0017: Nhóm có vai trò riêng, Công khai và Riêng tư

- Ngày: 25/12/2026
- Trạng thái: **đề xuất** (mô hình nghiệp vụ và màn hình chủ dự án đã duyệt 25/12; phần kỹ thuật chờ duyệt cùng PR đầu tiên của từng đợt)
- Căn cứ: BRD v1.0 mục 7.12 (BR-46 đến BR-49, RB-142 đến RB-149, RB-158, RB-159); sửa quyết định 1 của [ADR-0015](0015-quyen-theo-goi-va-lms-tu-khai-bao.md)

## Bối cảnh

Một lớp hiện có đúng một người quản lý. Các mô-đun lớp, bài giao, live, bảng điểm, môn học, giải đấu mỗi nơi tự so `ownerId` của lớp với người gọi; báo cáo, theo dõi bài và phiên live thì so `ownerId` của bài hay phiên. Phần dạy và phần học là hai khu giao diện khác nhau. Chủ dự án muốn nhóm kiểu Facebook: vai trò theo từng nhóm, một trang nhóm cho mọi người, nhóm Công khai hoặc Riêng tư.

Ba ràng buộc:

- Danh sách được giao của bài đang chụp lúc giao, và người ngoài danh sách bị chặn. Người vào sau không làm được bài còn mở.
- Lần đầu tiên người ngoài lớp đọc được dữ liệu của lớp. Mọi truy vấn lớp hiện viết với giả định người đọc là chủ hoặc thành viên.
- Lớp đã có trên staging và production không được đổi quyền hay lộ ra khi migration chạy.

## Quyết định

1. **Giữ bảng `classes` và `class_members`, không tạo bảng nhóm mới.** Tên kỹ thuật vẫn là `class`; chỉ giao diện và BRD gọi là nhóm. `class_members` thêm cột vai trò (Admin, Thành viên) và dấu tự rời hay bị loại (RB-159, bổ sung 31/12). Chủ nhóm vẫn là `classes.owner_id`, không có dòng trong `class_members`, nên không thể có hai chủ hay mất chủ.
2. **Kiểm quyền ở một chỗ.** Một hàm trả vai trò của người gọi trong lớp (`OWNER`, `ADMIN`, `MEMBER`, `OUTSIDER`) và một bảng thao tác → vai trò được phép, chép từ bảng quyền của mục 7.12. Mọi mô-đun gọi hàm này thay cho phép so `ownerId` của lớp. Với bài và phiên live của lớp: xem thì cần Chủ nhóm hoặc Admin, sửa và đóng thì cần Chủ nhóm hoặc người giao (RB-143). Quiz, bài giao bằng link và live mở vẫn chỉ xét chủ của chính đối tượng đó.
3. **Gói luôn xét ở chủ lớp**, kể cả khi Admin thao tác. Hàm kiểm gói của ADR-0015 đã nhận chỗ chứa của lớp nên không đổi.
4. **Người vào sau: thêm vào danh sách được giao, không bỏ danh sách.** Khi một người thành thành viên, cùng giao dịch đó thêm họ vào `assignment_recipients` của các bài đang mở. Mở lại bài cũng thêm người còn thiếu. Người bị loại vẫn còn trong danh sách, nên kết quả cũ và mẫu số báo cáo giữ nguyên.
5. **Người ngoài đọc qua đường riêng.** Cộng đồng và trang giới thiệu nhóm có endpoint và kiểu phản hồi riêng, chỉ chọn đúng các trường ở RB-145. Không dùng lại phản hồi của thành viên rồi xoá bớt trường.
6. **Loại nhóm dùng lại cột `kind`.** Migration chuyển mọi giá trị `GROUP` thành `CLASS`. Các loại sau thêm giá trị enum khi làm tới; API từ chối loại chưa mở.
7. **Mặc định an toàn khi migration chạy.** Lớp đang có nhận Riêng tư và chưa hiện trong Cộng đồng; mọi dòng thành viên nhận vai trò Thành viên.
8. **Bảng tin là một bảng riêng**, mỗi dòng hoặc là thông báo có chữ, hoặc trỏ tới một bài hay phiên live. Trạng thái (đang mở, đã công bố) đọc từ bài và phiên lúc hiển thị, không chép vào bảng tin. Lớp giữ thời điểm chuyển sang Công khai gần nhất; người ngoài chỉ đọc mục tạo từ đó (RB-158, bổ sung 31/12). Hoạt động có trước khi có bảng tin không được thêm ngược.
9. **Đường dẫn mới, địa chỉ cũ chuyển hướng.** Trang nhóm là `/groups/[id]`, quiz là `/quizzes`. Địa chỉ `/teacher/...` và `/learn/...` chuyển hướng sang trang mới, vì đã có trong email, thông báo và hoạt động LMS.

## Phương án đã cân nhắc

| Phương án                                                         | Lý do không chọn                                                                                        |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Tạo bảng `groups` mới, lớp là một nhóm con                        | Phải chuyển mọi khoá ngoại của bài, live, bảng điểm, LTI; không thêm được chức năng nào cho người dùng  |
| Lưu Chủ nhóm thành một dòng vai trò `OWNER` trong `class_members` | Hai nơi cùng nói ai là chủ, có thể lệch nhau; các truy vấn đếm người học phải nhớ loại dòng này         |
| Bỏ danh sách được giao, quyền làm bài theo thành viên hiện tại    | Loại một người khỏi lớp là mất kết quả cũ của họ; bài giao bằng link và LTI vẫn cần danh sách           |
| Dùng lại vai trò Giảng viên, Người học trong tổ chức              | Đã bỏ phụ thuộc này ở ADR-0015; vai trò tổ chức áp cho mọi lớp trong đó                                 |
| Làm một lần rồi merge                                             | Chạm mọi màn và mọi kiểm quyền cùng lúc, khó review; chia bốn đợt thì mỗi đợt dùng được và lùi lại được |

## Hệ quả

- Rủi ro lớn nhất là sót một chỗ còn so `ownerId` của lớp, hoặc một phản hồi cho người ngoài mang dữ liệu thành viên. Đợt 2 phải có test chạy hết bảng quyền với bốn vai trò; đợt 3 phải có test kiểm phản hồi cho người ngoài chỉ chứa các trường cho phép (AC-82).
- Mã lỗi `NOT_A_RECIPIENT` còn dùng cho bài đã đóng và bài giao bằng link cho người khác.
- Migration của từng đợt chỉ thêm cột và bảng có giá trị mặc định, nên API bản trước vẫn chạy được khi cần quay lại. Riêng việc gộp `GROUP` thành `CLASS` không lùi lại được; dữ liệu mất chỉ là tên gọi.
- `apps/api/src` có khung tệp cố định. Yêu cầu vào nhóm và Cộng đồng đặt trong mô-đun `classes`; bảng tin và báo cáo nhóm có thể cần tệp mới, hỏi chủ dự án khi tới đợt đó.
- `docs/backend/rest-api.md`, `apps/api/http/*.http`, test case và `@classail/contracts` sửa cùng PR của từng đợt.
