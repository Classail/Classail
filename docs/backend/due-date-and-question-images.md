# Hạn nộp và ảnh trong câu hỏi: khung API

**Khung, API chưa có.** Tệp này chốt đường dẫn, kiểu dữ liệu và quy tắc trước để làm web và API song song (BRD v1.0 BR-51, BR-52, RB-153 đến RB-157, AC-88 đến AC-91). Kiểu ở `libs/shared/contracts/src/lib/assignments.ts` và `question-types.ts`; mọi trường mới đều là tuỳ chọn cho tới khi API được merge. PR làm API chuyển phần của mình sang [rest-api.md](rest-api.md) (test hợp đồng buộc mọi endpoint ghi ở đó phải chạy thật) và thêm request mẫu ở `apps/api/http`. Chuyển hết thì xoá tệp này.

Web dựa vào hai dấu hiệu để biết API đã có hay chưa:

- Thiếu `dueAt` trong phản hồi nghĩa là máy chủ chưa có hạn nộp; `null` là bài không đặt hạn. API có hạn nộp thì phải luôn trả `dueAt`.
- Máy chủ chưa nhận trường mới trả `400 VALIDATION_FAILED` với `field` là tên trường đó (`dueAt`, `questions[0].image`); chưa có đường dẫn tải ảnh thì trả `404`. Web báo "Tính năng đang được phát triển" và giữ nguyên những gì đang nhập, không tự bỏ hạn hay ảnh rồi gửi lại.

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

## Ảnh trong câu hỏi

| Phương thức | Đường dẫn                  | Quyền      | Việc                                                                                                | Quy tắc |
| ----------- | -------------------------- | ---------- | --------------------------------------------------------------------------------------------------- | ------- |
| POST        | `/quizzes/{quizId}/images` | Chủ sở hữu | Tải một ảnh (`multipart/form-data`, trường `file`), trả `201 QuestionImageOwnerView` với `alt` rỗng | RB-155  |

Đổi ở endpoint có sẵn:

- `PUT /quizzes/{quizId}`: mỗi câu nhận `image` và `optionImages` (`QuestionDraft`, chỉ `imageId` và `alt`). `optionImages` có đúng 4 phần tử, chỉ ở `SINGLE_CHOICE` và `MULTIPLE_CHOICE`; dạng khác gửi thì `400 VALIDATION_FAILED`. `alt` dài quá `QUESTION_IMAGE_ALT_MAX_LENGTH` cũng vậy. `imageId` không phải ảnh của quiz này, của quiz gốc hay bản sửa của nó: `422 QUESTION_IMAGE_NOT_FOUND`.
- `POST /quizzes/{quizId}/duplicate`: tạo bản ghi ảnh mới thuộc quiz mới, dùng chung tệp với bản gốc, và đổi `imageId` trong câu theo bản ghi mới. Nhờ vậy lưu bản nhân bản không bị từ chối vì ảnh của quiz khác.
- `GET /platform-admin/quizzes/{quizId}`: trả ảnh như `QuizDetail`, để quản trị nền tảng xét được ảnh bị báo cáo.
- `GET /quizzes/{quizId}` và mọi thao tác trả `QuizDetail`: mỗi câu có ảnh trả `QuestionImageOwnerView` với URL ký mới.
- Điều kiện xuất bản (`GET …/validation`, `POST …/publish`): lựa chọn có ảnh được để trống chữ; lựa chọn không có ảnh vẫn phải có chữ. Thiếu mô tả ảnh không phải lỗi.
- Câu gửi cho người làm có `image`, `optionImages` (`QuestionMediaView`): `GET /attempts/{attemptId}`, `GET /public-quizzes/{quiz}`, `GET /live-sessions/{id}` và `…/participants/me`.
- Kết quả và báo cáo có cùng hai trường: `AttemptResult.items`, `LiveParticipantResult.items`, `QuestionStat`. Lựa chọn chỉ có ảnh thì `options[i]` là chuỗi rỗng, web gọi theo chữ cái A đến D.

Quy tắc:

- Tệp: JPEG, PNG, WebP tối đa 2 MB (`QUESTION_IMAGE_MAX_BYTES`, `QUESTION_IMAGE_MIME_TYPES`); sai thì `422 QUESTION_IMAGE_INVALID`. Kho ảnh lỗi thì `503 FILE_STORAGE_UNAVAILABLE`. Xử lý như ảnh bìa: xoay theo EXIF, cạnh dài tối đa 1600 điểm ảnh, nén WebP, bỏ metadata; dùng lại phần xử lý ảnh đang có của ảnh bìa.
- Lưu ở bucket riêng tư `question-images`, đường dẫn `<uuid>.webp`. Đường dẫn và URL không chứa id quiz, tên tệp gốc, số câu hay vị trí lựa chọn (RB-157). Phản hồi cho người làm không có `imageId`.
- Bảng ảnh: id, quiz, đường dẫn, kích thước, thời điểm tải. Câu hỏi và bản chụp chỉ giữ `imageId` và `alt`.
- Tải lên chưa làm đổi quiz: ảnh thuộc về câu khi `PUT /quizzes/{quizId}` lưu nó, nên tải ảnh không đổi `version`. Quiz đã xuất bản thì phải sửa trên bản sửa (`409` như lưu nội dung).
- Tệp chỉ bị xoá khi không câu hỏi, bản sửa, bản ghi ảnh của quiz nhân bản hay bản chụp hoạt động nào còn dùng; ảnh tải lên mà không được lưu vào câu nào thì dọn sau 24 giờ.
- URL ký hết hạn thì web gọi lại endpoint đã trả câu đó. Thời hạn ký nên dài hơn một phiên live (ít nhất 2 giờ) để ảnh không hỏng giữa phòng.
- Live 120 người cùng tải một ảnh: ký một URL cho mỗi ảnh mỗi câu rồi dùng chung trong phòng, không ký riêng từng người.
- Kiểm duyệt (RB-99) chỉ gửi chữ, không gửi ảnh.
