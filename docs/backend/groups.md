# Nhóm: khung API đợt 2 đến 4 (E19)

**Khung, API chưa có.** Tệp này chốt đường dẫn và kiểu dữ liệu trước để làm web và API song song (BRD v1.0 mục 7.12, ADR-0017). Kiểu ở `libs/shared/contracts/src/lib/groups.ts`; trường mới ở các kiểu có sẵn đều là tuỳ chọn cho tới khi API của đợt đó được merge. PR làm API chuyển các dòng của mình sang bảng ở [rest-api.md](rest-api.md) (test hợp đồng buộc mọi endpoint ghi ở đó phải chạy thật) và thêm request mẫu ở `apps/api/http`. Chuyển hết thì xoá tệp này.

## Endpoint mới

| Phương thức | Đường dẫn                                              | Quyền                | Việc                                                                                                 | Đợt; quy tắc      |
| ----------- | ------------------------------------------------------ | -------------------- | ---------------------------------------------------------------------------------------------------- | ----------------- |
| PUT         | `/classes/{classId}/members/{accountId}/role`          | Chủ nhóm             | Đặt hoặc thôi Admin (`SetClassMemberRoleRequest`), trả `ClassMemberView`                             | 2; RB-142, RB-125 |
| DELETE      | `/me/classes/{classId}`                                | Admin, Thành viên    | Rời nhóm, `204`                                                                                      | 2; RB-143         |
| GET         | `/public-classes`                                      | Mở                   | Nhóm trong Cộng đồng (`PublicClassSummary`), tìm `q`, lọc `privacy`, phân trang                      | 3; RB-145         |
| GET         | `/public-classes/{classId}`                            | Mở                   | Trang giới thiệu (`PublicClassDetail`)                                                               | 3; RB-145         |
| GET         | `/public-classes/{classId}/assignments`                | Mở                   | Bài của nhóm Công khai (`PublicClassAssignment`), phân trang                                         | 3; RB-145         |
| POST        | `/public-classes/{classId}/join`                       | Tài khoản thường     | Tham gia hoặc xin vào (`JoinClassRequest`), trả `JoinClassResponse`                                  | 3; RB-144         |
| DELETE      | `/public-classes/{classId}/join`                       | Tài khoản thường     | Huỷ yêu cầu đang chờ của mình, `204`                                                                 | 3; RB-144         |
| GET         | `/classes/{classId}/join-requests`                     | Chủ nhóm, Admin      | Yêu cầu đang chờ (`ClassJoinRequestView`), cũ nhất trước, phân trang                                 | 3; RB-144         |
| POST        | `/classes/{classId}/join-requests/{requestId}/approve` | Chủ nhóm, Admin      | Duyệt, trả `ClassMemberView`                                                                         | 3; RB-144         |
| POST        | `/classes/{classId}/join-requests/{requestId}/reject`  | Chủ nhóm, Admin      | Từ chối, `204`                                                                                       | 3; RB-144         |
| POST        | `/classes/{classId}/join-requests/approve-all`         | Chủ nhóm, Admin      | Duyệt cả trong hạn mức (`ApproveAllJoinRequestsResponse`)                                            | 3; RB-144, RB-125 |
| POST        | `/public-classes/{classId}/reports`                    | Đăng nhập            | Báo cáo nhóm (`ReportClassRequest`), trả `ClassReportReceipt`                                        | 3; RB-148         |
| GET         | `/platform-admin/class-report-queue`                   | Quản trị nền tảng    | Nhóm có báo cáo chưa xử lý, hoặc đang bị ẩn (`?hidden=true`), trả `ClassReportQueueItem`, phân trang | 3; RB-148         |
| GET         | `/platform-admin/classes/{classId}`                    | Quản trị nền tảng    | Giới thiệu nhóm, các báo cáo và quyết định đã có (`PlatformClassView`)                               | 3; RB-148         |
| GET         | `/platform-admin/classes/{classId}/posts`              | Quản trị nền tảng    | Bảng tin (`PublicClassPostView`), phân trang; có từ đợt 4                                            | 4; RB-148         |
| POST        | `/platform-admin/classes/{classId}/hide`               | Quản trị nền tảng    | Ẩn, body `PlatformDecisionRequest`; đóng các báo cáo đang chờ, trả `PlatformClassView`               | 3; RB-148         |
| POST        | `/platform-admin/classes/{classId}/unhide`             | Quản trị nền tảng    | Bỏ ẩn, trả `PlatformClassView`                                                                       | 3; RB-148         |
| POST        | `/platform-admin/classes/{classId}/reports/dismiss`    | Quản trị nền tảng    | Bỏ qua các báo cáo đang chờ, trả `PlatformClassView`                                                 | 3; RB-148         |
| GET         | `/classes/{classId}/posts`                             | Người trong nhóm     | Bảng tin (`ClassPostView`), mới nhất trước, phân trang                                               | 4; RB-147         |
| GET         | `/public-classes/{classId}/posts`                      | Mở                   | Bảng tin nhóm Công khai (`PublicClassPostView`), phân trang                                          | 4; RB-145, RB-147 |
| POST        | `/classes/{classId}/posts`                             | Chủ nhóm, Admin      | Viết thông báo (`SaveClassPostRequest`), trả `201` `ClassPostView`                                   | 4; RB-147         |
| PATCH       | `/classes/{classId}/posts/{postId}`                    | Người viết           | Sửa thông báo của mình                                                                               | 4; RB-147         |
| DELETE      | `/classes/{classId}/posts/{postId}`                    | Người viết, Chủ nhóm | Xoá thông báo, `204`                                                                                 | 4; RB-147         |

