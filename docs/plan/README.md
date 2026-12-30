# Kế hoạch

Kế hoạch làm tiếp Classail sau đợt chuẩn hoá tài liệu ngày 30/12/2026. **Đây là đề xuất của nhóm, chủ dự án chưa duyệt**; Jira chưa đổi theo.

| Tài liệu                                          | Trả lời câu hỏi                                          |
| ------------------------------------------------- | -------------------------------------------------------- |
| [Sprint 3](sprint-3.md)                           | Còn việc gì, làm theo thứ tự nào, khi nào phát hành v1.0 |
| [Sprint 4](sprint-4.md)                           | Sau v1.0 làm gì, tính năng nào cần chốt trước            |
| [Nghiên cứu](../research/tinh-nang-sprint-3-4.md) | Vì sao chọn cách làm đó, nguồn ở đâu                     |

Tình trạng từng task xem trên [Jira](https://project-datn.atlassian.net/jira/software/projects/SCRUM/boards). Trang này chỉ giữ thứ tự, lý do và mốc.

## Lộ trình

| Thời gian     | Việc chính                                                       | Mốc                                             |
| ------------- | ---------------------------------------------------------------- | ----------------------------------------------- |
| 30/12 – 03/01 | API vai trò Admin, người vào sau làm bài còn mở                  | Đợt 2 của Nhóm chạy thật trên staging           |
| 04/01 – 09/01 | API Cộng đồng, bảng tin, hạn nộp, ảnh câu hỏi; đo tải            | **Thứ Bảy 09/01: đóng băng tính năng**          |
| 11/01 – 16/01 | Bản thử lên production, sao lưu và khôi phục, nghiệm thu         | **Thứ Sáu 15/01: phát hành v1.0**               |
| 18/01 – 30/01 | Sửa lỗi sau phát hành, AI kiểm duyệt, tự luận trên web, trò chơi | Tính năng đang ẩn được bật dần, mỗi lần một thứ |

Trên Jira, Sprint 3 kết thúc 17/01. Lịch cũ của Sprint 4 là 11/01 – 24/01, chồng lên tuần nghiệm thu, nên đề xuất dời sang 18/01 – 30/01.

## Chủ dự án cần quyết

| #   | Việc                                                                                                                                  | Hạn   | Nếu chưa quyết                                                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------- | ----- | ---------------------------------------------------------------------- |
| 1   | Mua gói máy chủ và database: 42 đến 60 USD mỗi tháng ([chi phí](sprint-3.md#chi-phí-mỗi-tháng))                                       | 04/01 | API ngủ khi vắng, lần mở đầu chờ khoảng một phút; v1.0 chỉ hợp để demo |
| 2   | Bốn trường hợp biên của Nhóm ([nghiên cứu mục 3](../research/tinh-nang-sprint-3-4.md#3-nhóm))                                         | 04/01 | API làm theo BRD hiện tại; sửa sau tốn hơn vì đã có dữ liệu            |
| 3   | Ảnh câu hỏi không qua AI kiểm duyệt (RB-155); nhắc hạn nộp một lần khi còn 24 giờ (RB-154)                                            | 04/01 | Làm theo BRD                                                           |
| 4   | Đưa SCRUM-212 và SCRUM-347 ra khỏi Sprint 3                                                                                           | 04/01 | Hai task không ai làm nằm lại trong sprint                             |
| 5   | Dời Sprint 4 sang 18/01 – 30/01                                                                                                       | 09/01 | Hai sprint chồng nhau một tuần                                         |
| 6   | Công thức điểm đoán từ khoá (RB-86) và điểm giải đấu ([nghiên cứu mục 9](../research/tinh-nang-sprint-3-4.md#9-trò-chơi-và-giải-đấu)) | 18/01 | Trò chơi và giải đấu tiếp tục ẩn                                       |
| 7   | Trạng thái của chín ADR còn ghi "Đề xuất" dù code đã chạy ([danh sách](../adr/README.md))                                             | 16/01 | Người đọc không biết quyết định nào đang có hiệu lực                   |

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
