# Buổi thử với giáo viên và người học

Kịch bản và phiếu ghi cho buổi thử khả năng dùng (BRD v0.5: OBJ-06, KPI-04 đến KPI-06, ASM-04, RISK-06). Mục tiêu: quan sát 3 giáo viên và 5 người học dùng cả hai chế độ (live và bài tự làm), ghi bước mắc kẹt và lập danh sách vấn đề cần sửa.

| KPI    | Chỉ số                   | Ngưỡng đạt (BRD mục 12.1)                                                                                                    | Đo ở           |
| ------ | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------- | -------------- |
| KPI-04 | Giáo viên tự vận hành    | Ít nhất 2/3 giáo viên tạo lớp và quiz, host live có timer, đọc leaderboard và giao bài cho lớp, không cần trợ giúp trực tiếp | Buổi thử       |
| KPI-05 | Người học hoàn thành     | Ít nhất 4/5 người thử hoàn thành luồng ở **mỗi** chế độ; ghi riêng lỗi vào phòng, đăng nhập và nộp                           | Buổi thử       |
| KPI-06 | Dùng lại nội dung có ích | Ít nhất 2/3 giáo viên dùng cùng quiz cho cả hai chế độ và phản hồi về báo cáo                                                | Hai tuần pilot |

Không đủ người thử, hoặc ứng dụng chưa chạy được luồng cần đo, thì ghi **"chưa đánh giá"**, không suy ra số liệu (BRD mục 12.1).

**Trạng thái ngày 13/11/2026 (hết Sprint 0): chưa đánh giá.** Chưa đạt điều kiện đầu tiên ở mục 1: trên frontend, chỉ đăng nhập và các màn live gọi API thật; lớp, soạn quiz, bài tự làm và báo cáo vẫn chạy dữ liệu mẫu, nên G1, G2, G4 và H2 chưa đo được trên ứng dụng thật. Chủ dự án quyết định dời buổi thử sang khi frontend nối API đủ hai chế độ. KPI-04, KPI-05, KPI-06 ở mục 6 giữ "chưa đánh giá" tới lần thử đó.

## 1. Điều kiện trước buổi thử

- [ ] Ứng dụng chạy cả hai chế độ với API thật (KPI-01 đạt), trên staging hoặc một máy dùng chung mạng với người thử.
- [ ] Một tổ chức thử có 3 tài khoản giảng viên và 5 tài khoản người học (email thử `@hcmus.edu.vn`, tạo riêng cho buổi thử, không dùng tài khoản thật của người thử).
- [ ] Mỗi giáo viên có sẵn một lớp trống và một quiz mẫu 5 câu để dự phòng nếu bước tạo quiz bị chặn.
- [ ] Người thử đồng ý tham gia và biết chỉ ghi nhận thao tác, không ghi tên. Phiếu chỉ dùng mã `GV1`–`GV3`, `NH1`–`NH5`.
- [ ] Phân vai: một người dẫn (đọc nhiệm vụ, không chỉ cách làm) và một người ghi (bấm giờ, ghi bước mắc kẹt).

Thử sớm trên bản dữ liệu mẫu (`apps/web` hiện tại) hoặc luồng Play trên canvas được dùng để tìm chỗ mắc kẹt, nhưng **không tính KPI**.

**Thế nào là trợ giúp trực tiếp:** người dẫn chỉ chỗ bấm, giải thích cách làm hoặc tự thao tác hộ. Đọc lại nhiệm vụ hoặc nhắc thời gian không tính là trợ giúp.

## 2. Lịch buổi thử (khoảng 75 phút)

| Thời gian | Hoạt động                                                                         |
| --------- | --------------------------------------------------------------------------------- |
| 10 phút   | Giới thiệu, đăng nhập thử, kiểm tra mạng. Không hướng dẫn cách dùng.              |
| 25 phút   | Giáo viên làm G1, G2 (mỗi người một máy, làm cùng lúc). Người học chờ.            |
| 15 phút   | Live: lần lượt mỗi giáo viên làm G3, cả 5 người học vào phòng bằng PIN và làm H1. |
| 15 phút   | Giáo viên làm G4 (giao bài). Người học làm H2, giáo viên đóng bài và xem kết quả. |
| 10 phút   | Hỏi nhanh từng người (mục 5).                                                     |

## 3. Nhiệm vụ

Người dẫn đọc nguyên văn nhiệm vụ, không nói tên nút hay tên màn hình.

**Giáo viên (KPI-04)**

