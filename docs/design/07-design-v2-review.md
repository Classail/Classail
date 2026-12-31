# Review và chốt Design v2

> **Tài liệu lịch sử, không cập nhật nữa.** Biên bản buổi chốt Design v2 ngày 10/11/2026. Quy tắc hiện hành: [`DESIGN.md`](../../DESIGN.md). Cách thêm màn hình: [README](README.md).

Kịch bản cho buổi review canvas Design v2 và chốt `DESIGN.md` từ bản nháp v0.2 lên v1.0 cùng chủ sản phẩm.

- Canvas: https://claude.ai/artifact/4K2dvcH2knZaUCUCm4wo1J (228 artboard, 5 page theo vai trò; xem [05-claude-design-v2.md](05-claude-design-v2.md)).
- Tiêu chí hoàn thành: `DESIGN.md` v1.0 được chủ sản phẩm duyệt; mọi comment trên canvas đã xử lý hoặc có issue.
- Căn cứ chấm: định nghĩa hoàn thành cho design ở [02-mvp-design-restructure.md](02-mvp-design-restructure.md) §9.
- **Kết quả (10/11/2026):** chủ sản phẩm Đinh Hoàng Nam duyệt `DESIGN.md` v1.0 và giữ cả bốn quyết định ở mục 3. Canvas không có comment nào khi chốt. Hai chỗ lệch đã biết ở mục 4: một chuyển thành SCRUM-101, một chấp nhận cho MVP.

## 1. Trước buổi họp (nhóm tự làm)

1. Mỗi người nhận một hoặc hai page, mở canvas và ghi comment ngay trên artboard theo `02` §9:
   - đủ trạng thái theo `02` §4–§5;
   - chỉ dùng token của `DESIGN.md` §2;
   - điều khiển có nhãn chữ, lỗi có chữ và icon;
   - không lộ đáp án, điểm, hạng trước khi công bố (RB-16), leaderboard không có email (RB-29);
   - thuật ngữ và giọng văn đúng `DESIGN.md` §8;
   - có ghi chú mã BR/RB.
2. Người tổng hợp chép mọi comment vào bảng ở mục 4, ghi trước đề xuất xử lý.
3. So các trang chính trong `apps/web` (chạy `pnpm nx dev @classail/web`) với artboard tương ứng. Chỗ code khác canvas thì ghi vào bảng ở mục 4.

| Page             | Số artboard | Mã màn hình                                      | Người xem |
| ---------------- | ----------- | ------------------------------------------------ | --------- |
| Chung            | 32          | Cover, Foundations, C-01..C-07, N-01, E-01..E-04 |           |
| Giáo viên        | 62          | T-01..T-12                                       |           |
| Khách live       | 44          | G-01..G-07                                       |           |
| Người học        | 74          | S-01..S-11                                       |           |
| Quản trị tổ chức | 16          | A-01..A-03, I-01, I-02                           |           |

## 2. Buổi họp (khoảng 60 phút)

1. **Đi qua luồng bằng Play trên canvas (20 phút):** C-01 → G-01 → G-02 → G-03; T-01 → T-02 → T-03 → T-04 → T-05 → T-06 → T-07 → T-09; S-01 → S-03 → S-04 → S-05 → S-06; A-02 → A-03; I-02 → I-01. Đây cũng là các luồng của buổi thử KPI-04 và KPI-05.
2. **Xác nhận các quyết định ở mục 3 (10 phút).**
3. **Xử lý comment ở mục 4 (20 phút):** mỗi comment chốt một trong ba hướng: sửa ngay trên canvas, mở issue Jira, hoặc không sửa (ghi lý do).
4. **Duyệt `DESIGN.md` v1.0 theo mục 5 (10 phút).**

## 3. Quyết định cần xác nhận

