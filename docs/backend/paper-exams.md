# Kiểm tra giấy

Đặc tả kỹ thuật cho E12 (kiểm tra giấy và chấm bằng ảnh), theo BRD v0.7 BR-13, BR-TEA-10, RB-47 đến RB-53. Hợp đồng ở `libs/shared/contracts/src/lib/paper-exams.ts`; mô-đun API ở `apps/api/src/modules/paper-exams`; endpoint ở [rest-api.md](rest-api.md) mục Paper exams.

## 1. Luồng

1. **Tạo bài (F21):** giảng viên chọn quiz đã xuất bản và lớp, bố cục phiếu (`Q20`, `Q40`, `Q60`), 1 đến 4 mã đề, có trộn câu, trộn lựa chọn hay không. Bài chụp các câu in được (một đáp án, nhiều đáp án, Đúng/Sai); câu khác ghi vào `excludedQuestions` (RB-47). Câu có ảnh, ở câu hay ở lựa chọn (RB-155), cũng vào `excludedQuestions` vì đề giấy chưa in ảnh; bản chụp vì vậy không có ảnh. Không còn câu nào thì `422 PAPER_EXAM_NO_QUESTIONS`, thông báo nói rõ khi nguyên nhân là ảnh.
2. **Chốt đề và in (F21):** `POST /paper-exams/{id}/lock` chuyển `DRAFT` sang `SCANNING`. In đề theo từng mã đề và phiếu tô (trống hoặc in sẵn họ tên, MSSV cả lớp).
3. **Quét (F22, web ở mục 8, app giảng viên F27):** mỗi ảnh gửi `POST /paper-exams/{id}/sheets`. API nhận dạng, khớp sinh viên, chấm và lưu. Phiếu chắc chắn thành `CONFIRMED`; phiếu có vấn đề thành `NEEDS_REVIEW` kèm `issues` (RB-50).
4. **Xem lại (F22, mục 8):** giảng viên mở hàng chờ (`GET …/sheets?status=NEEDS_REVIEW`), xem ảnh, sửa MSSV, mã đề, ô tô, rồi xác nhận hoặc loại.
5. **Kết quả và công bố (F23):** sửa đáp án thì chấm lại mọi phiếu (RB-52); xem kết quả và thống kê; xuất Excel; công bố vào bảng điểm lớp (F16). Còn phiếu chờ xem lại thì chưa công bố được (RB-51).

Trạng thái bài: `DRAFT` → `SCANNING` → `PUBLISHED`, không quay lại (RB-48).

## 2. Bố cục phiếu

`paperSheetGeometry(layout)` ở contracts trả toạ độ milimét của mọi phần tử trên tờ A4 dọc, gốc ở góc trên bên trái. Phần in PDF (F21) vẽ đúng các toạ độ này; phần nhận dạng (F22) và khung ngắm của app (F27) đọc đúng các toạ độ này. Đổi bố cục thì đổi ở contracts và tăng `PAPER_SHEET_SPEC_VERSION`.

| Phần tử   | Vị trí                                                                                                    |
| --------- | --------------------------------------------------------------------------------------------------------- |
| Mốc góc   | 4 ô vuông đen đặc cạnh 8 mm, tâm cách mép giấy 14 mm                                                      |
| QR        | Ô 30 mm ở góc trên phải (x 160, y 24); nội dung `paperSheetQrPayload(examId, studentId?)`                 |
| Đầu phiếu | Vùng x 20, y 24, rộng 132, cao 30: tên bài, họ tên, lớp (chỉ để người đọc)                                |
| MSSV      | 8 cột × 10 hàng chữ số từ x 20, y 62; bước 7 mm ngang, 6 mm dọc                                           |
| Mã đề     | 3 cột × 10 hàng từ x 90, y 62                                                                             |
| Câu hỏi   | Mỗi cột 20 câu, mỗi câu 5 ô (A đến E) đường kính 5 mm; cột cách nhau 60 mm, hàng cách nhau 7 mm, từ y 135 |

