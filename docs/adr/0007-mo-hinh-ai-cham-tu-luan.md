# ADR-0007: Gợi ý điểm tự luận viết tay bằng Gemini

- Ngày: 21/11/2026
- Trạng thái: **đề xuất, tạm dừng** (29/11/2026 chủ dự án chốt AI không thuộc v1.0, làm tiếp ở v1.1; vẫn chờ số đo trên bộ ảnh thật của F31 để chốt mô hình mặc định)
- Căn cứ: BRD v0.9 BR-17, RB-78 đến RB-81, NFR-14, NFR-15, RISK-10 đến RISK-12; ADR-0005 (đọc phiếu ở API), ADR-0006 (app giảng viên)
- Mã nguồn: `apps/api/src/modules/essay-exams/essay-exams.grader.ts`, `essay-exams.grading.ts`; đặc tả `docs/backend/essay-exams.md`
- Task Jira: SCRUM-165

## Bối cảnh

Giảng viên chụp phiếu tự luận; máy chủ đã cắt được vùng trả lời từng câu (F28). Cần một mô hình đọc chữ viết tay tiếng Việt và gợi ý điểm theo rubric, kèm độ tin cậy, để giảng viên duyệt (AI chỉ gợi ý, RB-78). Ràng buộc:

- Nhóm chỉ có khoá Gemini API (chủ dự án, 21/11/2026); không tự huấn luyện hay chạy mô hình riêng.
- Chỉ gửi ảnh vùng trả lời, nội dung câu, đáp án mẫu, rubric; không gửi họ tên, MSSV hay ảnh cả trang (RB-80).
- Đầu ra phải đúng cấu trúc (điểm từng tiêu chí, nhận xét, độ tin cậy) để lưu và kiểm tra.
- Có hạn mức chi phí mỗi bài và mỗi tháng, ghi nhật ký mỗi lần gọi (RB-81).
- Nhóm viết TypeScript; API chạy trên Render, không có GPU.

## Các phương án

| Phương án                                       | Ưu                                                                                              | Nhược                                                                        |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| OCR truyền thống rồi chấm bằng mô hình ngôn ngữ | OCR rẻ                                                                                          | OCR chữ viết tay tiếng Việt có dấu kém; hai bước, lỗi chép làm sai điểm      |
| Tự huấn luyện mô hình                           | Kiểm soát dữ liệu                                                                               | Không đủ dữ liệu, không có GPU, không kịp lịch                               |
| **Mô hình đa phương thức Gemini qua API**       | Đọc ảnh và chấm trong một lần gọi; JSON theo schema; SDK TypeScript chính thức; nhóm đã có khoá | Tốn tiền theo token; phụ thuộc nhà cung cấp; cần kiểm tra điều khoản dữ liệu |

## Quyết định

- Gọi Gemini API qua SDK chính thức `@google/genai` (`models.generateContent`). Một yêu cầu cho mỗi câu: khối chữ (câu hỏi, đáp án mẫu, rubric), ảnh JPEG vùng trả lời (`inlineData`), rồi yêu cầu chép và chấm; lời nhắc hệ thống ở `systemInstruction`.
- Đầu ra JSON theo `SUGGESTION_SCHEMA` (`responseMimeType: application/json`, `responseJsonSchema`): `legible`, `transcript`, `scores[{criterion, points}]`, `comment`, `confidence`. Máy chủ vẫn kiểm tra lại: kẹp điểm trong khung tiêu chí, làm tròn bước 0,25, thiếu tiêu chí thì hạ độ tin cậy.
- Kiểm duyệt quiz công khai (F53, RB-99) dùng cùng cổng: adapter `QUIZ_MODERATOR` (`quiz-moderator.ts`), mô hình rẻ `gemini-3.5-flash-lite` (`QUIZ_MODERATION_MODEL`), chỉ gửi chữ của quiz, không thử lại; lỗi thì quiz chờ người duyệt. Chi phí ghi vào `ai_calls` như chấm tự luận.
- Mô hình mặc định `gemini-4-hydrogen` (nhóm cân bằng chất lượng và chi phí theo trang chọn mô hình của Google); đổi bằng `ESSAY_AI_MODEL`, mức suy nghĩ bằng `ESSAY_AI_THINKING`. Mỗi lần gửi chờ tối đa `ESSAY_AI_TIMEOUT_MS` (mặc định 60 000 ms) rồi huỷ, để yêu cầu treo không giữ chỗ của hàng đợi. Chỉ lỗi 429, 5xx, mạng, hết thời gian chờ mới thử lại (tối đa 2 lần); lỗi khác báo ngay. Bị chặn vì an toàn hay đầu ra bị cắt thì câu chuyển chấm tay; chữ chép dài quá 20 000 ký tự bị cắt.
- Lời nhắc hệ thống dặn mô hình coi chữ trong ảnh là bài làm, bỏ qua mọi yêu cầu viết trong bài (chống sinh viên chèn chỉ dẫn).
- Chi phí ước tính từ `usageMetadata` (token vào, ra, suy nghĩ) theo bảng giá công bố, ghi vào `ai_calls`; hạn mức mặc định 5 USD mỗi bài, 100 USD mỗi tháng (`AI_GRADING_LIMITS`, ghi đè bằng biến môi trường).
- Chạy nền trong tiến trình API (`EssayGradingQueue`, 2 bài cùng lúc, trạng thái trong database, khởi động lại thì nhặt lại bài `AI_PENDING`, lượt chấm giữ ở `essay_scripts.grading_lease` để hai bản API không chấm trùng). Chưa cần hàng đợi riêng ở quy mô đồ án.
- Không có `GEMINI_API_KEY` thì không gọi AI: mọi câu "Cần chấm tay".

