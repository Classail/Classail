# Kịch bản clip demo: Classail trong Moodle

Clip chiếu ở buổi demo cuối Sprint 2 (19/12/2026). Quay trên Moodle Docker ở máy, dưới 3 phút. Demo trực tiếp với thầy trên Moodle của khoa dời sang cuối Sprint 3.

Câu chuyện: giảng viên Nguyễn Thu Hà thêm bài Classail vào khoá học Moodle chỉ bằng vài cú bấm; sinh viên Trần Minh mở bài từ Moodle, không phải đăng nhập Classail; làm sáu câu nhiều dạng; giảng viên đóng bài; điểm thang 10 tự về sổ điểm Moodle.

## 1. Dựng môi trường

Từ gốc repo:

```bash
tools/lti-moodle/demo/demo.sh up
```

Lần đầu trên máy mới mất khoảng 10 phút (tải Moodle, cài Moodle, build web); các lần sau khoảng 3 phút. Lệnh đưa mọi thứ về trạng thái sạch: chạy lại trước **mỗi lần quay lại từ đầu**.

Sau khi chạy:

| Thứ                          | Giá trị                                                                                         |
| ---------------------------- | ----------------------------------------------------------------------------------------------- |
| Moodle                       | http://localhost:8000, khoá học **CSC10004 · Cấu trúc dữ liệu và giải thuật**                   |
| Giảng viên Moodle            | `ha.nt` (Nguyễn Thu Hà)                                                                         |
| Sinh viên Moodle             | `minh.tran` (Trần Minh, MSSV 23127001)                                                          |
| Mật khẩu hai tài khoản trên  | `MOODLE_USER_PASS` trong `~/Code/classail-moodle/secrets.env` (không đưa vào repo, không chiếu) |
| Classail                     | http://localhost:3000 (không cần đăng nhập tay: Moodle chuyển phiên sang)                       |
| Bài Classail dùng trong clip | **Ngăn xếp và hàng đợi**, 6 câu, giao cho lớp CSC10004 · Nhóm 2                                 |

Đáp án để quay nhanh và có điểm đẹp (5/6 đúng, 8.33 điểm; muốn 10 điểm thì làm đúng cả câu 6):

| Câu | Dạng               | Đáp án                                                                   |
| --- | ------------------ | ------------------------------------------------------------------------ |
| 1   | Một đáp án         | Hàng đợi                                                                 |
| 2   | Nhiều đáp án       | Đẩy một phần tử (push) và Lấy phần tử ở đỉnh (pop)                       |
| 3   | Đúng/Sai           | Sai                                                                      |
| 4   | Điền vào chỗ trống | `LIFO`                                                                   |
| 5   | Ghép cặp           | Ngăn xếp → Hoàn tác; Hàng đợi → Hàng chờ in; Hàng đợi ưu tiên → Dijkstra |
| 6   | Một đáp án         | 14 (chọn 11 để cố ý sai một câu)                                         |

## 2. Danh sách kiểm 5 phút trước khi bấm quay

- [ ] Vừa chạy `tools/lti-moodle/demo/demo.sh up`, dòng cuối in "Xong."; `demo.sh status` báo Moodle, API, Web đều 200.
- [ ] Hai cửa sổ trình duyệt **khác hồ sơ**: cửa sổ thường cho giảng viên, cửa sổ ẩn danh (Private) cho sinh viên. Hai tài khoản Classail không được dùng chung một hồ sơ vì phiên lưu trong trình duyệt.
- [ ] Cửa sổ giảng viên: đăng nhập Moodle `ha.nt`, mở khoá học CSC10004. Cửa sổ sinh viên: đăng nhập `minh.tran`, mở khoá học CSC10004. Đăng nhập trước khi quay, không quay cảnh gõ mật khẩu.
- [ ] Cho phép cửa sổ bật lên (popup) với `localhost:8000` ở cả hai cửa sổ: hoạt động Classail mở trong **cửa sổ mới**, không trong khung của Moodle.
- [ ] Phóng to trang 110–125% (Cmd +) để chữ đọc được trên máy chiếu; cửa sổ khoảng 1440 × 900.
- [ ] Tắt thông báo máy (Focus/Không làm phiền), đóng tab khác, ẩn thanh dấu trang, tắt tiện ích trình duyệt có biểu tượng nổi.
- [ ] macOS để giao diện **Sáng** (System Settings > Appearance > Light): Classail theo giao diện máy, Moodle luôn sáng; để Tối thì hộp chọn bài trong Moodle thành nền tối, lệch tông.
- [ ] Moodle tiếng Anh là chủ ý (giống nhiều Moodle trường); Classail tiếng Việt theo ngôn ngữ trình duyệt. Nếu Classail hiện tiếng Anh: đặt ngôn ngữ trình duyệt Tiếng Việt lên đầu.
- [ ] Chạy thử nhanh một lượt nếu có thời gian, rồi chạy lại `demo.sh up` trước khi quay thật (một sinh viên chỉ làm bài một lần).

## 3. Các cảnh

Mục tiêu tổng: 2 phút 30 giây. Lời thuyết minh đọc chậm, mỗi câu một ý.

