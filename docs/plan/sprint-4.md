# Kế hoạch Sprint 4

**18/01 – 30/01/2027.** Chủ dự án duyệt ngày 31/12/2026. Trên Jira mới có SCRUM-212; task cho gói B đến D tạo trước 18/01, sau khi chốt quy tắc. Mục tiêu: giữ v1.0 ổn định và bật dần các phần đang ẩn, mỗi lần một phần.

Kế hoạch này giả định v1.0 phát hành ngày 15/01. Nếu lùi, tuần đầu của Sprint 4 dành cho phần còn thiếu của v1.0.

## Chia thời gian

| Phần          | Tỷ lệ | Nội dung                                                                                |
| ------------- | ----- | --------------------------------------------------------------------------------------- |
| Sau phát hành | 40%   | Sửa lỗi người dùng báo, buổi thử với người dùng, báo cáo đồ án                          |
| Tính năng     | 50%   | Các gói A đến D bên dưới, theo thứ tự                                                   |
| Dọn nợ        | 10%   | Phần "Còn nợ" ở [design](../design/README.md) và [kiến trúc](../architecture/README.md) |

## Mục tiêu từng tuần

Bổ sung ngày 31/12/2026, chờ chủ dự án xem lại. Cách theo dõi hằng ngày giống [Sprint 3](sprint-3.md#theo-kế-hoạch-mỗi-ngày). Phần Sprint 3 bị cắt làm trước mọi dòng dưới đây.

### Tuần 1: 18/01 – 23/01, giữ v1.0 ổn và chốt cái nào làm được

- [ ] Mọi lỗi S1, S2 người dùng báo đều có bản sửa trên production.
- [ ] AI kiểm duyệt: có số đo trên 100 quiz mẫu, ADR-0010 ghi bật hay không bật (gói A).
- [ ] Quét tự luận: có số đo bộ nhớ và độ chính xác, đã quyết làm tiếp hay dừng (gói B, bước 1 và 2).
- [ ] Trò chơi: API và test chạy theo công thức điểm mới (gói C, bước 1 và 2).

### Tuần 2: 25/01 – 30/01, bật từng phần

- [ ] Trò chơi trình chiếu bật trên staging, đã chạy với một lớp thử (gói C).
- [ ] Người giao gia hạn được cho một người, chỉ người đó thấy hạn mới (gói D).
- [ ] Quét tự luận: màn quét nhiều trang được duyệt, nếu tuần 1 quyết làm tiếp (gói B).
- [ ] Phần kỹ thuật của báo cáo đồ án có đủ số đo tải, nghiệm thu và khôi phục lấy từ Sprint 3.
- [ ] **Thứ Sáu 29/01:** chốt danh sách tính năng bật ở bản phát hành kế tiếp. Phần chưa thử với người dùng thì giữ ẩn.

**Thiếu người thì bỏ theo thứ tự:** B bước 3 và 4, giải đấu ở gói C, hai phần sau của gói D. Không bỏ việc sửa lỗi sau phát hành.

## Tính năng theo thứ tự

### A. Bật AI kiểm duyệt quiz

Code đã có, chưa bật. SCRUM-212.

1. Chủ dự án chốt đối tượng người dùng và bật khoá trả phí.
2. Soạn 100 quiz mẫu có nhãn, đo mô hình theo ngưỡng của [ADR-0010](../adr/0010-mo-hinh-ai-kiem-duyet-quiz.md).
3. Đạt ngưỡng thì bật ở staging, rồi production với hạn mức chi nhỏ.

**Xong khi:** ADR-0010 có số đo và quyết định. Không đạt thì giữ duyệt tay, không cố bật.

### B. Quét bài tự luận trên web

Đợt 2 của việc quét bằng web. Chỉ bắt đầu khi đợt 1 (SCRUM-461) đã thử trên điện thoại thật.

1. API cắt ảnh từ bản gốc thay vì bản đã thu nhỏ, kèm đo bộ nhớ.
2. Đo lại độ chính xác bằng bài viết tay thật.
3. Vẽ màn quét nhiều trang, chủ dự án duyệt.
4. Dựng web trên khung camera đang có.

**Xong khi:** chấm được một lớp thử từ ảnh chụp tới sổ điểm. Bước 1 và 2 không đạt thì dừng, chưa vẽ màn.

### C. Trò chơi lớp học và giải đấu

Code đã có, đang ẩn sau cờ.

1. Chủ dự án chốt lại công thức điểm đoán từ khoá (RB-86) và cách cộng điểm giữa các vòng.
2. Sửa API và test theo công thức mới.
3. Kiểm thử trên staging với một lớp thử, rồi bật trò chơi trình chiếu.
4. Bật giải đấu sau trò chơi, không bật cùng lúc.

**Xong khi:** đội trả lời hết các hàng không thua đội đoán liều.

### D. Bài tự làm linh hoạt hơn

Là nhóm góp ý nhiều nhất từ người dùng đối thủ (C01, C03, C21). Chưa có quy tắc trong BRD, nên cần chốt nghiệp vụ trước.

| Tính năng                           | Cách làm đề xuất                                               |
| ----------------------------------- | -------------------------------------------------------------- |
| Gia hạn cho từng người              | Hạn riêng thay hạn chung, chỉ người được gia hạn thấy          |
| Nộp muộn có nhãn                    | Người giao bật khi giao bài, mặc định tắt; bài nộp muộn ghi rõ |
| Trộn câu và lựa chọn cho từng người | Thứ tự lưu theo lượt làm để tải lại không đổi                  |

**Xong khi:** gia hạn chạy đủ từ API tới màn. Hai phần còn lại làm nếu kịp.

## Để sau Sprint 4

- **Canvas, Google Classroom:** trọng tâm vẫn là Moodle đang chạy.
- **Trò chơi qua PIN** (BR-TEA-18): chờ kết quả của trò chơi trình chiếu.
- **Tổ chức, xác minh tên miền, phòng thi, thanh toán trực tuyến:** ngoài phạm vi hiện nay.
- **Chuyển chủ nhóm:** đã chốt hướng mời rồi chấp nhận (BRD mục 5.4), chưa đặc tả.
- **Ngân hàng câu hỏi, luyện tới khi đạt ngưỡng:** cần nghiên cứu và mã BRD.

## Cần có trước ngày 18/01

- [x] Chủ dự án duyệt thứ tự A đến D (31/12/2026).
- [ ] Đã chốt RB-86 và quy tắc cho gói D trong BRD.
- [ ] Có khoá AI trả phí và hạn mức chi mỗi tháng.
- [ ] Có ít nhất 30 trang bài viết tay thật, đã xin phép người viết, cho gói B.
- [ ] Task của Sprint 3 còn dở đã được chuyển hoặc đóng.