Test ở `paper-exams.spec.ts` kiểm tra mọi ô nằm trong tờ, không chồng nhau và không đè mốc góc với cả ba bố cục.

**Yêu cầu khi in (F21)** để phần nhận dạng đọc đúng:

- Mốc góc và mã QR in **đen đặc**.
- Viền ô tô và chữ trong ô (A đến E, chữ số 0 đến 9) in **xám nhạt**, sáng hơn khoảng 70% (ví dụ `#BBBBBB`), nét mảnh khoảng 0,3 mm. Viền hay chữ đậm hơn sẽ bị tính là mực.
- Không in gì khác trong vòng 3,4 mm quanh tâm mỗi ô: phần nhận dạng đo độ trắng giấy ở vành đó.
- Số thứ tự câu và chữ ở đầu phiếu in đen bình thường.
- Font chuẩn của `pdf-lib` không mã hoá được chữ tiếng Việt có dấu: nhúng font TTF có tiếng Việt (ví dụ Be Vietnam Pro, Noto Sans) qua `@pdf-lib/fontkit`.

**Phiếu in sẵn tên** (`kind=roster-sheets`): mỗi sinh viên đang trong lớp một phiếu, ghi họ tên, MSSV (MSSV có trong QR). Bài gắn buổi thi (phòng thi, F46) thì phiếu ghi thêm "Phòng · Ghế · Mã đề" cạnh dòng tên phiếu, lấy từ `exam_participants` (nhãn ghế theo bản sao sơ đồ của buổi). Phiếu xếp theo buổi thi tạo trước, rồi theo thứ tự ghế, để giám thị phát theo chỗ; sinh viên không thuộc buổi nào xếp cuối theo tên. Mã đề in trên phiếu chỉ để nhắc: sinh viên vẫn tô ô mã đề, phần chấm đọc ô tô.

## 3. Mã đề và chấm

Mỗi mã đề (`PaperExamVersionView`) có `questionOrder[p]` (câu gốc in ở vị trí p) và `optionOrders[p][j]` (lựa chọn gốc của ô j ở câu p). Mã đề là `101`, `102`… Đúng/Sai không trộn lựa chọn (A là Đúng, B là Sai).

Chấm một phiếu: ô đã tô theo vị trí in (`marks`) → `toOriginalAnswers(version, marks)` → `gradePaperSheet(questions, answers)`. Kết quả (`PaperScore`) có số đúng, sai, trống, điểm 100 mỗi câu đúng như live và bài tự làm (RB-17), độ chính xác và điểm thang 10 (RB-51). Câu một đáp án hoặc Đúng/Sai tô từ hai ô tính sai (RB-50).

## 4. Nhận dạng ảnh (F22)

Nhận dạng chạy ở API (`SharpSheetRecognizer`, `paper-exams.recognizer.ts`) để web tải ảnh và app chụp ảnh dùng chung một bộ đọc. Lý do chọn: [ADR-0005](../adr/0005-nhan-dang-phieu-o-api.md).

1. Đọc ảnh bằng `sharp`: xoay theo EXIF, đổi xám, thu nhỏ cạnh dài về 1600 điểm ảnh. Tệp không phải ảnh: `PAPER_SHEET_IMAGE_INVALID`.
2. Ngưỡng thích nghi rồi tìm các khối vuông đặc; thử mọi bộ bốn trong 12 khối lớn nhất, chọn bộ khớp nhất với mốc 8 mm và ít méo; kiểm tra lại cả ô vuông đặc mực. Không đạt (thiếu góc, phiếu bị cắt ở mép ảnh): `PAPER_SHEET_UNREADABLE`, không lưu gì.
3. Phép biến đổi phối cảnh từ milimét trên phiếu sang điểm ảnh. Chiều trên dưới chọn theo vùng QR (nhiều mực nhất); đọc QR bằng `jsqr`.
4. Mỗi ô: tỷ lệ điểm trong vòng bán kính 1,5 mm tối hơn 62% độ trắng giấy ở vành 3,0 đến 3,4 mm quanh ô. Từ `PAPER_RECOGNITION.markedFill` (0,45) trở lên là đã tô; từ `ambiguousFill` (0,25) đến 0,45 là ô mờ (`LOW_CONFIDENCE`).
5. MSSV, mã đề: mỗi cột đúng một ô; không thì `STUDENT_ID_UNREADABLE`, `VERSION_UNREADABLE`.

