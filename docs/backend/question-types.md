# Dạng câu hỏi

Đặc tả kỹ thuật cho E11 (dạng câu hỏi mới), theo BRD v0.7 RB-02, RB-02a đến RB-02h, RB-17a. Hợp đồng nằm ở `libs/shared/contracts/src/lib/question-types.ts`; đổi lưu xuống và đọc lên nằm ở `apps/api/src/common/questions.ts`.

## 1. Tám dạng

| `type`            | Người làm thấy                     | Đáp án                      | Câu trả lời (`AnswerValue`)                   | Chấm                                 |
| ----------------- | ---------------------------------- | --------------------------- | --------------------------------------------- | ------------------------------------ |
| `SINGLE_CHOICE`   | 4 lựa chọn                         | `correctIndex`              | `{ choice }`                                  | Đúng khi chọn đúng ô                 |
| `MULTIPLE_CHOICE` | 4 lựa chọn                         | `correctIndexes` (≥ 1)      | `{ choices }`                                 | Chọn đủ, không thừa; không điểm phần |
| `TRUE_FALSE`      | Đúng, Sai                          | `correct`                   | `{ choice }`: 0 là Đúng, 1 là Sai             | Đúng khi chọn đúng ô                 |
| `FILL_IN`         | Ô nhập (bàn phím số nếu `numeric`) | `acceptedAnswers` + cách so | `{ text }`                                    | Khớp một đáp án sau khi chuẩn hoá    |
| `ORDERING`        | Các mục đã trộn                    | Thứ tự nhập là thứ tự đúng  | `{ order }`: vị trí trên màn hình             | Đúng toàn bộ thứ tự                  |
| `MATCHING`        | Vế trái, vế phải đã trộn           | Mỗi dòng là một cặp đúng    | `{ matches }`: vị trí vế phải cho mỗi vế trái | Đúng mọi cặp                         |
| `POLL`            | 2 đến 6 lựa chọn                   | Không có                    | `{ choice }`                                  | Không chấm                           |
| `OPEN_ENDED`      | Ô nhập dài                         | Không có                    | `{ text }`                                    | Không chấm                           |

Giới hạn số lựa chọn, số mục, độ dài: `QUESTION_LIMITS` ở contracts. Đây là mặc định đề xuất, BRD v0.7 ghi [Cần chốt]; đổi một chỗ là web và API cùng đổi.

Câu không có `type` là `SINGLE_CHOICE`. Nhờ vậy câu cũ trong database, bản chụp cũ trong `assignments.questions`, `live_sessions.questions` và mọi response cũ vẫn đọc được mà không cần chuyển dữ liệu.

## 2. Lưu trong bảng `questions`

Migration `20261121120000_question_types_and_paper_exams` thêm hai cột, không đổi dữ liệu có sẵn:

