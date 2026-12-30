# Bài kiểm tra tự luận trên giấy

Đặc tả kỹ thuật cho phần tự luận của E13 (app giảng viên chấm bài giấy), theo BRD v0.9 BR-17, BR-TEA-15, RB-75 đến RB-82, DR-20 đến DR-22, NFR-14, NFR-15. Hợp đồng ở `libs/shared/contracts/src/lib/essay-exams.ts`; mô-đun API ở `apps/api/src/modules/essay-exams`; endpoint ở [rest-api.md](rest-api.md) mục Essay exams.

## 1. Luồng

1. Giảng viên tạo bài cho một lớp trên web: các câu, điểm tối đa, đáp án mẫu, rubric (F28).
2. In phiếu: một bộ phiếu trống hoặc mỗi sinh viên một bộ in sẵn họ tên, MSSV trong QR (F28).
3. Chốt đề (`DRAFT` → `COLLECTING`): từ đây không đổi số câu, nội dung câu, điểm tối đa, số dòng; rubric và đáp án mẫu vẫn sửa được (RB-75).
4. Chụp bài làm bằng app; máy chủ đọc QR, MSSV, gom trang theo sinh viên và cắt vùng trả lời từng câu (F28 đọc trang, F29 nhận ảnh).
5. AI chép chữ và gợi ý điểm từng tiêu chí kèm độ tin cậy; câu dưới ngưỡng thì "Cần chấm tay" (F29).
6. Giảng viên sửa, duyệt từng bài hoặc duyệt hàng loạt bài chắc chắn, rồi công bố vào bảng điểm lớp theo thang 10 (F30).

## 2. Phiếu (RB-76)

Bố cục bằng milimét trên A4 dọc, hàm `essaySheetGeometry()` và `essayLayout(answerLines)` ở contracts:

- Mốc góc, vùng QR, vùng tiêu đề, lưới tô MSSV 8 cột trùng phiếu trắc nghiệm (`paperSheetGeometry`) để dùng chung bộ đọc ảnh của F22.
- QR mỗi trang: `classail:essay:1:<examId>:<trang>[:<MSSV>]` (`essaySheetQrPayload`, `parseEssaySheetQr`).
- Vùng trả lời từ y = 130 đến 272 mm (`ESSAY_PAGE`). Mỗi câu một khung: dòng tiêu đề "Câu n (x điểm)" cao 8 mm rồi các dòng kẻ cách 8 mm (3 đến 16 dòng). Khung không tách qua hai trang; câu không đủ chỗ thì sang trang sau.
- Phần cắt gửi AI là `region.answer` (không có dòng tiêu đề, họ tên hay MSSV, RB-80).
- PDF vẽ bằng pdf-lib, font Baloo 2 (OFL) ở `apps/api/src/assets/fonts` nhúng nguyên (cắt font biến thiên làm mất nét chữ). Viền và chữ in xám để bộ đọc chỉ thấy mốc góc và mực của sinh viên.

## 3. Đọc trang (F28)

`SharpEssayPageReader.read(image, examId, regions)` (`essay-exams.page-reader.ts`):

- Dùng `SharpSheetRecognizer` của F22 để thu nhỏ ảnh, tìm bốn mốc góc (không thấy thì `ESSAY_PAGE_UNREADABLE`), đọc QR và đo ô tô.
- QR cho biết bài, trang, MSSV in sẵn; không có MSSV trong QR thì đọc lưới tô.
- Lý do chờ xem lại (RB-77): `QR_UNREADABLE`, `WRONG_EXAM`, `STUDENT_ID_UNREADABLE`, `LOW_CONFIDENCE`.
- Biết trang thì cắt vùng trả lời của các câu trên trang, nắn thẳng theo phép biến đổi phối cảnh, 8 điểm ảnh mỗi mm, JPEG.

Bộ thử: ảnh tổng hợp vẽ theo bố cục, xoay nghiêng, nền bàn (`essay-exams.page-reader.spec.ts`). Bộ ảnh chụp thật là việc của F31.

## 3b. Nhận ảnh trang và gợi ý điểm (F29)

`POST /essay-exams/{id}/pages` (`EssayExamsService.uploadPage`):