**Số đo hiện tại** (bộ 40 ảnh chụp giả lập trong `paper-exams.recognizer.spec.ts`, chạy cùng test của API): 100% ô đọc đúng, không phiếu nào đọc sai mà không bị đánh dấu, QR đọc được 39/40, khoảng 0,5 giây mỗi ảnh. Khi có bộ ảnh chụp thật (F31) mà phải chỉnh ngưỡng thì ghi số mới ở đây.

**PDF quét:** `POST …/sheet-files` lấy ảnh JPEG nhúng trong từng trang (`paper-exams.scan-pdf.ts`). Trang không đọc được vẫn tạo phiếu `NEEDS_REVIEW` để nhập tay; trang không có ảnh JPEG (quét đen trắng nén CCITT) thì cả tệp bị từ chối kèm số trang; ảnh của một trang vượt 10 MB (`PAPER_LIMITS.maxImageBytes`, như ảnh tải lên lẻ) cũng vậy. `pdf-lib` chạy trong worker thread riêng, mỗi lúc một tệp, tối đa 20 giây và 128 MB: tệp hỏng bị từ chối mà không làm treo hay dừng API. Đã có 3 tệp đang đọc và chờ thì tệp sau nhận `429 RATE_LIMITED`.

`PaperSheetsService` làm phần còn lại:

- QR của bài khác: `WRONG_EXAM`. Phiếu in sẵn tên có MSSV trong QR: dùng khi vùng tô MSSV đọc không được.
- Bài chỉ một mã đề mà vùng mã đề để trống: dùng mã duy nhất.
- Khớp MSSV với sinh viên đang trong lớp (`NOT_IN_ROSTER`); trùng phiếu khác chưa bị loại (`DUPLICATE_STUDENT`, RB-49).
- Chỉ tính các ô có nghĩa của câu (Đúng/Sai 2 ô, trắc nghiệm 4 ô); ô mờ trong số đó: `LOW_CONFIDENCE`; câu chọn một tô nhiều ô: `MULTIPLE_MARKS`, chấm sai câu đó.
- Có mã đề thì chấm. Có lý do nào thì `NEEDS_REVIEW`, không thì `CONFIRMED`.
- Giảng viên sửa ở `PATCH /paper-sheets/{id}`: đánh giá lại, sửa ô thì bỏ lý do ô mờ. Xác nhận cần mã đề, MSSV và không trùng phiếu khác; MSSV ngoài lớp vẫn xác nhận được nhưng không vào bảng điểm.

Gửi từ app và web (F27, BRD RB-73): máy sinh `clientUploadId` (UUID) lúc chụp và gửi kèm ảnh. Máy chủ lưu mã này ở `paper_sheets.client_upload_id` (unique theo bài); gửi lại cùng mã sau khi mất mạng giữa chừng thì trả phiếu đã có, không nhận dạng lại. Hai lần gửi cùng mã chạy song song thì lần thua xoá ảnh vừa lưu và trả phiếu của lần thắng. PDF không có mã này.

Tiêu chí của F22: bộ 40 ảnh thử chụp bằng điện thoại, nhiều điều kiện ánh sáng, đọc đúng ít nhất 98% ô tô; mọi phiếu đọc sai đều nằm trong hàng chờ.

## 5. Ảnh phiếu

Ảnh có MSSV và chữ viết của sinh viên (RB-53):