## Đổi ở endpoint có sẵn

- Đợt 2: `GET /classes` trả nhóm mình là Chủ nhóm hoặc Admin, phân biệt bằng `myRole`; `ClassSummary` thêm `openAssignmentCount`, và `features`, `readOnlyFeatures` theo gói của Chủ nhóm; `GET /classes/{classId}` thêm `adminCount`, `adminLimit`, `owner`; `ClassMemberView.role`; `MyClassView.staff`; `AssignmentSummary` thêm `assignedByName`, `canManage`; `GET /activities?classId=` trả hoạt động của cả nhóm kèm `assignedByName` (không có `classId` thì vẫn chỉ hoạt động của mình); báo cáo thêm `canManage`; `POST /live-sessions/{sessionId}/end` nhận cả Chủ nhóm với phiên do Admin mở, kể cả khi người đó đã rời nhóm (RB-143). Quyền từng thao tác theo bảng ở BRD mục 7.12.
- Đợt 3: `POST /classes` nhận thêm `description`, `privacy`; `PATCH /classes/{classId}` nhận thêm `description`, `privacy`, `listed`; `ClassSummary` thêm `privacy`, `pendingRequestCount`, `oldestPendingRequestAt`; `MyClassView` thêm `privacy`; `ClassDetail` thêm `description`, `listed`, `hiddenAt`, `hiddenReason` (hai trường cuối chỉ cho Chủ nhóm).
- Đợt 4: `POST /assignments` nhận `note`, là câu nhắn vào mục giao bài trên bảng tin. `ClassPostView.isMine` cho biết người gọi là người giao bài hay mở phiên: chỉ người mở phiên vào được màn điều khiển phòng.

## Quy tắc trả lời

- `POST …/join`: máy chủ xét loại nhóm lúc nhận, nên nhóm vừa đổi sang Riêng tư thì trả `PENDING` thay vì cho vào. Người từng bị loại khỏi nhóm Công khai cũng nhận `PENDING`. Đang là thành viên hay đang chờ mà gọi lại thì trả trạng thái hiện tại, không tạo trùng. Phải chờ duyệt mà vừa bị từ chối chưa đủ 24 giờ: `409 CLASS_JOIN_RETRY_LATER`; nhóm Công khai không xét mốc này, trừ người từng bị loại. Hết chỗ: `422 CLASS_FULL`. Lớp lưu trữ: `409 CLASS_ARCHIVED`.
- Nhóm Riêng tư trả cùng một lỗi `403 CLASS_PRIVATE` cho bài và bảng tin, dù có hay không có nội dung (RB-145).
- Nhóm đã lưu trữ, nhóm bị ẩn, nhóm Riêng tư chưa bật "Hiện trong Cộng đồng", nhóm có chủ hay chỗ chứa bị khoá không có trong `GET /public-classes`. Nhóm bị ẩn trả `404 CLASS_NOT_FOUND` ở mọi đường dẫn `/public-classes/{classId}` và `404 CLASS_CODE_INVALID` khi nhập mã. Nhóm Riêng tư chưa hiện trong Cộng đồng vẫn mở được bằng đường dẫn, để người có link xin vào.
- Phản hồi của `/public-classes` không bao giờ có PIN, câu hỏi, đáp án, tên thành viên, điểm hay email (AC-82). Dùng câu truy vấn riêng, không lấy phản hồi của thành viên rồi xoá bớt trường (ADR-0017 quyết định 5).
- Đặt Admin: quá số Admin của gói thì `422 PLAN_LIMIT_REACHED`; người chưa kích hoạt tài khoản thì `422 CLASS_MEMBER_NOT_ACTIVATED`; người gọi không phải Chủ nhóm thì `403 NOT_OWNER`.
- Nhóm bị ẩn không nhận người mới bằng cách nào (RB-148): duyệt một hay duyệt cả yêu cầu đang chờ, thêm một sinh viên, nhập danh sách đều trả `409 CLASS_HIDDEN`. Bật `listed` hoặc chuyển sang Công khai khi đang bị ẩn cũng vậy.
- Sửa, xoá thông báo của mình cần còn là Chủ nhóm hoặc Admin lúc gọi (bảng quyền ở BRD mục 7.12). Người đã thôi làm Admin, rời nhóm hay bị loại không sửa, xoá được thông báo cũ; `canEdit`, `canDelete` tính theo đúng điều kiện này.
- Lịch sử quyết định (`PlatformClassView.decisions`) đọc từ nhật ký thao tác (RB-69), không có bảng riêng: ẩn, bỏ ẩn và bỏ qua báo cáo đều phải ghi (thêm `class.public_hide`, `class.public_unhide`, `class.reports_dismiss` vào `AUDIT_ACTIONS`). Ẩn đóng mọi báo cáo đang chờ, nên hàng `?hidden=true` có `openReports` bằng 0.
- Báo cáo nhóm của mình: `403 CLASS_REPORT_OWN`; báo cáo lần hai: `409 CLASS_ALREADY_REPORTED`.
- Yêu cầu đã xử lý hoặc đã huỷ: `404 CLASS_JOIN_REQUEST_NOT_FOUND`. Mục bảng tin do hệ thống thêm không sửa, không xoá được: `404 CLASS_POST_NOT_FOUND`.
- Duyệt, từ chối, có người xin vào, bị ẩn và thông báo mới đều gửi thông báo trong ứng dụng, không gửi email.
