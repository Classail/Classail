# ADR-0005: Nhận dạng phiếu tô ở API bằng sharp và thuật toán tự viết

- Ngày: 21/11/2026
- Trạng thái: **đề xuất** (chờ chủ dự án duyệt cùng PR của F22)
- Căn cứ: BRD v0.7 RB-50, RB-53, AC-20; `docs/backend/paper-exams.md`
- Hợp đồng: `paperSheetGeometry`, `PAPER_RECOGNITION`, `PaperRecognition` ở `libs/shared/contracts/src/lib/paper-exams.ts`
- Task Jira: SCRUM-157

## Bối cảnh

Giảng viên chụp phiếu tô bằng điện thoại (app giảng viên) hoặc tải ảnh, PDF quét lên web. Hệ thống phải đọc MSSV, mã đề và các ô đã tô, chấm, và đưa phiếu không chắc chắn vào hàng chờ. Ràng buộc:

- Tiêu chí F22: đọc đúng ít nhất 98% ô trên bộ 40 ảnh chụp điện thoại; mọi phiếu đọc sai đều vào hàng chờ.
- Một bộ đọc dùng chung cho web và app, kết quả giống nhau ở mọi nơi.
- API chạy trên Render (Docker `node:24-bookworm-slim`), gói nhỏ; không có GPU.
- Nhóm viết TypeScript; không ai rành C++ hay Python.
- Phiếu do chính hệ thống in (F21), bố cục cố định, có bốn mốc góc đen: không cần nhận dạng tổng quát.

## Các phương án

| Phương án                                             | Ưu                                                                   | Nhược                                                                                   |
| ----------------------------------------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| OpenCV.js trên trình duyệt hoặc app                   | Không tốn máy chủ                                                    | Mỗi nơi một bản, kết quả lệch nhau; tải gần 10 MB WebAssembly; điện thoại yếu chạy chậm |
| OpenCV bản WebAssembly ở API (`@techstark/opencv-js`) | Đủ hàm (contour, warpPerspective, adaptiveThreshold)                 | Gói lớn, khởi động chậm, API kiểu C++ khó đọc với nhóm                                  |
| `opencv4nodejs` (bản native)                          | Nhanh                                                                | Phải biên dịch OpenCV khi cài, hay hỏng trên CI và Docker                               |
| Dịch vụ Python riêng (OpenCV)                         | Hệ sinh thái OMR phong phú                                           | Thêm một dịch vụ để deploy và giám sát, thêm ngôn ngữ                                   |
| **`sharp` đọc ảnh + thuật toán TypeScript tự viết**   | Bản dựng sẵn cho Linux, macOS, Windows; code ngắn, đọc được, có test | Tự viết phần hình học; không có các hàm nâng cao của OpenCV                             |

## Quyết định

Chọn phương án cuối:

- `sharp` (libvips, bản dựng sẵn) chỉ để đọc JPEG, PNG, xoay theo EXIF, đổi xám, thu nhỏ cạnh dài về 1600 điểm ảnh.
- `paper-exams.vision.ts` (thuần TypeScript): ngưỡng thích nghi bằng ảnh tích phân, vùng liên thông, phép biến đổi phối cảnh 4 điểm (DLT), lấy mẫu song tuyến.
- `SharpSheetRecognizer`: chọn bốn mốc góc trong 12 khối vuông đặc lớn nhất bằng cách thử mọi bộ bốn, chấm theo độ khớp kích thước 8 mm và độ méo; kiểm tra lại cả ô vuông đặc mực; chọn chiều phiếu theo vùng QR; đo tỷ lệ mực trong mỗi ô so với độ trắng giấy ngay quanh ô.
- `jsqr` (thuần JavaScript) đọc QR trên vùng đã nắn.
- `pdf-lib` lấy ảnh JPEG nhúng trong từng trang PDF quét, không dựng lại trang.

## Số đo

Bộ 40 ảnh chụp giả lập trong `paper-exams.recognizer.spec.ts` (đủ ba bố cục, nghiêng tới ±12°, phối cảnh, phiếu lộn ngược, ánh sáng không đều, nhiễu, mờ, JPEG chất lượng 60 đến 90, có ô bỏ trống, tô nhiều ô, tô mờ):

| Chỉ số                             | Kết quả                   |
| ---------------------------------- | ------------------------- |
| Ô đọc đúng                         | 100%                      |
| Phiếu đọc sai mà không bị đánh dấu | 0                         |
| Đọc được QR                        | 39/40                     |
| Thời gian nhận dạng một ảnh        | khoảng 0,5 giây (MacBook) |

Điều kiện khắc nghiệt hơn (nghiêng ±20°, tối 40%, nhiễu và mờ mạnh, JPEG 45): ô vẫn đúng 100%, QR còn 26/40. QR chỉ dùng để phát hiện phiếu của bài khác và lấy MSSV in sẵn, không ảnh hưởng chấm.

## Hệ quả

- Không thêm dịch vụ hay ngôn ngữ mới; thêm ba phụ thuộc production nhỏ: `sharp`, `jsqr`, `pdf-lib`.
- Bộ đọc chỉ đúng với phiếu theo `paperSheetGeometry`. Đổi bố cục thì đổi ở contracts, tăng `PAPER_SHEET_SPEC_VERSION`, chạy lại bộ thử.
- Bản in của F21 phải giữ yêu cầu ở `paper-exams.md` mục 2: mốc góc đen đặc, viền ô và chữ trong ô in xám nhạt.
- Bộ thử là ảnh giả lập. Bộ ảnh chụp điện thoại thật (F31) có thể làm phải chỉnh ngưỡng `PAPER_RECOGNITION`; khi đó ghi số mới vào `paper-exams.md`.
- PDF quét đen trắng (nén CCITT) chưa đọc được: báo trang cần quét lại ở chế độ màu hoặc xám.
