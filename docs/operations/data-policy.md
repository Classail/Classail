# Chính sách dữ liệu cho pilot

**Trạng thái: bản nháp v0.1 (09/11/2026), chờ chủ sản phẩm duyệt.** Ngày 13/11/2026 giữ nguyên các đề xuất, chốt trước pilot. BRD mục 9 yêu cầu chốt chính sách lưu giữ, xoá và truy cập hỗ trợ trước pilot với dữ liệu thật (NFR-06, NFR-07, AC-10, Q05). Các mục đánh dấu **[Cần chốt]** là đề xuất của nhóm, chủ sản phẩm quyết định trước khi duyệt.

## 1. Phạm vi

- Áp dụng cho pilot Aquora tại Trường Đại học Khoa học Tự nhiên, ĐHQG TP.HCM (HCMUS): giáo viên, người học được mời vào tổ chức HCMUS, và khách tham gia live bằng PIN.
- Thời gian pilot: **[Cần chốt]** ngày bắt đầu, ngày kết thúc.
- Không áp dụng cho môi trường phát triển và staging trước pilot: các môi trường đó chỉ chứa dữ liệu mẫu HCMUS do nhóm tạo, không có dữ liệu người dùng thật.

## 2. Dữ liệu thu thập

| Loại         | Gồm                                                                   | Của ai               | Để làm gì                                |
| ------------ | --------------------------------------------------------------------- | -------------------- | ---------------------------------------- |
| Tài khoản    | Email, tên hiển thị, mật khẩu (Supabase Auth chỉ lưu bản băm)         | Giáo viên, người học | Đăng nhập, hiện tên trong lớp và báo cáo |
| Tổ chức      | Vai trò trong tổ chức, lời mời (người mời, thời điểm, trạng thái)     | Thành viên HCMUS     | Phân quyền (RB-31 đến RB-34)             |
| Nội dung     | Quiz, câu hỏi, đáp án đúng                                            | Giáo viên            | Tổ chức hoạt động                        |
| Lớp          | Danh sách lớp, thời điểm vào và bị loại                               | Người học            | Giao bài, live lớp                       |
| Kết quả      | Lượt làm, đáp án đã chọn, thời điểm lưu và nộp, điểm                  | Người học            | Chấm điểm, báo cáo cho giáo viên         |
| Live         | Tên do người tham gia tự đặt, nhân vật, đáp án, thời điểm trả lời     | Khách và người học   | Chấm điểm, bảng xếp hạng, báo cáo phiên  |
| Thông báo    | Nội dung thông báo trong ứng dụng, trạng thái đã đọc                  | Giáo viên, người học | Báo lời mời, kết quả                     |
| Log kỹ thuật | Thời điểm, đường dẫn API, mã lỗi; có thể có email trong thông báo lỗi | Mọi người dùng       | Điều tra lỗi, sự cố                      |

Không thu thập: số điện thoại, ngày sinh, mã số sinh viên, ảnh, vị trí. Khách live không cần email hay tài khoản; tên khách có thể là biệt danh và không dùng để xác minh danh tính (RISK-05). Nhân vật live không lưu vào tài khoản (RB-36).

## 3. Ai thấy gì

Quyền xem trong ứng dụng theo BRD mục 7 và RB-19: giáo viên chỉ thấy quiz, lớp, bài giao, phiên live và báo cáo của mình; người học chỉ thấy lớp, bài được giao và kết quả của mình sau khi công bố; bảng xếp hạng và trang quiz công khai không hiện email (RB-28, RB-45). Bộ e2e kiểm tra các quy tắc này trên mỗi thay đổi ([testing/e2e.md](../testing/e2e.md)).

## 4. Lưu ở đâu

| Nhà cung cấp | Dữ liệu                                          | Vị trí                     |
| ------------ | ------------------------------------------------ | -------------------------- |
| Supabase     | Database và Auth (toàn bộ dữ liệu ở mục 2)       | Singapore (ap-southeast-1) |
| Render       | API; log kỹ thuật                                | Singapore                  |
| Vercel       | Giao diện web; không lưu dữ liệu người dùng      | Mạng phân phối toàn cầu    |
| GitHub       | Mã nguồn, image API; không có dữ liệu người dùng | Hoa Kỳ                     |