1. Chủ bài, bài `COLLECTING`; ảnh JPEG hoặc PNG tối đa 10 MB. Có `clientUploadId` đã nhận thì trả trang cũ; hai lần gửi song song thì lần thua xoá ảnh của mình.
2. Đọc trang (mục 3). Không thấy mốc góc thì `422 ESSAY_PAGE_UNREADABLE`, không lưu gì.
3. Chỉ gom khi MSSV đáng tin và đúng lớp: có MSSV (QR in sẵn tên, hoặc ô tô rõ, không `LOW_CONFIDENCE`), không phải trang của bài khác, MSSV có trong danh sách lớp, bài làm của MSSV chưa duyệt. Khi đó tìm hoặc tạo bài làm (`essay_scripts`, unique bài + MSSV) gắn tài khoản của sinh viên. Còn lại trang `NEEDS_REVIEW`, không tạo bài làm, không đụng ảnh của bài khác; lý do thêm `NOT_IN_ROSTER` (MSSV ngoài lớp) hoặc `SCRIPT_APPROVED` (bài đã duyệt). Có MSSV đúng lớp mà không đọc được QR (không biết số trang): trang gắn vào bài làm nhưng ở `NEEDS_REVIEW`.
4. Lưu ảnh trang và ảnh vùng trả lời từng câu vào kho riêng tư `paper-sheets` (RB-53); chụp lại trang thì thay ảnh vùng và xoá gợi ý cũ.
5. Đủ mọi trang in (`page_count`) thì bài làm sang `AI_PENDING` và vào hàng đợi.

Hàng đợi `EssayGradingQueue` (`essay-exams.grading.ts`), chạy nền trong tiến trình API, 2 bài cùng lúc:

- AI tắt cho bài hoặc chưa có `GEMINI_API_KEY`: mọi câu "Cần chấm tay" lý do `AI_DISABLED`, không gọi AI (NFR-14).
- Trước mỗi lần gọi: tổng chi phí của bài (`ESSAY_AI_BUDGET_EXAM_USD`, mặc định 5) hoặc của tháng (`ESSAY_AI_BUDGET_MONTH_USD`, mặc định 100, tính từ 00:00 ngày 1 giờ Việt Nam) chạm hạn mức thì dừng, câu còn lại chấm tay lý do `BUDGET` (RB-81). Chủ bài nhận một thông báo trong ứng dụng ("AI dừng gợi ý: <tên bài>"); mỗi bài báo tối đa một lần mỗi tháng (`essay_exams.ai_budget_notified_at`). Hạn mức kiểm tra trước từng lần gọi nên hai bài làm chạy song song có thể vượt hạn mức tối đa 2 lần gọi. Không có mã lỗi HTTP cho hạn mức vì việc gợi ý chạy nền.
- Gọi `EssayGrader.suggest` (Gemini, ADR-0007) với ảnh vùng trả lời, nội dung câu, đáp án mẫu, rubric (RB-80); ghi `ai_calls` mỗi lần, kể cả khi lỗi (mô hình, token, chi phí ước tính, mã lỗi, số lần gửi `attempts`: lỗi 429, 5xx, mạng thì thử lại tối đa 2 lần trong cùng một dòng nhật ký).
- Độ tin cậy dưới `ESSAY_LIMITS.confidenceThreshold` (0,7) (`LOW_CONFIDENCE`), chữ không đọc được (`ILLEGIBLE`), bị từ chối, bị cắt hay lỗi (`AI_ERROR`): câu `needs_manual` kèm `manual_reason` (RB-79). Web và app hiện lý do cạnh cờ "Cần chấm tay" (`manualLabel` ở `@classail/contracts`).
- Mọi gợi ý AI, cờ chấm tay, điểm giảng viên lưu và việc bỏ gợi ý hay điểm chốt đều thêm một dòng vào `essay_score_events` cùng giao dịch (RB-82, mục 3d).
- Đọc lại bài làm trước mỗi lần gọi: AI vừa bị tắt thì câu còn lại chấm tay, không gọi thêm (AC-28); rubric, đáp án mẫu hay ảnh vùng đổi trong lúc chờ AI thì bỏ gợi ý đó.
- Chỉ chuyển `NEEDS_REVIEW` khi mọi câu có ảnh đã có gợi ý hoặc cờ chấm tay. Xếp hàng lại một bài đang chấm thì bài được chấm thêm một lượt khi lượt hiện tại xong.
- Mỗi lúc một bài chỉ có một lượt chấm, kể cả khi hai bản API chạy cùng lúc lúc deploy: trước khi chấm, hàng đợi ghi mã lượt vào `essay_scripts.grading_lease` bằng một câu lệnh có điều kiện, không ghi được thì bỏ qua bài. Lượt có hạn 5 phút (`grading_lease_until`), gia hạn sau mỗi lần gọi AI. Rubric đổi, thêm trang hay đổi trạng thái thì lượt bị thu hồi: lượt cũ dừng ở lần gia hạn kế tiếp và chỉ ghi nhật ký chi phí. Đặt `ESSAY_AI_TIMEOUT_MS` trên 90 giây thì tăng hạn này theo.
- Khi khởi động và mỗi phút, API nhặt các bài `AI_PENDING` không còn lượt nào giữ. Bản API tắt giữa chừng thì bài được chấm tiếp sau khi lượt hết hạn, chậm nhất khoảng 6 phút.
- Sửa rubric hay đáp án mẫu khi `COLLECTING` (RB-75): câu đổi số tiêu chí hay điểm tiêu chí thì xoá điểm chốt của câu đó ở mọi bài làm, bài đã duyệt về `NEEDS_REVIEW` và bỏ điểm thang 10; chỉ đổi mô tả thì giữ điểm chốt. Sau đó xoá gợi ý của các câu chưa có điểm chốt, đưa bài về `AI_PENDING` và gợi ý lại.
- Không ghi chữ, ảnh hay danh tính sinh viên vào log. Gọi AI lỗi thì log máy chủ ghi câu, id bài làm, mã lỗi, mã HTTP Gemini trả (nếu có) và số lần gửi, ví dụ `API_ERROR, HTTP 503, 3 lần gửi`.