- Lưu ở bucket **riêng tư** `paper-sheets` trên Supabase Storage, đường dẫn `<examId>/<uuid>.jpg`. Chỉ API đọc ghi bằng secret key (`PaperSheetImageStore`, `paper-exams.image-store.ts`). Bảng `paper_sheets` chỉ lưu đường dẫn.
- Giảng viên xem ảnh qua URL ký có hạn 10 phút (`PaperSheetDetail.imageUrl`); không lưu URL này.
- Trước khi lưu, ảnh được xoay theo EXIF, thu nhỏ cạnh dài về 2000 điểm ảnh, nén JPEG và **bỏ toàn bộ metadata** (EXIF, vị trí GPS của điện thoại).
- Tạo bucket trên từng dự án Supabase (dev, staging, release): **Storage → New bucket**, tên `paper-sheets`, **tắt Public bucket**, giới hạn kích thước tệp 5 MB, MIME `image/jpeg`. Chưa có bucket thì endpoint quét trả `503 FILE_STORAGE_UNAVAILABLE`.
- Thời hạn giữ ảnh: xoá ảnh 30 ngày sau khi công bố, giữ kết quả (đã chốt ở BRD v0.9 RB-53). `PaperSheetsService.purgeExpiredImages` chạy khi API khởi động và mỗi 6 giờ: bài `PUBLISHED` có `published_at` quá `PAPER_SHEET_IMAGE_RETENTION_DAYS` (30) ngày thì xoá ảnh mọi phiếu (kể cả phiếu đã loại) trong bucket và ghi `paper_exams.images_purged_at`; phiếu, điểm, kết quả giữ nguyên, `GET /paper-sheets/{id}` trả `imageUrl: null`. Bài tự luận có tiến trình tương tự (`essay-exams.md` mục 3c). Ảnh phiếu trắc nghiệm không gửi ra bên ngoài; chỉ vùng câu trả lời của phiếu tự luận được gửi tới nhà cung cấp AI theo RB-80 (F29).

## 6. Bảng dữ liệu

| Bảng                  | Nội dung chính                                                                                                                                         |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `paper_exams`         | Chủ bài, lớp, quiz, tên, trạng thái, bố cục, số mã đề, cách trộn, `questions` (bản chụp), `excluded`, mốc chốt và công bố (DR-13)                      |
| `paper_exam_versions` | Mã đề, `question_order`, `option_orders` (DR-14)                                                                                                       |
| `paper_sheets`        | Mã đề, MSSV, sinh viên khớp, nguồn, `image_path`, `recognition` (thô), `marks` (đã chốt), `result`, `issues`, trạng thái, người và mốc xem lại (DR-15) |

## 7. Việc của từng feature

