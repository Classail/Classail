# Kế hoạch Sprint 3

**26/12/2026 – 17/01/2027.** Mục tiêu: phát hành v1.0 vào **Thứ Sáu 15/01**, dùng được cho lớp học thật. Chủ dự án duyệt ngày 31/12/2026. Trạng thái trên Jira đọc ngày 30/12/2026.

## Đang ở đâu

- **Giao diện đi trước API.** Màn của Nhóm, hạn nộp và ảnh câu hỏi đều đã vào `main`. API của các phần này chưa có, nên chúng chưa dùng được.
- **Sáu task API quyết định sprint.** Bốn task của Nhóm (SCRUM-424, 425, 427, 430), hạn nộp (179) và ảnh câu hỏi (178). Báo cáo nhóm (429) đi sau 427.
- **Hạ tầng chưa sẵn sàng cho người dùng thật.** API ngủ khi vắng, database chưa có sao lưu, chưa đo tải trên máy chủ thật.

## Thứ tự làm

```mermaid
flowchart LR
  A["424 Vai trò Admin"] --> C["427 Công khai, Riêng tư, Cộng đồng"]
  B["425 Người vào sau làm bài còn mở"] --> D["179 Hạn nộp"]
  C --> E["429 Báo cáo, ẩn nhóm"]
  C --> F["430 Bảng tin"]
  C --> G["436 Kiểm thử Nhóm"]
  D --> G
  H["178 Ảnh câu hỏi"]
  I["439 Nâng máy chủ"] --> J["216 Đo tải"]
  N["464 Sao lưu mỗi đêm"] --> K
  J --> K["340 Bản thử lên production"]
  G --> L["112 Nghiệm thu"]
  E --> L
  F --> L
  H --> L
  K --> L
  L --> M["159 Phát hành v1.0"]
```

Đường dài nhất là 424 → 427 → 436 → 112 → 159. Trễ một ngày ở 424 là trễ một ngày cả sprint.