Kết nối dùng HTTPS. Khoá secret của Supabase chỉ nằm ở API trên Render, không có trong frontend hay repo. Data API của Supabase tắt cho schema `public`; mọi truy cập dữ liệu đi qua API NestJS có kiểm tra quyền.

## 5. Truy cập hỗ trợ

- Người được vào database, log và dashboard của môi trường pilot: người trực (chủ dự án) và một người dự phòng. **[Cần chốt]** tên người dự phòng.
- Chỉ mở dữ liệu người dùng khi điều tra một sự cố hay yêu cầu hỗ trợ cụ thể (ví dụ giáo viên báo sai điểm), xem đúng phần cần thiết, ưu tiên truy vấn chỉ đọc.
- Mỗi lần truy cập dữ liệu người dùng ghi một dòng vào bảng dưới (lưu ngoài repo, trong tài liệu nội bộ của nhóm): ngày, người truy cập, lý do (mã Bug hay yêu cầu), dữ liệu đã xem.
- Không xuất dữ liệu người dùng ra máy cá nhân, trừ bản sao lưu theo SCRUM-56 lưu ở nơi đã thống nhất.
- Thêm hay bớt người có quyền phải được chủ dự án đồng ý; khi pilot kết thúc thu hồi quyền của người dự phòng.

| Ngày | Người truy cập | Lý do | Dữ liệu đã xem |
| ---- | -------------- | ----- | -------------- |

## 6. Lưu giữ và xoá

| Dữ liệu                        | Giữ trong bao lâu                                                                                                           |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| Tài khoản, lớp, quiz, kết quả  | Suốt pilot; **[Cần chốt]** xoá hết sau 30 ngày kể từ ngày kết thúc pilot. Trước khi xoá, giáo viên tải báo cáo CSV của mình |
| Log kỹ thuật                   | Theo thời hạn mặc định của Render và Supabase; không xuất log ra nơi khác                                                   |
| Bản sao lưu                    | **[Cần chốt]** giữ 7 ngày gần nhất, xoá cùng lúc với dữ liệu sau pilot                                                      |
| Dữ liệu dùng cho báo cáo đồ án | Chỉ số tổng hợp (số người, tỷ lệ hoàn thành, thời gian), không có tên hay email                                             |

**Yêu cầu xoá của một người dùng:** gửi cho giáo viên hoặc quản trị tổ chức, chuyển tới người trực; xử lý trong **[Cần chốt]** 7 ngày. MVP chưa có màn hình tự xoá tài khoản, người trực xử lý trên database. Xoá thẳng tài khoản người học làm mất lượt làm của họ và đổi số liệu báo cáo của giáo viên, nên đề xuất **[Cần chốt]** ẩn danh: đổi tên thành "Người dùng đã xoá", thay email bằng giá trị không định danh, xoá tài khoản khỏi Supabase Auth, giữ điểm để báo cáo không lệch.

**Rời lớp hay tổ chức** không xoá dữ liệu: bị loại khỏi lớp vẫn giữ lịch sử (RB-23), bị loại khỏi tổ chức vẫn giữ quiz, lớp, kết quả (RB-34).

## 7. Sự cố lộ dữ liệu

1. Người trực ghi lại phạm vi: dữ liệu nào, của những ai, ai đã xem được, trong bao lâu.
2. Chặn ngay nguyên nhân: quay bản API ổn định, thu hồi khoá bị lộ, tắt tính năng liên quan.
3. Báo chủ sản phẩm trong ngày; chủ sản phẩm quyết định việc thông báo cho người bị ảnh hưởng và cho nhà trường.
4. Ghi Bug mức cao nhất, thêm test tái hiện trước khi bật lại tính năng ([runbook.md](runbook.md) mục 5.1).

## 8. Trước khi duyệt

- [ ] Chủ sản phẩm chốt các mục **[Cần chốt]**.
- [ ] Đối chiếu với quy định hiện hành về bảo vệ dữ liệu cá nhân và quy định của HCMUS về dữ liệu sinh viên (giảng viên hướng dẫn hoặc phòng ban phụ trách xác nhận).
- [ ] Có nội dung thông báo ngắn cho người tham gia pilot: dữ liệu nào được thu thập, dùng làm gì, giữ bao lâu, liên hệ ai để xoá.

| Phiên bản | Ngày       | Người duyệt | Ghi chú      |
| --------- | ---------- | ----------- | ------------ |
| v0.1      | 09/11/2026 |             | Bản nháp đầu |
