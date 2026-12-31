# Danh mục tính năng

Tính năng của MVP nhóm theo người dùng, truy ngược về mã yêu cầu trong [BRD v1.0](../brd/IAP_BRD_MVP_v1.0.md) mục 7. Cột trạng thái cập nhật khi tính năng được merge vào `main`; tiến độ chi tiết theo dõi trên Jira (dự án SCRUM). Trạng thái cập nhật tới 30/12/2026; việc còn lại xếp ở [kế hoạch](../plan/README.md).

Trạng thái: ⬜ chưa bắt đầu · 🟨 đang làm (ghi rõ phần đã có) · ✅ đã xong

## Tài khoản và tổ chức

| Tính năng                                                                   | Mã BRD                      | Trạng thái |
| --------------------------------------------------------------------------- | --------------------------- | ---------- |
| Đăng ký, xác minh, đăng nhập, khôi phục mật khẩu (một loại tài khoản chung) | BR-01, BR-TEA-01, BR-LRN-01 | ✅         |
| Đăng ký tổ chức gói Enterprise                                              | BR-ORG-01                   | ✅         |
| Mời thành viên qua email, gán vai trò                                       | BR-ORG-02, BR-ORG-04        | ✅         |
| Theo dõi lời mời, đổi vai trò, loại thành viên                              | BR-ORG-03                   | ✅         |

## Soạn quiz (giáo viên)

| Tính năng                                            | Mã BRD           | Trạng thái |
| ---------------------------------------------------- | ---------------- | ---------- |
| Thư viện quiz cá nhân (nháp / đã xuất bản)           | BR-TEA-02        | ✅         |
| Soạn quiz: câu hỏi, lựa chọn, đổi thứ tự, lưu nháp   | BR-02, BR-TEA-03 | ✅         |
| Xuất bản và cập nhật không ảnh hưởng hoạt động đã mở | BR-TEA-04, BR-07 | ✅         |

## Lớp học

| Tính năng                                        | Mã BRD               | Trạng thái |
| ------------------------------------------------ | -------------------- | ---------- |
| Tạo, sửa, lưu trữ lớp                            | BR-09, BR-CLS-01     | ✅         |
| Vào lớp bằng mã, quản lý roster                  | BR-CLS-02            | ✅         |
| Giao hoạt động cho lớp, chốt danh sách được giao | BR-10, BR-CLS-03     | ✅         |
| Theo dõi hoàn thành theo danh sách               | BR-CLS-04, BR-TEA-07 | ✅         |

## Quiz trực tiếp

| Tính năng                                              | Mã BRD                      | Trạng thái |
| ------------------------------------------------------ | --------------------------- | ---------- |
| Mở phòng chờ, chia sẻ PIN, live mở hoặc live lớp       | BR-03, BR-TEA-05            | ✅         |
| Khách vào bằng PIN và tên hiển thị                     | BR-GST-01                   | ✅         |
| Timer từng câu, khoá khi hết giờ, giáo viên chuyển câu | BR-LIV-01                   | ✅         |
| Theo dõi số người đã trả lời                           | BR-TEA-06                   | ✅         |
| Kết nối lại không mất danh tính                        | BR-08, BR-GST-03            | ✅         |
| Leaderboard cuối phiên (đồng hạng, top 10)             | BR-11, BR-LIV-02, BR-GST-04 | ✅         |

## Bài tự làm

| Tính năng                                        | Mã BRD                      | Trạng thái |
| ------------------------------------------------ | --------------------------- | ---------- |
| Vào bài qua link hoặc lớp, kiểm tra quyền        | BR-04, BR-LRN-02            | ✅         |
| Bắt đầu / tiếp tục đúng lượt trên nhiều thiết bị | BR-LRN-03, BR-08            | ✅         |
| Lưu tiến độ, sửa trước khi nộp                   | BR-LRN-04                   | ✅         |
| Nộp bài một lần, chống gửi lặp                   | BR-LRN-05, BR-07            | ✅         |
| Đóng bài và công bố kết quả                      | BR-05, BR-TEA-07, BR-LRN-06 | ✅         |

## Kết quả và báo cáo

| Tính năng                                             | Mã BRD           | Trạng thái |
| ----------------------------------------------------- | ---------------- | ---------- |
| Kết quả cá nhân và lịch sử của người học              | BR-LRN-07        | ✅         |
| Báo cáo hoạt động: từng lượt làm, tỷ lệ đúng từng câu | BR-06, BR-TEA-08 | ✅         |

## Công cụ lớp học và phòng thi (v1.1)

| Tính năng                                                  | Mã BRD                                       | Trạng thái                                             |
| ---------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------ |
| F42 Trò chơi Ô chữ từ khoá trình chiếu                     | BR-18, BR-TEA-16; RB-83, 84, 86              | ✅ code xong, ẩn ở v1.0, bật ở v1.1                    |
| F43 Trò chơi Lật tranh trình chiếu                         | BR-18, BR-TEA-17; RB-83, 85, 86              | ✅ code xong, ẩn ở v1.0, bật ở v1.1                    |
| F44 Trò chơi qua PIN (v1.2)                                | BR-TEA-18                                    | ⬜                                                     |
| F45 Sơ đồ phòng thi và xếp chỗ                             | BR-19, BR-TEA-19, BR-TEA-20; RB-87 đến RB-89 | ✅ code xong, ẩn ở v1.0, bật ở v1.1                    |
| F46 Mã đề theo chỗ ngồi, in phiếu có ghế                   | BR-TEA-20; RB-90                             | ✅ code xong, ẩn ở v1.0, bật ở v1.1                    |
| F47 Coi thi: điểm danh, vi phạm, biên bản, đối chiếu phiếu | BR-TEA-21; RB-91, RB-92                      | ✅ code xong, ẩn ở v1.0, bật ở v1.1                    |
| F48 Đồng hồ phòng thi                                      | BR-TEA-22; RB-93                             | ✅ code xong, ẩn ở v1.0, bật ở v1.1                    |
| F49 Chọn người trả lời, chia nhóm                          | BR-TEA-23; RB-94                             | ✅ code xong, đang hiện ở v1.0 (trang Công cụ của lớp) |