Cấu hình (`apps/api/.env`, Render): `GEMINI_API_KEY` (bí mật, chỉ máy chủ), `ESSAY_AI_MODEL` (mặc định `gemini-4-hydrogen`), `ESSAY_AI_THINKING` (mức suy nghĩ, bỏ trống theo mặc định của mô hình), `ESSAY_AI_BUDGET_EXAM_USD`, `ESSAY_AI_BUDGET_MONTH_USD`.

## 3c. Duyệt, công bố, trang chờ (F30)

- `GET /essay-exams/{id}/scripts`: bài làm theo MSSV; tên lấy từ tài khoản, chưa khớp tài khoản thì từ danh sách lớp; số trang khác nhau đã nhận; điểm thang 10 khi đã duyệt.
- `GET /essay-scripts/{id}`: mỗi câu một dòng (kể cả câu thiếu trang, khi đó "Cần chấm tay"): chữ AI chép, điểm AI gợi ý, độ tin cậy, lý do chấm tay (`manualReason`), điểm chốt, nhận xét, lịch sử điểm (`history`, cũ trước); URL ảnh vùng trả lời 10 phút (RB-53).
- `PATCH /essay-scripts/{id}` (`ReviewEssayScriptRequest`):
  - Điểm phải đủ mọi tiêu chí của câu, mỗi tiêu chí một lần, từ 0 đến điểm tiêu chí, bước 0,25; sai thì `422 ESSAY_SCORES_INVALID` kèm từng trường.
  - `approve: true`: câu chưa sửa nhận điểm AI gợi ý (và nhận xét AI); câu "Cần chấm tay" chưa có điểm chốt, hay điểm chốt không khớp rubric hiện tại, thì `422 ESSAY_SCORES_INVALID` (RB-79). Ghi người duyệt, thời điểm, `grade10 = tổng điểm / tổng điểm tối đa × 10` làm tròn hai chữ số; bản gợi ý và điểm chốt hiện hành nằm ở `essay_answers`; mọi bản cũ còn trong lịch sử điểm (mục 3d).
  - Bài làm đang `AI_PENDING` thì `409 ESSAY_SCRIPT_NOT_READY`; sửa điểm bài đã duyệt mà không duyệt lại thì bài về `NEEDS_REVIEW`.