| Cột             | Nội dung                                                                                                                                                                                                                                                             |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`          | `QuestionType`, mặc định `SINGLE_CHOICE`                                                                                                                                                                                                                             |
| `options`       | Lựa chọn (một đáp án, nhiều đáp án, khảo sát), các mục theo thứ tự đúng (sắp xếp), vế trái (ghép cặp); rỗng với dạng khác                                                                                                                                            |
| `correct_index` | Chỉ `SINGLE_CHOICE`; null khi còn nháp                                                                                                                                                                                                                               |
| `details`       | Phần còn lại của dạng, **có đáp án**: `{ correctIndexes }`, `{ correct }`, `{ acceptedAnswers, caseSensitive, ignoreDiacritics, ignoreWhitespace, numeric }`, `{}` (sắp xếp), `{ rights }` (ghép cặp), `{ maxLength }` (trả lời mở); null với một đáp án và khảo sát |

Cột `explanation` (migration `20261202170000_question_explanation`, BRD v1.0 RB-103): giải thích đáp án tuỳ chọn cho mọi dạng, tối đa 1000 ký tự (`QUESTION_EXPLANATION_MAX_LENGTH`), null khi không có. Hợp đồng: `explanation?: string | null` trên `AnyQuestionInput` và `AnyQuestionSnapshot` (kiểu `QuestionExplanation`); `AnyQuestionForPlayer` không bao giờ có trường này. Chụp vào bản chụp khi mở hoạt động; người học chỉ nhận sau khi công bố (RB-16).

Cột `media` (migration `20261230150000_question_images`, BRD v1.0 RB-155, DR-42): ảnh của câu và của từng lựa chọn, `{ image?: { imageId, alt }, optionImages?: [{ imageId, alt } | null, …] }`, null khi không có ảnh. `optionImages` đủ 4 phần tử, chỉ ở `SINGLE_CHOICE`, `MULTIPLE_CHOICE`. `imageId` trỏ tới bảng `question_images` (quiz gốc, đường dẫn tệp, kích thước, `last_used_at`); URL ký không bao giờ được lưu. Bảng này gắn với quiz gốc, kể cả ảnh tải lúc soạn bản sửa; xoá quiz thì `quiz_id` về null. Quiz nhân bản có dòng riêng dùng chung đường dẫn tệp.

Không đọc ghi `details`, `media` trực tiếp: dùng `toQuestionData` (nội dung soạn → hàng), `toQuestionInput` (hàng → nội dung soạn), `toQuestionSnapshot` (hàng → bản chụp), `toQuestionForPlayer` (bản chụp → câu gửi người làm), `mediaOf` (ảnh của hàng hay bản chụp) ở `apps/api/src/common/questions.ts`.

Câu trả lời: `attempt_answers` và `live_answers` thêm cột `response` (`AnswerValue`). Dạng chọn một (`SINGLE_CHOICE`, `TRUE_FALSE`, `POLL`) vẫn ghi `choice` như cũ, `response` null; dạng khác ghi `response`, `choice` null. `live_answers.correct` null với dạng không chấm.

## 3. Bản chụp và thứ tự trộn

`toQuestionSnapshot` chạy khi mở hoạt động (RB-04). Sắp xếp và ghép cặp trộn một lần ở đây và lưu vào bản chụp (`displayOrder`, `rightOrder`), nên mọi người cùng hoạt động thấy cùng thứ tự và máy chủ chấm lại được bất cứ lúc nào (RB-17a). `SINGLE_CHOICE` giữ đúng dạng `QuestionSnapshot` cũ, không thêm `type`.

Câu gửi người làm (`AnyQuestionForPlayer`) không có đáp án và không có thứ tự gốc (RB-16). Test `câu gửi người làm không có đáp án ở mọi dạng` ở `common/questions.spec.ts` kiểm tra việc này.

Ảnh chép vào bản chụp ở `image`, `optionImages` (chỉ `imageId`, `alt`), nên đổi ảnh ở quiz không đổi hoạt động đã mở (RB-157); câu không có ảnh giữ dạng cũ. `toQuestionInput` và `toQuestionForPlayer` không trả ảnh: service lấy URL một lượt bằng `QuestionImagesService.resolve(questionImageIds(câu))`, rồi mapper ghép `toPlayerMedia` (người làm, kết quả, báo cáo; không có `imageId`) hoặc `toOwnerMedia` (chủ quiz, quản trị nền tảng). Thêm bảng mới giữ bản chụp câu hỏi thì thêm vào `SNAPSHOT_TABLES` của việc dọn ảnh (`question-images.prisma-repository.ts`), không thì ảnh của hoạt động đó bị dọn.

## 4. Chấm

`gradeAnswer(snapshot, answer)` ở contracts trả `CORRECT`, `WRONG`, `BLANK` hoặc `UNGRADED`. Web (tự chơi, dữ liệu mẫu) và API dùng chung hàm này nên chấm giống nhau. Câu trả lời sai định dạng (sai khoá, chỉ số ngoài khoảng, `choices` không phải mảng, `text` không phải chuỗi…) tính `WRONG`, không bao giờ ném lỗi, để một dòng hỏng trong database không làm kết quả hay báo cáo trả 500. Trước khi lưu, API kiểm tra cấu trúc bằng `validateAnswerValue(snapshot, value, { partial })` ở contracts: live (`partial` false) đòi trả lời trọn vẹn; bài tự làm (`partial: true`) nhận câu trả lời dở dang (`choices` rỗng, `text` rỗng, `matches` còn `null`) vì lưu dần (RB-13); sai cấu trúc trả `400 VALIDATION_FAILED`.

Điền đáp án chuẩn hoá bằng `normalizeFillIn`: gộp khoảng trắng và bỏ ở hai đầu (hoặc bỏ hết nếu `ignoreWhitespace`), đổi chữ thường nếu không phân biệt hoa thường, bỏ dấu và đổi đ thành d nếu `ignoreDiacritics`. `numeric` so theo giá trị bằng `parseNumericAnswer` ("0,5" khớp "0.50").

Tổng điểm, số câu và độ chính xác chỉ tính câu chấm được (`isGradedType`, RB-17a). `correctAnswerOf` trả đáp án đúng theo vị trí trên màn hình để hiện sau khi công bố (RB-16).

## 5. Việc của từng feature

Hợp đồng request, response đã có đủ trường mới (tùy chọn) để code cũ chạy như trước. Mỗi feature chuyển phần của mình sang dạng mới:

| Feature                                   | Việc                                                                                                                                                                                                                                                                                                             |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F18 Soạn và nhập file (SCRUM-153)         | `SaveQuizRequest.questions` và `QuizDetail.questions` dùng `AnyQuestionInput`; kiểm tra hợp lệ theo RB-02a đến RB-02h (`QuizIssue.field` thêm tên trường của dạng); lưu bằng `toQuestionData`, đọc bằng `toQuestionInput`; nhập file nhận cột dạng câu; editor trên web                                          |
| F19 Live (SCRUM-154)                      | Chụp bằng `toQuestionSnapshot`; câu gửi người chơi bằng `toQuestionForPlayer`; nhận `LiveAnswerRequest.response`; chấm bằng `gradeAnswer`, ghi `correct` null và `points` 0 với dạng không chấm; màn host và người chơi cho từng dạng                                                                            |
| F20 Bài tự làm, chấm, báo cáo (SCRUM-155) | Như F19 cho bài tự làm (`SaveAnswerRequest.response`); `Scorer` chấm bằng `gradeAnswer` và bỏ câu không chấm khỏi tổng (RB-17a); `AttemptResult.items`, `QuestionStat` cho từng dạng (khảo sát: tỷ lệ chọn; trả lời mở: danh sách câu trả lời)                                                                   |
| Quiz công khai (tự chơi)                  | API xong ở SCRUM-283: `PublicQuizDetail.questions` dùng `toQuestionForPlayer` trên bản chụp trộn cố định theo id câu (`toPracticeSnapshot`), `PracticeAnswerRequest` nhận `response`, chấm bằng `gradeAnswer`, trả `grade`, `correctAnswer`. Màn tự chơi trên web mới cho chọn ở câu chọn một, Đúng/Sai, thăm dò |

Thứ tự gợi ý: F18 trước (có câu dạng mới trong database), F19 và F20 làm song song sau khi F18 lưu được câu.

## 6. Nhập câu hỏi từ file

F9 (BR-TEA-14, RB-61) đọc file ở API (`QuestionImportParser`, `apps/api/src/modules/quizzes/quiz-import.parser.ts`). Tối đa 2 MB và 100 câu mỗi lần (`QUESTION_IMPORT_LIMITS.maxQuestions` bằng `QUIZ_MAX_QUESTIONS`, vì mỗi lần nhập chỉ ghi vào một quiz); có dòng lỗi thì không nhập câu nào, kể cả không để lại quiz rỗng khi nhập thành quiz mới. Tổng số câu sau khi nhập vẫn không vượt 100 câu của một quiz (RB-01): file nhiều hơn 100 câu báo lỗi ở bước xem trước.

- **JSON:** mảng `AnyQuestionInput`, giống body của `PUT /quizzes/{id}`.
- **CSV (UTF-8) và Excel (trang tính đầu):** dòng đầu là tiêu đề, đúng tên cột ở `QUESTION_IMPORT_COLUMNS`.
- **Giải thích đáp án (RB-103):** nhập, xuất giải thích qua tệp làm sau; tệp mẫu và `QUESTION_IMPORT_COLUMNS` chưa có cột giải thích.
- **Ảnh (RB-155):** tệp nhập, xuất không kèm ảnh; `image`, `optionImages` trong tệp JSON bị bỏ qua. Nhập nối vào quiz đang có ảnh thì ảnh của các câu cũ giữ nguyên.

| Cột                     | Nội dung                                                                                                                                                          |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`                  | Một trong tám dạng ở mục 1; bỏ trống là `SINGLE_CHOICE`                                                                                                           |
| `text`                  | Nội dung câu                                                                                                                                                      |
| `option1` đến `option6` | Lựa chọn; `ORDERING` là các mục theo thứ tự đúng; `MATCHING` là `vế trái \| vế phải`; `TRUE_FALSE`, `FILL_IN`, `OPEN_ENDED` để trống                              |
| `answer`                | `SINGLE_CHOICE`: `B` hoặc `2`; `MULTIPLE_CHOICE`: `A,C`; `TRUE_FALSE`: `Đúng` hoặc `Sai`; `FILL_IN`: các đáp án chấp nhận cách nhau bằng `\|`; dạng khác để trống |

Ví dụ CSV:

```csv
type,text,option1,option2,option3,option4,option5,option6,answer
SINGLE_CHOICE,Độ phức tạp tìm kiếm trên cây AVL?,O(1),O(log n),O(n),O(n log n),,,B
MULTIPLE_CHOICE,Cấu trúc nào là tuyến tính?,Mảng,Cây,Danh sách liên kết,Đồ thị,,,"A,C"
TRUE_FALSE,Ngăn xếp hoạt động theo LIFO,,,,,,,Đúng
FILL_IN,Mã môn Cấu trúc dữ liệu ở HCMUS là?,,,,,,,CSC10004
```

Cách so của `FILL_IN` khi nhập từ file dùng mặc định (không phân biệt hoa thường, không bỏ dấu); giảng viên chỉnh sau trên trang soạn quiz.