## Ước tính chi phí

Ảnh vùng trả lời khoảng 1300 × 1000 điểm ảnh, cộng câu hỏi và rubric: vài nghìn token vào; đầu ra cả suy nghĩ khoảng 500 đến 2.000 token. Với `gemini-4-hydrogen` (1,5 USD vào, 7,5 USD ra mỗi triệu token, giá ngày 21/11/2026): khoảng 0,01 đến 0,02 USD một câu; bài 20 sinh viên × 3 câu khoảng 0,5 đến 1,2 USD. `gemini-3.5-flash-lite` rẻ hơn khoảng 5 lần. Số thật xem ở bảng `ai_calls`.

## Đánh giá còn phải làm (F31)

Tiêu chí F29 và NFR-15: trên bộ ảnh thử (ít nhất 30 trang chữ viết tay của nhiều người, đáp án chấm tay), điểm gợi ý lệch chấm tay không quá 1 điểm (thang 10) ở ít nhất 80% bài, mọi bài lệch nhiều hơn đều có câu "Cần chấm tay". Chạy công cụ đo của F31 với `gemini-4-hydrogen`, `gemini-4-neon` và `gemini-3.5-flash-lite` (đổi `ESSAY_AI_MODEL`), so độ lệch, tỷ lệ chấm tay và chi phí; chọn mô hình rẻ nhất đạt tiêu chí, ghi số vào ADR này rồi đổi trạng thái sang chấp nhận.

## Điều khoản dữ liệu của Gemini API (RB-80, SCRUM-189)

Kiểm ngày 22/11/2026 trên "Gemini API Additional Terms of Service" (`ai.google.dev/gemini-api/terms`, bản có hiệu lực 23/03/2026); người kiểm: Đinh Hoàng Nam.

| Gói                                                                            | Google dùng dữ liệu thế nào                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Unpaid Services** (dự án Google Cloud của khoá chưa có tài khoản thanh toán) | Dùng lời nhắc, tệp tải lên (cả ảnh) và câu trả lời để cung cấp, cải thiện, phát triển sản phẩm và công nghệ học máy; người đánh giá có thể đọc (sau khi tách khỏi tài khoản, khoá, dự án). Google dặn không gửi thông tin cá nhân hay nhạy cảm. **Không đạt RB-80.**   |
| **Paid Services** (gọi qua dự án Google Cloud có Cloud Billing đang hoạt động) | Không dùng lời nhắc và câu trả lời để cải thiện sản phẩm. Ghi log trong thời gian giới hạn (trang không nêu số ngày) chỉ để phát hiện vi phạm chính sách sử dụng và cho yêu cầu pháp lý; dữ liệu có thể được lưu tạm ở bất kỳ nước nào Google có cơ sở. **Đạt RB-80.** |

- Gói được tính theo dự án của khoá: bật Cloud Billing là Paid Services kể cả khi lượng dùng vẫn trong hạn mức miễn phí.
- Điều khoản yêu cầu người dùng từ 18 tuổi và dùng cho mục đích công việc. Người gọi AI là giảng viên; bài làm là của sinh viên đại học (thường từ 18 tuổi), đã bỏ họ tên và MSSV trước khi gửi (RB-80).
- **Hiện trạng 22/11/2026:** dự án của `GEMINI_API_KEY` **chưa bật thanh toán**, tức đang ở Unpaid Services. Chỉ được thử bằng ảnh mẫu không phải bài thật. Trước buổi chấm tự luận thật đầu tiên: bật Cloud Billing cho dự án đó, ghi ngày bật vào bảng dưới; chưa bật thì để trống `GEMINI_API_KEY` ở môi trường dùng thật (mọi câu thành "Cần chấm tay").
- **29/11/2026:** chủ dự án chốt staging dùng khoá gói Unpaid Services vì staging chỉ chứa dữ liệu mẫu (`docs/staging.md` mục 4); production vẫn để trống `GEMINI_API_KEY` đến khi bật Cloud Billing.

| Ngày       | Gói             | Người kiểm     | Ghi chú                                         |
| ---------- | --------------- | -------------- | ----------------------------------------------- |
| 22/11/2026 | Unpaid Services | Đinh Hoàng Nam | Chưa bật thanh toán; không dùng AI với bài thật |

## Hệ quả

- Thêm phụ thuộc `@google/genai`; khoá `GEMINI_API_KEY` chỉ ở máy chủ (Render), không commit, không đưa vào app hay web.
- Dữ liệu gửi đi là ảnh vùng trả lời không danh tính. Chỉ dùng với sinh viên thật khi khoá ở gói Paid Services (mục "Điều khoản dữ liệu của Gemini API"); `docs/operations/data-policy.md` mục 4 ghi cùng hiện trạng.
- Đổi nhà cung cấp chỉ cần cài đặt khác của cổng `EssayGrader` và đổi provider ở `essay-exams.module.ts`.
- Kiểm duyệt quiz công khai (RB-99) chuyển sang ADR-0010 (05/12/2026): chọn nhà cung cấp và mô hình bằng `QUIZ_MODERATION_PROVIDER`, `QUIZ_MODERATION_MODEL`, không bắt buộc Gemini; mục "Quyết định" ở trên chỉ còn đúng cho chấm tự luận.