## Bổ sung cho v1.0 (chốt 22/11/2026)

| Tính năng                                                                 | Mã BRD                            | Trạng thái               |
| ------------------------------------------------------------------------- | --------------------------------- | ------------------------ |
| F50 Email qua Supabase Auth, thông báo trong ứng dụng thay email của API  | RB-56, RB-57, RB-95               | ✅                       |
| F51 Bảng điểm giữ sinh viên đã rời lớp                                    | RB-60 (G9)                        | ✅                       |
| F52 Quản trị nền tảng: hàng chờ duyệt, báo cáo vi phạm, ẩn quiz công khai | BR-15, BR-21; RB-67, RB-68, RB-98 | ✅                       |
| F53 AI kiểm duyệt quiz trước khi công khai                                | BR-21; RB-80, RB-99               | ✅ code xong, tắt ở v1.0 |
| F54 Chuyển ngôn ngữ Việt, Anh trên web                                    | BR-20; RB-96                      | ✅                       |
| F55 Giao diện Sáng, Tối, Theo máy                                         | BR-20; RB-97                      | ✅                       |

## Bổ sung cho v1.0 (chốt 02/12/2026)

| Tính năng                                                       | Mã BRD        | Trạng thái   |
| --------------------------------------------------------------- | ------------- | ------------ |
| Ảnh bìa quiz                                                    | BR-22; RB-101 | ✅ (02/12)   |
| Đánh giá sao quiz công khai                                     | BR-23; RB-102 | ✅ (02/12)   |
| Giải thích đáp án                                               | BR-24; RB-103 | ✅ SCRUM-248 |
| Thêm đáp án chấp nhận cho câu điền rồi chấm lại                 | BR-25; RB-104 | ✅ SCRUM-249 |
| Sửa bài đã giao: đổi tên, mở lại                                | BR-26; RB-105 | ✅ (05/12)   |
| Cảnh báo khi bật Công khai quiz đang dùng cho hoạt động đang mở | RB-45         | ✅ SCRUM-251 |
| Thêm một sinh viên vào lớp không cần tệp                        | BR-27; RB-106 | ✅ SCRUM-252 |

## Bổ sung từ Sprint 2 và 3 (05/12 đến 30/12/2026)

| Tính năng                                                    | Mã BRD                                       | Trạng thái                                           |
| ------------------------------------------------------------ | -------------------------------------------- | ---------------------------------------------------- |
| Chống gian lận khi làm bài tự làm                            | BR-28; RB-107, RB-108                        | ✅                                                   |
| Giới hạn thời gian bài tự làm                                | BR-29; RB-109                                | ✅                                                   |
| Điểm tốc độ trong live, mặc định tắt                         | BR-30; RB-110                                | ✅                                                   |
| Giải đấu nhiều vòng                                          | BR-31; RB-111 đến RB-113                     | ✅ code xong, đang ẩn                                |
| Trang quản trị riêng                                         | BR-32                                        | ✅                                                   |
| Gói Miễn phí và Cá nhân Pro, không phụ thuộc vai trò tổ chức | BR-39 đến BR-41; RB-122 đến RB-127           | ✅                                                   |
| Mở phòng chơi từ quiz công khai                              | BR-42, BR-43; RB-128 đến RB-132              | ✅                                                   |
| Moodle qua LTI 1.3, gói Pro tự khai báo                      | BR-44; RB-136 đến RB-138                     | ✅                                                   |
| Chủ đề phòng live theo mùa và ngày lễ                        | BR-45; RB-139 đến RB-141                     | ✅                                                   |
| Vai trò Chủ nhóm, Admin, Thành viên                          | BR-46; RB-142, RB-143                        | 🟨 web xong, chờ API                                 |
| Nhóm Công khai, Riêng tư; Cộng đồng                          | BR-47, BR-48; RB-144, RB-145, RB-158, RB-159 | 🟨 web xong, chờ API                                 |
| Bảng tin nhóm                                                | BR-49; RB-147                                | 🟨 web xong, chờ API                                 |
| Báo cáo và ẩn nhóm                                           | RB-148                                       | 🟨 web xong, chờ API                                 |
| Hạn nộp tự động, nhắc trước 24 giờ                           | RB-153, RB-154                               | 🟨 web xong, chờ API                                 |
| Ảnh trong câu hỏi và lựa chọn                                | RB-155 đến RB-157                            | 🟨 web xong, chờ API                                 |
| Quét phiếu trắc nghiệm trên web                              | BR-13                                        | ✅ code xong, đang ẩn; chưa thử trên điện thoại thật |
