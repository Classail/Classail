# Phòng thi: sơ đồ phòng, xếp chỗ, mã đề theo chỗ, coi thi (E14, F45 đến F47)

Căn cứ: BRD v1.0 mục 7.7, BR-19, BR-TEA-19 đến BR-TEA-21, RB-87 đến RB-92, DR-24 đến DR-26, RISK-13, AC-31 đến AC-33. Phạm vi bản v1.1. Code: `libs/shared/contracts/src/lib/exam-seating.ts` (thuần hàm, dùng chung web và API), `apps/api/src/modules/exam-rooms`.

## 1. Sơ đồ phòng (RB-87)

- Lưới 1 đến 30 hàng × 1 đến 30 cột; mỗi ô là `SEAT` (ghế), `AISLE` (lối đi), `EMPTY` (ô trống) hoặc `DISABLED` (ghế không dùng: hỏng, chỗ giám thị). Bảng ở phía trên hoặc dưới.
- Nhãn ghế tự động (`seatLabels`): hàng tính từ phía bảng là A, B…; ghế đếm từ trái qua phải trong hàng, bỏ qua lối đi và ô trống (A1, A2…). Ghế không dùng vẫn có nhãn để in sơ đồ. Giảng viên đặt nhãn riêng tối đa 8 ký tự; nhãn không được trùng.
- Sơ đồ phải có ít nhất một ghế (`validateRoom`); sai thì `400 VALIDATION_FAILED` kèm từng trường.
- Sửa hay xoá sơ đồ không đổi buổi thi đã tạo (buổi thi chụp bản sao).

## 2. Buổi thi (RB-88)

- Chủ lớp tạo buổi cho lớp của mình (lớp chưa lưu trữ) trên một sơ đồ của mình; gắn bài kiểm tra giấy của cùng lớp nếu muốn gán mã đề và đối chiếu phiếu.
- Danh sách dự thi = danh sách lớp lúc tạo (sinh viên chưa bị loại), tên và MSSV chụp lại. Thêm, bỏ người bằng `participantIds`.
- Chia nhiều phòng: tạo mỗi phòng một buổi cùng bài giấy. Khi tạo, người đã ở buổi khác của bài được bỏ ra; thêm người đang ở buổi khác thì `409 SEATING_STUDENT_TAKEN`.

## 3. Xếp chỗ (RB-89)

- Cách xếp: `RANDOM` (máy chủ trộn bằng `crypto.randomInt`), `STUDENT_ID` (MSSV tăng dần, MSSV trống xếp cuối), `NAME` (tên rồi họ đệm, so theo tiếng Việt).
- Giãn cách (`seatFillOrder`): `EVERY` mọi ghế; `ALTERNATE` so le như bàn cờ (không hai người kề nhau); `SKIP_ROW` bỏ một hàng. Thứ tự điền theo hàng từ phía bảng, trái qua phải; chỉ ô `SEAT`.
- Không đủ ghế: `409 SEATING_NOT_ENOUGH_SEATS` nói thiếu bao nhiêu ghế, không đổi gì. Xếp lại thay toàn bộ chỗ cũ.
- Đổi chỗ (`/move`): chuyển một người sang một ghế; ghế có người thì hai người đổi chỗ; ô không phải ghế thì `400 VALIDATION_FAILED`.

## 4. Mã đề theo chỗ (RB-90)

- Buổi gắn bài giấy có mã đề: mỗi lần xếp, đổi chỗ hay đổi danh sách thì gán lại (`assignVersions`).
- Hai ghế có người kề nhau (trên, dưới, trái, phải trong lưới, không cách lối đi hay ô trống) không cùng mã nếu xếp được. Thuật toán tô tham lam theo thứ tự ô, chọn mã chưa bị ghế kề dùng và ít người nhận nhất (giãn cách so le vẫn dùng đều các mã); hai mã mà còn trùng thì dùng bàn cờ. Số cặp còn trùng lưu ở `versionConflicts`.
- PDF "Danh sách theo chỗ" có cột mã đề.
- Chưa làm: in ghế và mã đề lên phiếu tô in sẵn tên. Phần in PDF của bài kiểm tra giấy còn là TODO của SCRUM-156; khi phần đó xong, phiếu của bài gắn buổi thi lấy ghế và mã đề từ `exam_participants`.