- `POST /essay-exams/{id}/approve-confident`: duyệt các bài `NEEDS_REVIEW` mà mọi câu có gợi ý AI, không "Cần chấm tay", độ tin cậy từ 0,7; trả số bài đã duyệt và bỏ qua (RB-79).
- `GET /essay-exams/{id}/pages?status=NEEDS_REVIEW` và `PATCH /essay-pages/{id}` (RB-77): gán trang chờ cho một MSSV có trong danh sách lớp và số trang (từ 1 đến số trang in), máy chủ cắt vùng câu theo trang đã gán và xếp hàng gợi ý khi bài đủ trang; hoặc `reject: true` để bỏ trang (chụp nhầm, trang của bài khác). Trang đã khớp (`MATCHED`) cũng chuyển hay bỏ được khi gom nhầm sinh viên: máy chủ gỡ ảnh vùng và gợi ý của các câu trên trang khỏi bài làm cũ, bài cũ không còn trang và chưa có điểm chốt thì bị xoá, còn thiếu trang thì về `INCOMPLETE`. Bài làm đã duyệt không nhận thêm trang và không cho chuyển trang của nó đi (`409 ESSAY_SCRIPT_NOT_READY`); rời trạng thái đã duyệt thì điểm thang 10, người và lúc duyệt bị xoá cùng lúc.
- `POST /essay-exams/{id}/publish`: chưa có bài làm, còn bài chưa duyệt hoặc còn trang chờ thì `409 ESSAY_SCRIPTS_NEED_REVIEW` (thông báo nói rõ còn bao nhiêu). Công bố thì `PUBLISHED`, ghi `published_at`; bảng điểm lớp có cột `ESSAY_EXAM` (thang 10) từ bài làm đã duyệt có tài khoản (RB-60, RB-82). Sau công bố không sửa điểm.
- `GET /essay-exams/{id}/my-result`: sinh viên xem điểm từng câu, từng tiêu chí và nhận xét giảng viên đã duyệt; không có độ tin cậy, điểm AI gợi ý hay chữ AI chép (RB-78). Bài chưa công bố thì `404 ESSAY_EXAM_NOT_FOUND`.
- Xoá ảnh (RB-53): `EssayGradingQueue.purgeExpiredImages` chạy khi API khởi động và mỗi 6 giờ, xoá ảnh trang và ảnh vùng trả lời của bài đã công bố quá `ESSAY_LIMITS.imageRetentionDays` (30) ngày, ghi `essay_exams.images_purged_at`; điểm và nhận xét giữ nguyên. Sau đó URL ảnh trả `null`.

## 3d. Lịch sử điểm từng câu (RB-82)

Chủ dự án chốt ngày 22/11/2026: lưu mọi lần đổi điểm, không chỉ bản mới nhất. Bảng `essay_score_events` chỉ thêm dòng, không sửa; mất khi xoá bài làm (bài làm rỗng, chưa có điểm chốt) hoặc xoá bài.

| `kind`               | Khi nào                                                                                         | Cột có giá trị                                           |
| -------------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `AI_SUGGESTED`       | AI gợi ý xong một câu                                                                           | `scores`, `comment`, `confidence`, `reason` nếu chấm tay |
| `MANUAL_REQUIRED`    | Câu chuyển chấm tay không có gợi ý (AI tắt, hết hạn mức, AI lỗi)                                | `reason`                                                 |
| `LECTURER_SCORED`    | Giảng viên lưu hoặc duyệt với điểm hay nhận xét khác bản đang lưu; duyệt hàng loạt nhận điểm AI | `scores`, `comment`, `actor_id`, `at` = lúc lưu          |
| `SUGGESTION_CLEARED` | Gợi ý hay cờ chấm tay bị bỏ: chụp lại trang, chuyển hay bỏ trang, sửa rubric                    |                                                          |
| `FINAL_CLEARED`      | Điểm chốt bị bỏ vì rubric của câu đổi số tiêu chí hay điểm tiêu chí (RB-75)                     |                                                          |

