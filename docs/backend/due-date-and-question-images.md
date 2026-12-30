# Hạn nộp của bài giao: khung API

**Khung, API chưa có (SCRUM-179).** Tệp này chốt đường dẫn, kiểu dữ liệu và quy tắc trước để làm web và API song song (BRD v1.0 BR-51, RB-153, RB-154, AC-88, AC-89). Kiểu ở `libs/shared/contracts/src/lib/assignments.ts`; mọi trường mới đều là tuỳ chọn cho tới khi API được merge. PR làm API chuyển nội dung sang [rest-api.md](rest-api.md) (test hợp đồng buộc mọi endpoint ghi ở đó phải chạy thật), thêm request mẫu ở `apps/api/http` rồi xoá tệp này.

Phần ảnh trong câu hỏi đã có API (SCRUM-178) và chuyển sang [rest-api.md](rest-api.md) mục Quizzes, đoạn "Ảnh câu hỏi"; cách lưu ở [question-types.md](question-types.md) mục 2 và 3. Tên tệp này giữ nguyên vì contracts còn dẫn tới.

Web dựa vào hai dấu hiệu để biết API đã có hay chưa:

- Thiếu `dueAt` trong phản hồi nghĩa là máy chủ chưa có hạn nộp; `null` là bài không đặt hạn. API có hạn nộp thì phải luôn trả `dueAt`.
- Máy chủ chưa nhận trường mới trả `400 VALIDATION_FAILED` với `field` là `dueAt`. Web báo "Tính năng đang được phát triển" và giữ nguyên những gì đang nhập, không tự bỏ hạn rồi gửi lại.

## Hạn nộp

Không có endpoint mới.

| Phương thức | Đường dẫn                                           | Đổi gì                                                                                                                                                                    |
| ----------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST        | `/assignments`                                      | Nhận `dueAt` (ISO 8601 UTC, `null` hoặc bỏ trống là không hạn)                                                                                                            |
| PATCH       | `/assignments/{assignmentId}`                       | Nhận `dueAt`: giá trị mới, hoặc `null` để bỏ hạn. Bài đang đóng mà không gửi kèm `status: "OPEN"` thì `409 ASSIGNMENT_CLOSED`. Mở lại không gửi `dueAt` thì hạn về `null` |
| GET         | `/assignments`, `/assignments/{assignmentId}`       | Trả `dueAt`, `closedByDue`                                                                                                                                                |
| GET         | `/activities`                                       | Bài giao trả `dueAt`, `closedByDue`; phiên live không có hai trường này                                                                                                   |
| GET         | `/me/assignments`, `/me/assignments/{assignmentId}` | Trả `dueAt`, `closedByDue`, `closedAt`                                                                                                                                    |
| GET         | `/attempts/{attemptId}`                             | Trả `dueAt`; `deadlineAt` là mốc tới trước giữa `startedAt + timeLimitMinutes` và `dueAt`                                                                                 |
| GET         | Bảng tin nhóm ([groups.md](groups.md))              | `ClassPostAssignment` có `dueAt`, `closedByDue`                                                                                                                           |

Quy tắc:

- `dueAt` sớm hơn giờ máy chủ cộng `ASSIGNMENT_DUE_MIN_LEAD_MINUTES` (5) phút: `422 ASSIGNMENT_DUE_TOO_SOON`, không giao, không sửa gì. Kiểm lúc giao, sửa và mở lại; `PATCH` gửi đúng hạn đang có thì coi như không đổi và không kiểm.
- Đổi hay bỏ hạn thì tính lại `deadlineAt` của mọi lượt `IN_PROGRESS` trong cùng transaction.
- Tới hạn, bài đóng như `POST /assignments/{assignmentId}/close`: chốt lượt đang làm (`AUTO_CLOSED`, `closeReason: "DUE_DATE"`), công bố kết quả, báo người học, `closedAt` bằng `dueAt`, `closedByDue: true`. Mở lại thì `closedByDue` về `false`.
- Lượt hết giới hạn thời gian trước hạn nộp vẫn là `TIME_UP`. Hai mốc trùng nhau thì ghi `DUE_DATE`.
- Việc đóng do máy chủ tự chạy theo lịch, không chờ yêu cầu chạm tới như giới hạn thời gian (RB-109). Nhưng API có thể ngủ hay chạy nhiều bản, nên thêm hai lớp: mọi yêu cầu chạm tới bài đã quá hạn thì đóng ngay trước khi trả lời; và đóng phải là cập nhật có điều kiện (`WHERE status = 'OPEN' AND due_at <= now()`) để hai bản cùng chạy chỉ một bản công bố và gửi thông báo.
- Từ đúng `dueAt`: `POST /assignments/{assignmentId}/attempts`, `PUT /attempts/{attemptId}/answers/{questionIndex}` và nộp bài trả `409 ASSIGNMENT_CLOSED`.
- Nhắc trước hạn: một thông báo trong ứng dụng cho người được giao chưa nộp, khi còn 24 giờ. Khoảng cách từ lúc đặt hạn tới hạn dưới 24 giờ thì không gửi; đổi hạn thì tính lại, mỗi người mỗi hạn một lần. Không gửi email.
- Schema: `assignments.due_at`, `assignments.closed_by_due`, giá trị `DUE_DATE` của enum `AttemptCloseReason`, chỉ mục một phần trên `due_at` cho bài đang mở.
- Nhật ký: đặt và đổi hạn ghi trong `assignment.update`, mở lại ghi trong `assignment.reopen`; bài tự đóng ghi như đóng bài nhưng không có người thực hiện.
