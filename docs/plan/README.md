# Kế hoạch

Kế hoạch làm tiếp Classail sau đợt chuẩn hoá tài liệu ngày 30/12/2026. **Chủ dự án duyệt ngày 31/12/2026**, Jira đã cập nhật theo. Các việc trong bảng "Chủ dự án cần quyết" vẫn chờ câu trả lời riêng.

| Tài liệu                                          | Trả lời câu hỏi                                                        |
| ------------------------------------------------- | ---------------------------------------------------------------------- |
| [Sprint 3](sprint-3.md)                           | Mục tiêu từng tuần, thứ tự làm, trễ thì cắt gì, khi nào phát hành v1.0 |
| [Sprint 4](sprint-4.md)                           | Mục tiêu từng tuần sau v1.0, tính năng nào cần chốt trước              |
| [Nghiên cứu](../research/tinh-nang-sprint-3-4.md) | Vì sao chọn cách làm đó, nguồn ở đâu                                   |

**Thành viên mới vào sprint:** đọc [mục tiêu từng tuần](sprint-3.md#mục-tiêu-từng-tuần) và [cách theo kế hoạch mỗi ngày](sprint-3.md#theo-kế-hoạch-mỗi-ngày) trước, rồi mở task của mình trên Jira.

Tình trạng từng task xem trên [Jira](https://project-datn.atlassian.net/jira/software/projects/SCRUM/boards). Trang này chỉ giữ thứ tự, lý do và mốc.

## Lộ trình

| Thời gian     | Việc chính                                                       | Mốc                                             |
| ------------- | ---------------------------------------------------------------- | ----------------------------------------------- |
| 30/12 – 03/01 | API vai trò Admin, người vào sau làm bài còn mở                  | Đợt 2 của Nhóm chạy thật trên staging           |
| 04/01 – 09/01 | API Cộng đồng, bảng tin, hạn nộp, ảnh câu hỏi; đo tải            | **Thứ Bảy 09/01: đóng băng tính năng**          |
| 11/01 – 16/01 | Bản thử lên production, sao lưu và khôi phục, nghiệm thu         | **Thứ Sáu 15/01: phát hành v1.0**               |
| 18/01 – 30/01 | Sửa lỗi sau phát hành, AI kiểm duyệt, tự luận trên web, trò chơi | Tính năng đang ẩn được bật dần, mỗi lần một thứ |

Trên Jira, Sprint 3 kết thúc 17/01. Sprint 4 đã dời từ 11/01 – 24/01 sang 18/01 – 30/01 để không chồng lên tuần nghiệm thu.

## Chủ dự án cần quyết

| #   | Việc                                                                                                                                  | Hạn   | Nếu chưa quyết                                                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------- | ----- | ---------------------------------------------------------------------- |
| 1   | Mua gói máy chủ và database: 42 đến 60 USD mỗi tháng ([chi phí](sprint-3.md#chi-phí-mỗi-tháng))                                       | 04/01 | API ngủ khi vắng, lần mở đầu chờ khoảng một phút; v1.0 chỉ hợp để demo |
| 2   | Ảnh câu hỏi không qua AI kiểm duyệt (RB-155); nhắc hạn nộp một lần khi còn 24 giờ (RB-154)                                            | 04/01 | Làm theo BRD                                                           |
| 3   | Công thức điểm đoán từ khoá (RB-86) và điểm giải đấu ([nghiên cứu mục 9](../research/tinh-nang-sprint-3-4.md#9-trò-chơi-và-giải-đấu)) | 18/01 | Trò chơi và giải đấu tiếp tục ẩn                                       |
| 4   | Trạng thái của chín ADR còn ghi "Đề xuất" dù code đã chạy ([danh sách](../adr/README.md))                                             | 16/01 | Người đọc không biết quyết định nào đang có hiệu lực                   |
| 5   | Ai nhận SCRUM-436 (kiểm thử Nhóm) thay người đang giữ cả 425 và 179                                                                   | 04/01 | Giữ người hiện tại; trễ 425 thì kéo cả ba                              |
| 6   | 427 hoặc 429 không kịp 09/01 thì v1.0 có ẩn Cộng đồng, nhóm Công khai và xin vào không ([mốc quyết định](sprint-3.md#trễ-thì-cắt-gì)) | 07/01 | Đề xuất: ẩn, phát hành đúng 15/01 với nhóm vào bằng mã                 |

Đã quyết ngày 31/12/2026: bốn trường hợp biên của Nhóm, ghi ở BRD mục 7.12 (RB-144, RB-158, RB-159) và mục 5.4.

## Một tính năng đi từ ý tưởng tới bản chạy

1. **Nghiên cứu**: ghi vào `docs/research/`, kèm nguồn. Ý tưởng từ người dùng đối thủ thì gom ở [Confluence](https://project-datn.atlassian.net/wiki/spaces/MO/pages/15138818).
2. **Chốt nghiệp vụ**: chủ dự án duyệt, thêm mã BR, RB vào BRD. Chưa có mã thì chưa viết code.
3. **Quyết định kỹ thuật**: có đánh đổi lớn thì viết [ADR](../adr/README.md).
4. **Hợp đồng API**: khai báo kiểu trong `libs/shared/contracts` để web và API làm song song. Endpoint chưa có code thì mô tả ở tệp riêng trong `docs/backend/`, chưa đưa vào `rest-api.md`.
5. **Vẽ màn** trên canvas, chủ dự án duyệt ([quy trình](../design/README.md)).
6. **Tạo task** trên Jira, làm theo [quy trình một task](../onboarding.md#4-làm-một-task).
7. **Thử trên staging**, rồi mới chuyển Done.

## Cập nhật trang này

Sửa khi đổi mốc, đổi phạm vi hoặc chủ dự án đã quyết một dòng ở bảng trên. Tiến độ hằng ngày ở Jira, không chép sang đây.