| Quyết định                   | Hiện trạng                                                                           | Nguồn                    | Giữ / Sửa | Ghi chú                                |
| ---------------------------- | ------------------------------------------------------------------------------------ | ------------------------ | --------- | -------------------------------------- |
| Hạn liên kết trong email     | Lời mời và kích hoạt 7 ngày (RB-32), xác minh email 24 giờ, đặt lại mật khẩu 30 phút | `05` §5, chốt 04/11/2026 | Giữ       | Chốt 10/11/2026, ghi ở `DESIGN.md` §11 |
| Giá và thanh toán Enterprise | Thẻ gói ở A-01 dùng dữ liệu mẫu, có chú thích; chưa có bước thanh toán               | `05` §6, chốt 04/11/2026 | Giữ       | Chốt 10/11/2026, ghi ở `DESIGN.md` §11 |
| Bản tablet cho giáo viên     | Không làm; giáo viên dùng máy tính từ 1024px (NFR-05, Q13)                           | `05` §6                  | Giữ       | Chốt 10/11/2026, ghi ở `DESIGN.md` §11 |
| Nhân vật trên màn chiếu      | Giáo viên có công tắc ẩn nhân vật ở T-05 (RB-42, Q11)                                | `05` §5                  | Giữ       | Chốt 10/11/2026, ghi ở `DESIGN.md` §11 |

## 4. Comment và chỗ lệch cần xử lý

Đã biết trước buổi họp:

| Artboard hoặc tệp | Vấn đề                                                                                            | Đề xuất                                                                                | Xử lý                                                                                  | Issue     |
| ----------------- | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | --------- |
| Nhiều artboard    | Dữ liệu mẫu trên canvas dùng mã môn INT2210, không phải HCMUS. Code đã đổi sang CSC10004 · Nhóm 2 | Đổi copy trên canvas sang CSC10004 · Nhóm 2 cho khớp seed và quy tắc dữ liệu mẫu HCMUS | Đã sửa trên canvas ngày 21/11/2026 (bản 50): mã môn, email `@hcmus.edu.vn`, tên trường | SCRUM-101 |
| T-02              | Ô nhập đáp án một dòng, đáp án dài bị cắt (cuộn khi sửa)                                          | Chấp nhận cho MVP, hoặc đổi sang ô nhiều dòng                                          | Không sửa: chấp nhận cho MVP (`DESIGN.md` §11)                                         |           |

Comment của nhóm (người tổng hợp điền):

| Artboard | Comment                                    | Người ghi | Xử lý (sửa / issue / không sửa) | Issue |
| -------- | ------------------------------------------ | --------- | ------------------------------- | ----- |
| Không có | Canvas chưa có comment nào ngày 10/11/2026 |           |                                 |       |

## 5. Chốt `DESIGN.md` v1.0

Duyệt từng mục, đánh dấu khi chủ sản phẩm đồng ý. Chủ sản phẩm duyệt cả sáu mục ngày 10/11/2026:

- [x] §1 Sản phẩm và không khí; §2 Màu theo vai trò (khớp `apps/web/src/styles/tokens.css`).
- [x] §3 Chữ; §3b Bộ component và icon (khớp `apps/web/src/ui`).
- [x] §4 Khoảng cách, bán kính, vùng chạm; §5 Bố cục theo bề mặt.
- [x] §6 Trạng thái là nội dung; §7 Chuyển động; §8 Giọng văn; §9 Nên / không nên.
- [x] §10 Hướng dẫn cho agent (trỏ tới quy trình thêm màn hình ở `docs/design/README.md`).
- [x] Các quyết định ở mục 3 đã được ghi vào phần tương ứng.

## 6. Sau buổi họp

Đã làm ngày 10/11/2026: không có comment chốt "sửa ngay"; issue SCRUM-101 cho dữ liệu mẫu trên canvas; `DESIGN.md` lên v1.0; `05` §6 đã cập nhật.

1. Sửa canvas theo các comment chốt "sửa ngay"; mở issue Jira cho các comment chốt "issue", ghi mã vào bảng mục 4.
2. Đổi dòng trạng thái đầu `DESIGN.md` thành "**v1.0, đã chốt**" kèm ngày và người duyệt; cập nhật `05` §6 (việc nhóm cần kiểm tra) cho khớp.
3. Ghi biên bản ngắn (ngày, người dự, quyết định, số comment đã xử lý và số issue mở) vào bình luận của task Jira review Design v2, rồi chuyển task sang Testing.