## 5. Coi thi (RB-91)

- Điểm danh từng người: có mặt, vắng, đến muộn (ghi giờ đến theo giờ máy chủ), hoặc bỏ đánh dấu.
- Vi phạm: người (hoặc chung cho phòng), hành vi, cách xử lý (nhắc nhở, lập biên bản, đình chỉ, khác), ghi chú; ghi chú chung của phòng ở `note`.
- Kết thúc (`/finish`) chốt điểm danh và vi phạm: mọi thao tác sửa trả `409 SEATING_FINISHED`. Mở lại (`/reopen`) trong 24 giờ, quá hạn thì `409 SEATING_REOPEN_EXPIRED`. Kết thúc và mở lại ghi nhật ký thao tác `exam_seating.finish`, `exam_seating.reopen` (RB-69).
- PDF (`/pdf?kind=`): `seat-list` (ghế, MSSV, họ tên, mã đề), `sign-sheet` (thêm cột ký tên, ghi "Vắng" cho người vắng), `minutes` (biên bản: số dự thi, có mặt, đến muộn, vắng, danh sách vắng và đến muộn, vi phạm, ghi chú, chỗ ký của hai giám thị). Mẫu biên bản theo quy chế của trường còn [Cần chốt].

## 6. Đối chiếu bài nộp (RB-92)

`/reconcile` so điểm danh với phiếu `CONFIRMED` của bài giấy (khớp theo tài khoản hoặc MSSV): có mặt mà chưa có phiếu, vắng mà có phiếu, phiếu không thuộc buổi thi nào của bài, phiếu có mã đề khác mã đề được gán theo ghế. Chỉ báo, không sửa phiếu hay điểm. Buổi không gắn bài giấy thì `400 VALIDATION_FAILED`.

## 7. Dữ liệu

| Bảng                | Nội dung                                                                                                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `exam_rooms`        | Sơ đồ phòng (DR-24): chủ, tên, `layout` (JSON `RoomLayout`)                                                                                                  |
| `exam_seatings`     | Buổi thi (DR-25): chủ, lớp, bài giấy, tên, tên phòng và bản sao sơ đồ, giờ bắt đầu, thời lượng, cách xếp, số cặp trùng mã, ghi chú, trạng thái, lúc kết thúc |
| `exam_participants` | Người dự thi: tên và MSSV chụp lại, ghế (`seat_index`, unique theo buổi), mã đề, điểm danh, giờ đến                                                          |
| `exam_incidents`    | Vi phạm (DR-26)                                                                                                                                              |

Migration `20261122180000_exam_seatings`, bật RLS cho cả bốn bảng.

## 8. Màn hình web

| Đường dẫn                     | Màn                                                                                                                                                                                                                                                                       |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/teacher/exam-rooms`         | Phòng thi (mục "Phòng thi" ở thanh bên, chỉ Giảng viên trong tổ chức): buổi thi, sơ đồ phòng, tạo mới                                                                                                                                                                     |
| `/teacher/exam-rooms/{id}`    | Vẽ sơ đồ: chọn loại ô rồi bấm hay kéo, đổi nhãn ghế, số hàng, số cột, hướng bảng                                                                                                                                                                                          |
| `/teacher/exam-seatings/{id}` | Tab Xếp chỗ (cách xếp, giãn cách, bấm người rồi bấm ghế để đổi chỗ), Coi thi (bấm ghế để điểm danh, ghi vi phạm, ghi chú), Danh sách dự thi, Đối chiếu phiếu; tải 3 PDF; Kết thúc, Mở lại; nút Đồng hồ mở đồng hồ phòng thi (F48) với tên, phòng, giờ bắt đầu, thời lượng |