`GET /essay-scripts/{id}` trả lịch sử trong `answers[].history` (`EssayScoreEventView`, tên giảng viên thay cho id); web hiện ở mục "Lịch sử điểm" dưới mỗi câu, app ở nút "Xem lịch sử điểm". Sinh viên không thấy lịch sử.

## 4. Dữ liệu (DR-20 đến DR-22)

| Bảng                 | Nội dung                                                                                                                                                                                            |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `essay_exams`        | Chủ bài, lớp, tên, trạng thái, bật tắt AI, số trang, mốc chốt đề, công bố và đã xoá ảnh                                                                                                             |
| `essay_questions`    | Thứ tự, nội dung, điểm tối đa (bước 0,25), đáp án mẫu, rubric (`[{ description, points }]`), số dòng                                                                                                |
| `essay_scripts`      | Bài làm của một sinh viên: MSSV, tài khoản khớp, trạng thái, điểm thang 10 đã duyệt, người và lúc duyệt                                                                                             |
| `essay_pages`        | Ảnh trang đã quét, trang số, QR, MSSV đọc được, trạng thái, lý do, `client_upload_id` chống gửi trùng                                                                                               |
| `essay_answers`      | Từng câu của bài làm: ảnh vùng cắt, chữ AI chép, điểm AI gợi ý, nhận xét, độ tin cậy, cờ và lý do chấm tay, điểm chốt                                                                               |
| `essay_score_events` | Lịch sử điểm từng câu (mục 3d)                                                                                                                                                                      |
| `ai_calls`           | Nhật ký gọi AI: bài, câu, mô hình, lượng dùng, chi phí ước tính, kết quả, số lần gửi; không có ảnh, chữ hay danh tính. Xoá bài thì giữ dòng (`exam_id` thành null) để tổng chi phí tháng không giảm |

## 5. Quy tắc đã cài ở F28

- Tạo bài: lớp tồn tại, chưa lưu trữ; người gọi là chủ lớp.
- Rubric: 1 đến 6 tiêu chí, điểm theo bước 0,25, tổng điểm tiêu chí bằng điểm tối đa của câu; sai thì `422 ESSAY_RUBRIC_INVALID` kèm từng trường.
- Sửa: `PUBLISHED` thì `409 ESSAY_EXAM_PUBLISHED`; `COLLECTING` chỉ đổi tên, bật tắt AI, rubric, đáp án mẫu, đổi phần khác thì `409 ESSAY_EXAM_LOCKED`.
- Xoá: chỉ bài nháp. Chốt đề gọi lại khi đã chốt thì trả bài như cũ.

## 6. Việc của từng feature

| Feature                             | Việc                                                                                                                                                                                                                                                                                                                                                                                                     |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F28 Mẫu phiếu và rubric (SCRUM-164) | Đã làm: hợp đồng, bố cục, migration, tạo sửa chốt bài, PDF, đọc trang và cắt vùng, màn soạn bài trên web                                                                                                                                                                                                                                                                                                 |
| F29 Chấm bằng AI (SCRUM-165)        | Đã làm: nhận ảnh trang, gom bài làm, lưu vùng cắt, hàng đợi gợi ý bằng Gemini (ADR-0007), nhật ký `ai_calls`, ngưỡng tin cậy, hạn mức chi phí, gợi ý lại khi rubric đổi. Còn: số đo trên bộ ảnh thật (cách đo ở `docs/testing/do-chinh-xac-nhan-dang.md`)                                                                                                                                                |
| F30 Duyệt và công bố (SCRUM-166)    | Đã làm: danh sách và chi tiết bài làm, sửa điểm, duyệt, duyệt hàng loạt, trang chờ, công bố, kết quả của sinh viên, xoá ảnh sau 30 ngày, màn duyệt trên web, chụp nhiều trang và duyệt trên app. Còn: truy vấn cột `ESSAY_EXAM` trong bảng điểm lớp (SCRUM-151). Đã sửa lỗi gom trang, trạng thái duyệt, rubric đổi, hàng đợi (SCRUM-181); đã thêm báo hạn mức, lý do chấm tay, lịch sử điểm (SCRUM-182) |