| Feature                        | Hàm còn `TODO`                                                                                                                                                                                                                                                                                      |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F21 (SCRUM-156)                | Đã làm: `PaperExamsService` (`create`, `update`, `regenerateVersions`, `lock`, `remove`, `pdf`, `buildVersions`), `DefaultPaperExamPdfRenderer` (pdf-lib, font Baloo 2, `renderExam` và `renderSheets`). Web: danh sách bài (`PaperExams.tsx`), soạn/xem/in (`PaperExamEditor.tsx`), `paperApi.ts`. |
| F22 (SCRUM-157)                | Đã làm: `SharpSheetRecognizer`, `PaperSheetsService` (`upload`, `uploadPdf`, `get`, `update`, `remove`), `SupabasePaperSheetImageStore`                                                                                                                                                             |
| F23 (SCRUM-158)                | Đã làm: `PaperExamsService` (`updateAnswerKey`, `results`, `exportResults`, `publish`), xuất Excel bằng `exceljs`, chặn trùng MSSV (G6), yêu cầu ít nhất 1 phiếu CONFIRMED (G15). Web: xem kết quả, thống kê câu, sửa đáp án chấm lại, xuất Excel, công bố điểm (`PaperExamEditor.tsx`).            |
| F27 app giảng viên (SCRUM-163) | Đã làm (21/11/2026, PR #98): app giảng viên (nay ở repo `Classail/classail-mobile`) quét hàng loạt, gọi `POST /paper-exams/{id}/sheets` với `source = CAMERA` (`src/scan/upload.ts` ở repo đó). Phát hành cho người dùng ở v1.1.                                                                    |

Đã làm sẵn: repository Prisma, mapper, policy, DTO, controller, `list` và `get` của bài, `list` của phiếu, các hàm thuần ở contracts (bố cục, QR, đổi mã đề, chấm).

## 8. Quét trên web

Từ 28/12/2026 (SCRUM-461) giảng viên quét phiếu trắc nghiệm trên web, ẩn sau cờ `NEXT_PUBLIC_PAPER_EXAMS`. API không đổi: web chỉ tìm mốc góc để biết lúc nào chụp, còn đọc phiếu và chấm vẫn ở máy chủ.

| Phần                   | Tệp trong `apps/web/src`                                                             |
| ---------------------- | ------------------------------------------------------------------------------------ |
| Màn quét, tải tệp      | `screens/teacher/PaperScan.tsx`, route `/teacher/paper-exams/[examId]/scan`          |
| Camera trong trang     | `screens/teacher/PaperScanCamera.tsx`                                                |
| Danh sách, xem lại     | `screens/teacher/PaperSheets.tsx`, `PaperSheetReview.tsx`                            |
| Tìm mốc góc, đo độ nét | `lib/paperScan/detect.ts`                                                            |
| Quyết định tự chụp     | `lib/paperScan/autoCapture.ts`                                                       |
| Đổi định dạng, thu nhỏ | `lib/paperScan/image.ts`                                                             |
| Hàng đợi khi mất mạng  | `lib/paperScan/queue.ts`, `uploads.ts`; chạy nền ở `components/PaperScanUploads.tsx` |

- **Tự chụp:** mỗi khung hình thu nhỏ về cạnh dài 480 điểm ảnh để tìm bốn mốc. Chụp khi đủ bốn mốc, phiếu đủ lớn, nằm yên và đủ nét. Chụp xong thì chờ tờ cũ rời khung; đặt lại đúng tờ vừa chụp thì không chụp lần hai. Chỉ nhận ra tờ cũ khi lưới MSSV đã tô đủ; phiếu in sẵn tên để trống lưới này thì cứ chụp, API báo trùng MSSV.
- **Hàng đợi:** ảnh nằm trong IndexedDB cùng mã tài khoản, bài và `clientUploadId`. Lỗi mạng, 429 và lỗi máy chủ thì thử lại với thời gian chờ tăng dần; riêng mất mạng, 401 và 429 thì cả hàng đợi chờ tới giờ hẹn (theo `Retry-After` nếu có). Lỗi do ảnh hoặc do bài đã đóng thì bỏ ảnh và báo. Còn ảnh chưa gửi thì trình duyệt đó chưa cho công bố điểm, vì bài đã công bố không nhận thêm phiếu. Chỉ gửi bằng đúng tài khoản đã chụp. Gửi xong xoá ngay, quá 7 ngày thì xoá ở lần đăng nhập mở web kế tiếp (RB-73).
- **PDF:** gửi thẳng tới `sheet-files`, không qua hàng đợi, nên mất mạng thì phải chọn lại tệp. API đọc xong cả tệp mới trả lời, mà Cloudflare ngắt sau khoảng 100 giây, nên tệp nhiều trang có thể báo mất kết nối dù máy chủ vẫn lưu; gửi lại đúng tệp đó không tạo phiếu trùng. API lấy ảnh JPEG nhúng trong từng trang; một trang không lấy được ảnh thì cả tệp bị từ chối, kèm số trang.
- **HEIC, WebP:** đổi sang JPEG trên trình duyệt nếu trình duyệt mở được (Safari mở được HEIC), không thì báo người dùng đổi định dạng.
- **Camera** chỉ mở được trên HTTPS hoặc `localhost`. Không mở được thì màn chuyển sang ứng dụng camera của máy.