| Mã  | Nhiệm vụ                                                                                                             | Xong khi                                                           |
| --- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| G1  | "Tạo một lớp cho môn CSC10004 và lấy mã để gửi cho người học."                                                       | Lớp có trong danh sách, giáo viên đọc được mã vào lớp              |
| G2  | "Tạo một quiz 5 câu, mỗi câu 4 lựa chọn, rồi xuất bản."                                                              | Quiz ở trạng thái đã xuất bản                                      |
| G3  | "Mở một phiên trực tiếp với quiz vừa tạo, mỗi câu 30 giây, cho người học vào, chạy đến hết và cho biết ai đứng đầu." | Phiên kết thúc, giáo viên đọc đúng người đứng đầu trên leaderboard |
| G4  | "Giao quiz đó cho lớp của bạn làm ở nhà. Khi mọi người nộp, đóng bài và cho biết ai chưa làm."                       | Bài đã đóng, giáo viên chỉ ra đúng người chưa làm                  |

**Người học (KPI-05)**

| Mã  | Chế độ     | Nhiệm vụ                                                                          | Xong khi                |
| --- | ---------- | --------------------------------------------------------------------------------- | ----------------------- |
| H1  | Live       | "Vào phòng bằng mã PIN trên màn chiếu, chọn tên hiển thị và trả lời hết các câu." | Thấy kết quả cuối phiên |
| H2  | Bài tự làm | "Đăng nhập, vào lớp bằng mã giáo viên gửi, làm bài được giao và nộp."             | Bài ở trạng thái đã nộp |

## 4. Phiếu ghi

Ký hiệu: **✓** xong không trợ giúp · **H** xong nhưng cần trợ giúp · **✗** không xong. Ghi thời gian (phút) và bước mắc kẹt (mã màn hình nếu biết, ví dụ T-03).

**Giáo viên**

| Người | G1  | G2  | G3  | G4  | Bước mắc kẹt và ghi chú |
| ----- | --- | --- | --- | --- | ----------------------- |
| GV1   |     |     |     |     |                         |
| GV2   |     |     |     |     |                         |
| GV3   |     |     |     |     |                         |

**Người học**

| Người | H1 (live) | H2 (bài tự làm) | Lỗi vào phòng | Lỗi đăng nhập | Lỗi nộp | Bước mắc kẹt và ghi chú |
| ----- | --------- | --------------- | ------------- | ------------- | ------- | ----------------------- |
| NH1   |           |                 |               |               |         |                         |
| NH2   |           |                 |               |               |         |                         |
| NH3   |           |                 |               |               |         |                         |
| NH4   |           |                 |               |               |         |                         |
| NH5   |           |                 |               |               |         |                         |

## 5. Hỏi nhanh sau buổi thử

1. Bước nào khiến bạn phải dừng lại suy nghĩ lâu nhất?
2. Có chữ hay nút nào bạn hiểu sai nghĩa không?
3. (Giáo viên) Bạn có dùng cùng một quiz cho cả live và bài giao về nhà không? Báo cáo sau live và sau bài giao có giúp bạn biết lớp sai ở đâu không? _(câu mở đầu cho KPI-06)_

## 6. Kết quả

| KPI    | Cách tính                                                         | Kết quả (x/y) | Đạt / Không đạt / Chưa đánh giá |
| ------ | ----------------------------------------------------------------- | ------------- | ------------------------------- |
| KPI-04 | Số giáo viên có ✓ ở cả G1–G4 / số giáo viên thử                   |               |                                 |
| KPI-05 | Live: số người học có ✓ ở H1 / số người thử                       |               |                                 |
| KPI-05 | Bài tự làm: số người học có ✓ ở H2 / số người thử                 |               |                                 |
| KPI-06 | Đo sau hai tuần pilot; buổi thử chỉ ghi câu trả lời ở mục 5 câu 3 |               | Chưa đánh giá                   |

## 7. Danh sách vấn đề

Mức ưu tiên: **Chặn** (có người không xong nhiệm vụ) · **Cao** (cần trợ giúp hoặc mắc kẹt quá 2 phút) · **Thấp** (góp ý, không cản thao tác).

| #   | Màn hình | Vấn đề | Số người gặp | Mức | Đề xuất sửa | Issue Jira |
| --- | -------- | ------ | ------------ | --- | ----------- | ---------- |
|     |          |        |              |     |             |            |

## 8. Sau buổi thử

1. Mở Bug hoặc Task trên Jira cho mọi vấn đề mức Chặn và Cao, ghi mã vào cột cuối mục 7. Sửa giao diện thì theo quy trình ở `docs/design/README.md`.
2. Ghi kết quả mục 6 và số vấn đề theo mức vào bình luận của task buổi thử trên Jira.
3. KPI nào không đạt hoặc chưa đánh giá: ghi lý do và lần thử tiếp theo.