| Hạn   | Task                                                                                                                                                   | Xong khi                                                                       | Chú ý                                                                                                                |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| 02/01 | [SCRUM-424](https://project-datn.atlassian.net/browse/SCRUM-424) Vai trò Admin                                                                         | Bảng quyền ở BRD 7.12 có test cho từng vai trò                                 | Hôm nay API chỉ phân biệt Chủ nhóm và Thành viên                                                                     |
| 02/01 | [SCRUM-425](https://project-datn.atlassian.net/browse/SCRUM-425) Người vào sau làm bài còn mở                                                          | Người mới vào thấy và làm được bài đang mở, không thấy bài đã đóng             | Đụng cách chốt danh sách người được giao                                                                             |
| 05/01 | [SCRUM-178](https://project-datn.atlassian.net/browse/SCRUM-178) Ảnh trong câu hỏi                                                                     | Ảnh hiện ở soạn quiz, làm bài, live, kết quả                                   | Chốt hạn URL ký từ ba giờ, bổ sung ADR-0012 trước ([lý do](../research/tinh-nang-sprint-3-4.md#2-ảnh-trong-câu-hỏi)) |
| 08/01 | [SCRUM-427](https://project-datn.atlassian.net/browse/SCRUM-427) Công khai, Riêng tư, Cộng đồng                                                        | Người ngoài xem được nhóm, nhưng không thấy PIN, câu hỏi, tên hay điểm (AC-82) | Phần lớn nhất. Dùng câu truy vấn riêng cho phản hồi công khai (ADR-0017)                                             |
| 08/01 | [SCRUM-179](https://project-datn.atlassian.net/browse/SCRUM-179) Hạn nộp                                                                               | Bài tự đóng đúng hạn, kể cả khi API vừa thức dậy                               | Theo [cách quét đã nghiên cứu](../research/tinh-nang-sprint-3-4.md#1-hạn-nộp-tự-động)                                |
| 08/01 | [SCRUM-439](https://project-datn.atlassian.net/browse/SCRUM-439) Nâng production                                                                       | API không ngủ, có sao lưu, có theo dõi                                         | Chờ duyệt chi phí                                                                                                    |
| 08/01 | [SCRUM-216](https://project-datn.atlassian.net/browse/SCRUM-216) Đo tải 1000 người                                                                     | Có số đo trên máy chủ thật, ghi vào [đo tải](../testing/load-test.md)          | Đo theo bậc 120, 300, 600, 1000; ở môi trường riêng                                                                  |
| 08/01 | [SCRUM-464](https://project-datn.atlassian.net/browse/SCRUM-464) Sao lưu mỗi đêm                                                                       | Có bản của hai đêm liền, đã khôi phục được một bản                             | Bản lưu phải mã hoá vì repo công khai                                                                                |
| 09/01 | [SCRUM-429](https://project-datn.atlassian.net/browse/SCRUM-429) Báo cáo, ẩn nhóm                                                                      | Quản trị nền tảng ẩn được nhóm vi phạm                                         | Phải chờ 427 nên lùi hạn từ 08/01                                                                                    |
| 09/01 | [SCRUM-430](https://project-datn.atlassian.net/browse/SCRUM-430) Bảng tin                                                                              | Thành viên đọc được thông báo, bài mới, phiên live                             | Việc đầu tiên bị cắt nếu trễ                                                                                         |
| 11/01 | [SCRUM-437](https://project-datn.atlassian.net/browse/SCRUM-437) Chính sách dữ liệu                                                                    | Chủ dự án và giảng viên hướng dẫn duyệt                                        | Bổ sung các mục còn thiếu ở [nghiên cứu mục 6](../research/tinh-nang-sprint-3-4.md#6-dữ-liệu-cá-nhân)                |
| 12/01 | [SCRUM-436](https://project-datn.atlassian.net/browse/SCRUM-436) Kiểm thử Nhóm                                                                         | e2e chạy đủ bốn vai trò                                                        | Viết e2e cùng lúc với 424, 427, không để dồn                                                                         |
| 13/01 | [SCRUM-112](https://project-datn.atlassian.net/browse/SCRUM-112) Nghiệm thu                                                                            | Hết lỗi S1, S2                                                                 | Bắt đầu 11/01                                                                                                        |
| 14/01 | [SCRUM-438](https://project-datn.atlassian.net/browse/SCRUM-438) Hướng dẫn sử dụng                                                                     | Trang Trợ giúp đúng với bản v1.0                                               | Viết sau khi đóng băng 09/01                                                                                         |
| 15/01 | [SCRUM-340](https://project-datn.atlassian.net/browse/SCRUM-340) Bản thử và [SCRUM-159](https://project-datn.atlassian.net/browse/SCRUM-159) phát hành | Quay lại bản cũ và khôi phục dữ liệu đều đã thử                                | Hạn của SCRUM-340 là 12/01, của SCRUM-159 là 15/01                                                                   |

**Đang chờ thử lại:** SCRUM-290 trên staging, SCRUM-461 (quét phiếu) trên điện thoại thật. SCRUM-177 (buổi thử với người dùng) không chặn phát hành.

**Đã đưa ra khỏi sprint ngày 31/12:** SCRUM-212 (AI, sang [Sprint 4](sprint-4.md)) và SCRUM-347 (xác minh tổ chức, về backlog, làm sau v1.0).

## Việc mới đã tạo task

1. **Sao lưu mỗi đêm ra ngoài Supabase** ([SCRUM-464](https://project-datn.atlassian.net/browse/SCRUM-464), hạn 08/01), mã hoá, có cảnh báo khi trễ ([cách làm](../research/tinh-nang-sprint-3-4.md#4-sao-lưu-và-khôi-phục)). Xong trong tuần 04/01 để kịp thử khôi phục.
2. **Sửa URL ký của ADR-0012** cho ảnh câu hỏi: đã gộp vào SCRUM-178.
3. **Sửa web theo quy tắc Nhóm chốt ngày 31/12** ([SCRUM-465](https://project-datn.atlassian.net/browse/SCRUM-465), hạn 07/01): hộp chuyển sang Công khai và màn nhập mã.

## Trễ thì cắt gì

Cắt theo thứ tự: bảng tin (430), ảnh câu hỏi (178), hạn nộp (179). **Không cắt** sao lưu, đo tải và nghiệm thu.

Cắt phần nào thì phải ẩn giao diện của phần đó trước 15/01, vì các màn đã có sẵn trong `main`.

## Dễ vấp

- **Một người giữ ba việc nối nhau.** SCRUM-425, 179 và 436 đang giao cùng một người. Trễ việc đầu thì kéo cả ba. Nên chuyển 436 cho người khác; chủ dự án chưa chọn ai.
- **Nhiều PR cùng thêm migration.** Các task API của Nhóm, hạn nộp và ảnh đều đổi schema. Rebase lên `main` rồi mới đặt giờ cho migration; sau mỗi lần merge, chủ dự án chạy `api:db-migrate` cho database dev.
- **Hai chỗ trên web chưa khớp quy tắc chốt ngày 31/12.** Hộp xác nhận chuyển sang Công khai còn ghi người ngoài xem được cả thông báo đã đăng (RB-158); màn nhập mã chưa có trạng thái đang chờ duyệt cho người từng bị loại (RB-159). Sửa ở [SCRUM-465](https://project-datn.atlassian.net/browse/SCRUM-465) (hạn 07/01), trước khi API của SCRUM-427 lên staging.
- **Đổi dữ liệu cá nhân thì đổi chính sách.** Lời nhắn khi xin vào nhóm và bảng tin là dữ liệu mới. PR phải sửa trang quyền riêng tư và tăng `LEGAL_TERMS_VERSION`.

## Điều kiện phát hành v1.0

Họp Thứ Năm 14/01. Thiếu một mục thì phát hành tiếp bản beta và lùi v1.0.

- [ ] Không còn lỗi S1, S2; tiêu chí nghiệm thu trong phạm vi đều đạt.
- [ ] 1000 người cùng lúc: 95% lượt nộp trong 2 giây, 95% lượt cập nhật câu live trong 3 giây (NFR-01, NFR-17).
- [ ] Đã khôi phục dữ liệu và quay lại bản cũ thành công, biên bản ghi số phút.
- [ ] Chính sách dữ liệu đã duyệt.
- [ ] Cảnh báo production đã thử bằng một sự cố giả.

## Chi phí mỗi tháng

| Dịch vụ                          | Mức thấp   | Mức dự phòng |
| -------------------------------- | ---------- | ------------ |
| Supabase Pro, sao lưu giữ 7 ngày | 25 USD     | 25 USD       |
| Render, máy chủ API              | 7 USD      | 25 USD       |
| Render Key Value (Redis)         | 10 USD     | 10 USD       |
| **Cộng**                         | **42 USD** | **60 USD**   |

Giá đọc ngày 30/12/2026 ở [Supabase](https://supabase.com/pricing) và [Render](https://render.com/pricing). Đề xuất mua mức dự phòng trong lúc đo tải, hạ xuống nếu số đo cho phép. Riêng Key Value không hạ gói được.
