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
- QR mỗi trang: `aquora:essay:1:<examId>:<trang>[:<MSSV>]` (`essaySheetQrPayload`, `parseEssaySheetQr`).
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

## 4. Dữ liệu (DR-20 đến DR-22)

| Bảng              | Nội dung                                                                                                     |
| ----------------- | ------------------------------------------------------------------------------------------------------------ |
| `essay_exams`     | Chủ bài, lớp, tên, trạng thái, bật tắt AI, số trang, mốc chốt đề và công bố                                  |
| `essay_questions` | Thứ tự, nội dung, điểm tối đa (bước 0,25), đáp án mẫu, rubric (`[{ description, points }]`), số dòng         |
| `essay_scripts`   | Bài làm của một sinh viên: MSSV, tài khoản khớp, trạng thái, điểm thang 10 đã duyệt, người và lúc duyệt      |
| `essay_pages`     | Ảnh trang đã quét, trang số, QR, MSSV đọc được, trạng thái, lý do, `client_upload_id` chống gửi trùng        |
| `essay_answers`   | Từng câu của bài làm: ảnh vùng cắt, chữ AI chép, điểm AI gợi ý, nhận xét, độ tin cậy, cờ chấm tay, điểm chốt |
| `ai_calls`        | Nhật ký gọi AI: bài, câu, mô hình, lượng dùng, chi phí ước tính, kết quả; không có ảnh, chữ hay danh tính    |

## 5. Quy tắc đã cài ở F28

- Tạo bài: lớp tồn tại, chưa lưu trữ; người gọi là Giảng viên trong tổ chức của lớp và chủ lớp.
- Rubric: 1 đến 6 tiêu chí, điểm theo bước 0,25, tổng điểm tiêu chí bằng điểm tối đa của câu; sai thì `422 ESSAY_RUBRIC_INVALID` kèm từng trường.
- Sửa: `PUBLISHED` thì `409 ESSAY_EXAM_PUBLISHED`; `COLLECTING` chỉ đổi tên, bật tắt AI, rubric, đáp án mẫu, đổi phần khác thì `409 ESSAY_EXAM_LOCKED`.
- Xoá: chỉ bài nháp. Chốt đề gọi lại khi đã chốt thì trả bài như cũ.

## 6. Việc của từng feature

| Feature                             | Việc                                                                                                                                                                                                                                             |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F28 Mẫu phiếu và rubric (SCRUM-164) | Đã làm: hợp đồng, bố cục, migration, tạo sửa chốt bài, PDF, đọc trang và cắt vùng, màn soạn bài trên web                                                                                                                                         |
| F29 Chấm bằng AI (SCRUM-165)        | `uploadPage` (nhận ảnh, lưu kho riêng tư, gom bài làm, lưu ảnh vùng cắt); chạy nền gợi ý bằng `EssayGrader` (thay `NotConfiguredEssayGrader`, ghi ADR chọn mô hình); ghi `ai_calls`; ngưỡng tin cậy và hạn mức chi phí; gợi ý lại khi rubric đổi |
| F30 Duyệt và công bố (SCRUM-166)    | Danh sách và chi tiết bài làm, sửa điểm, duyệt, duyệt hàng loạt, công bố vào bảng điểm (thang 10), màn duyệt trên web và app                                                                                                                     |