| #   | Thời lượng | Cửa sổ, tài khoản      | Màn hình, bấm gì                                                                                                                                                                        | Lời thuyết minh                                                                                                                        |
| --- | ---------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | 10 giây    | Giảng viên `ha.nt`     | Trang khoá học CSC10004 trên Moodle, chương "Chương 3 · Ngăn xếp và hàng đợi" chưa có hoạt động                                                                                         | "Đây là Moodle của trường, khoá Cấu trúc dữ liệu và giải thuật. Giảng viên muốn thêm một bài kiểm tra Classail."                       |
| 2   | 25 giây    | Giảng viên             | Bật **Edit mode** (góc phải trên). Ở chương 3 bấm **+ Add content** → **Activity or resource** → bấm **Classail** (biểu tượng thuyền giấy) → **Add**. Trong form bấm **Select content** | "Classail đã được cài như một công cụ LTI 1.3, giống mọi công cụ bên ngoài của Moodle. Giảng viên chọn Classail và bấm chọn nội dung." |
| 3   | 15 giây    | Giảng viên (hộp thoại) | Hộp thoại hiện trang Classail **Chọn bài Classail cho hoạt động Moodle**, bài **Ngăn xếp và hàng đợi** ở đầu. Chọn bài, bấm **Thêm vào Moodle**                                         | "Hộp thoại này là Classail, đã biết đây là cô Hà. Cô chọn bài đang mở, không cần chép mã hay link."                                    |
| 4   | 15 giây    | Giảng viên             | Hộp thoại đóng; form có sẵn tên hoạt động, mô tả và điểm tối đa 10. Bấm **Save and return to course**                                                                                   | "Moodle tự điền tên hoạt động và cột điểm thang 10. Lưu là xong."                                                                      |
| 5   | 15 giây    | Sinh viên `minh.tran`  | Tải lại trang khoá học: có hoạt động **Ngăn xếp và hàng đợi**. Bấm vào, rồi bấm nút mở trong cửa sổ mới nếu Moodle hiện trang giới thiệu                                                | "Sinh viên Trần Minh thấy bài ngay trong khoá học và bấm vào."                                                                         |
| 6   | 10 giây    | Sinh viên (cửa sổ mới) | Classail mở trong cửa sổ mới, đã đăng nhập Trần Minh, vào thẳng trang bài. Chỉ vào tên ở góc                                                                                            | "Classail mở ra, đã đăng nhập đúng Trần Minh. Không tài khoản mới, không mật khẩu thứ hai."                                            |
| 7   | 45 giây    | Sinh viên              | Bắt đầu làm bài; trả lời sáu câu theo bảng đáp án (lướt nhanh, mỗi dạng câu dừng một nhịp). Bấm **Nộp bài**, xác nhận                                                                   | "Bài có nhiều dạng câu: một đáp án, nhiều đáp án, đúng sai, điền từ, ghép cặp. Nộp bài, kết quả chờ giảng viên công bố."               |
| 8   | 20 giây    | Giảng viên             | Quay lại cửa sổ giảng viên, trang khoá học. Bấm hoạt động **Ngăn xếp và hàng đợi**: Classail mở màn theo dõi bài của giảng viên, thấy 1 bài đã nộp. Bấm **Đóng bài**, xác nhận          | "Cô Hà mở cùng hoạt động: Moodle báo đây là giảng viên nên Classail mở màn theo dõi. Một sinh viên đã nộp. Cô đóng bài."               |
| 9   | 20 giây    | Giảng viên             | Về cửa sổ Moodle, bấm **Grades** ở thanh của khoá học (mở thẳng Grader report). Cột **Ngăn xếp và hàng đợi**: Minh Trần 8.33 (hoặc 10.00); hai sinh viên chưa làm để trống              | "Đóng bài là điểm thang 10 về thẳng sổ điểm Moodle. Không xuất file, không nhập tay."                                                  |
| 10  | 5 giây     | —                      | (Tuỳ chọn) màn chữ kết: "Classail · LTI 1.3 · Moodle"                                                                                                                                   | "Classail chạy trong Moodle của trường bằng chuẩn LTI 1.3."                                                                            |

Cảnh 2 đến 4 là Deep Linking; cảnh 5 đến 7 là launch của sinh viên; cảnh 8 và 9 là gửi điểm (AGS).

## 4. Khi có sự cố lúc quay

| Hiện tượng                                              | Làm gì                                                                                                                            |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Hoạt động Classail không mở cửa sổ mới                  | Trình duyệt chặn popup: cho phép popup với `localhost:8000`, bấm lại                                                              |
| Hộp chọn bài trống hoặc báo hết hạn                     | Đóng hộp, bấm **Select content** lại. Vẫn trống thì chạy lại `demo.sh up`                                                         |
| Sinh viên mở bài thấy "đã nộp"                          | Lượt làm của lần quay trước: chạy lại `demo.sh up`, đăng nhập Moodle lại ở hai cửa sổ                                             |
| Sổ điểm trống sau khi đóng bài                          | Tải lại Grader report. Vẫn trống: xem `~/Code/classail-moodle/logs/api.log` dòng `Đã gửi … điểm về Moodle`; xem README mục Gỡ lỗi |
| Trang Classail báo lỗi đăng nhập hay hiện tài khoản sai | Hai vai trò đang dùng chung một hồ sơ trình duyệt: giảng viên cửa sổ thường, sinh viên cửa sổ ẩn danh                             |

Quay hỏng giữa chừng: chạy lại `tools/lti-moodle/demo/demo.sh up` (khoảng 3 phút), đăng nhập Moodle lại ở hai cửa sổ, quay lại từ cảnh 1.
