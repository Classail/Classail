# Bản dựng Figma Design v2 (MVP)

Ngày dựng: 03/11/2026, bằng bridge `figma-ui-mcp` (plugin v2.1.0) trong file Figma **DEMO**. Mục đích của tài liệu: ghi lại cái gì đã có trên Figma, nằm ở đâu, theo quy tắc nào, và những giới hạn kỹ thuật nhóm cần biết trước khi sửa tiếp.

## 1. Vị trí trong file

Gói Figma Starter chỉ cho 3 trang nên không tạo được 8 trang như tài liệu 02 §8. Toàn bộ v2 nằm trên trang **`03 · Product Flows & Handoff`**, phía dưới nội dung cũ (y ≥ 22 000), 3 trang cũ giữ nguyên để tham chiếu.

| Toạ độ (y)       | Nhóm                           | Frame                                                                                                                                                                                                         |
| ---------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 22 000           | `v2 · 00 Cover`                | Tên, trạng thái, bản đồ vị trí, quy tắc đã áp dụng, giới hạn.                                                                                                                                                 |
| 23 000           | `v2 · 01 Foundations`          | 32 swatch màu theo vai trò, thang chữ 10 cấp, ghi chú khoảng cách/bán kính/vùng chạm.                                                                                                                         |
| 23 000, x ≥ 1500 | Components                     | `badge/*` (11 nhãn vòng đời), `key/a..d`, `icon/*` (13), `save/saved·saving·failed`, `banner/offline`, `nav/teacher`.                                                                                         |
| 25 000           | 07 Auth & Lỗi                  | C-01 default/error · C-02 default/error · C-03 default/expired · C-04 default/error · C-05 quên/đặt lại · C-06 forbidden/404.                                                                                 |
| 26 200 – 28 000  | 03 Chuẩn bị quiz               | T-01 default/empty/loading/error · T-02 default/offline/empty · T-03 invalid/valid · T-04 live/assign.                                                                                                        |
| 29 000           | 04 Live · host (1280, nền tối) | T-05 default/empty/offline · T-06 running/locked/offline · T-06 Kết thúc phiên confirm · T-06 Chuyển câu sớm confirm · T-07 ended/loading.                                                                    |
| 29 900 – 30 800  | 04 Live · khách (360)          | G-01 default/error · G-02 default/offline · G-03 default/received/offline · G-04 timeout/waiting · G-05 leaderboard · G-06 reconnecting/expired · G-07 running/ended.                                         |
| 31 000 – 31 900  | 05 Bài tự làm (360)            | S-01 default/empty · S-02 preview/error · S-03 continue/loading/error · S-04 default/offline/locked · S-05 confirm · S-06 submitted · S-07 published · S-08 conflict · S-09 default/empty.                    |
| 32 200 – 33 100  | 06 Lớp & Báo cáo (1280)        | T-08 open/closed · T-08 Đóng bài confirm · T-09 participants/per-question/empty · T-10 default/empty/loading/error · T-11 default/empty · T-12 default.                                                       |
| 34 200           | 08 Tổ chức (Enterprise)        | A-01 default (1280) · A-02 default (1280, dùng `nav/admin`) · A-03 preview · I-01 pending/accepted (360) · I-02 activate/expired (360). C-02 đã bỏ bước chọn vai trò (mô hình tài khoản mới, tài liệu 02 §0). |

Tổng: 34 màn hình của tài liệu 02 §4 đều có frame `default`; 43 frame trạng thái bổ sung (77 frame tất cả) (rỗng, đang tải, lỗi, mất kết nối, đã khoá, xác nhận). Tên frame theo quy ước `<ID> <Tên> / <trạng thái> / <breakpoint>`.

## 2. Token và cách dùng

- Variable collection **`Aquora Tokens`** (53 biến): màu theo vai trò đúng `DESIGN.md` §2, cộng thêm `text-on-dark`, `text-muted-on-dark`, `host-surface`, `primary-bg`, `choice-*-bg` cho màn host và nền nhạt; số `space-1..16`, `radius-sm/lg`, `touch-min`; cỡ chữ `fs-*`; `font-ui = Be Vietnam Pro`.
- Text style **`aq/*`** (10 style) tồn tại trong file để designer dùng. Node trong các frame đặt font trực tiếp (cùng cỡ/weight/line-height với style) vì `applyTextStyle` của bridge làm box chữ bị cố định chiều rộng và gãy dòng.
- Mọi fill/stroke của frame, chữ, icon đều **bind variable**. Đổi một biến (ví dụ `primary`) là toàn bộ màn hình đổi theo.
- Component không có variant (bridge v2.1 không tạo được component set): mỗi nhãn trạng thái là một component riêng (`badge/assign-open`, `badge/attempt-submitted`…). Nút, ô nhập, thẻ lựa chọn được vẽ bằng helper trong code nên là frame thường, không phải instance; khi chuyển sang file Pro, bước đầu là gom chúng thành component set.

## 3. Quy tắc nghiệp vụ đã thể hiện trên màn hình

| Quy tắc                                                                                | Thể hiện ở                                                                                                                                       |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Không lộ đúng/sai, điểm, hạng trước công bố (RB-16)                                    | G-03 received chỉ báo "Đã nhận"; G-04 không có đúng/sai; S-06 chờ công bố; T-08 không hiện điểm; T-06 locked chỉ hiện đáp án đúng trên màn host. |
| Leaderboard chỉ cuối live, đồng hạng 1,1,3, top 10 + hạng mình, không email (RB-28/29) | T-07 (toàn bộ), G-05 (top 10 + hạng mình), tên trùng đánh số "(2)".                                                                              |
| Timer do máy chủ, hết giờ khoá không tự chuyển câu (RB-25/26)                          | T-06 locked ("Hết giờ · đã khoá nhận", nút Chuyển câu thủ công), G-04 timeout, G-06 reconnecting (không đặt lại timer).                          |
| Một lượt/tài khoản, tiếp tục đa thiết bị, không ghi đè im lặng (RB-11/13, BR-LRN-03)   | S-03 continue, S-04 default (lưu ngay khi chạm), S-08 conflict.                                                                                  |
| Nộp phải xác nhận, báo câu trống, nộp xong khoá (RB-14)                                | S-05 confirm, S-06.                                                                                                                              |
| Đóng bài chốt lượt đang làm, không tạo lượt 0 cho người chưa bắt đầu (RB-15/30)        | T-08 Đóng bài confirm, S-04 locked, T-09 participants (mẫu số = lượt chốt).                                                                      |
| Xuất bản chỉ khi hợp lệ, chặn khi còn lỗi (RB-01/02, AC-01)                            | T-03 invalid (danh sách lỗi theo câu, nút Xuất bản vô hiệu) / valid.                                                                             |
| Phòng chỉ nhận người mới khi đang chờ; cần ≥1 người để bắt đầu (RB-07/08)              | T-05 empty (nút vô hiệu), G-07 running/ended, G-06 expired.                                                                                      |
| Lựa chọn phân biệt không chỉ bằng màu (NFR-05)                                         | `key/a..d`: chữ cái + hình (tròn, vuông, tam giác, thoi) + màu; dùng ở mọi màn hình có lựa chọn.                                                 |
| Mất mạng không im lặng (BR-GST-02, NFR-04)                                             | `banner/offline` + `save/failed` ở G-02/G-03/S-04/T-02/T-05/T-06 offline; nút Nộp vô hiệu khi chưa lưu được.                                     |

## 4. Giới hạn của lần dựng này và cách sửa tiếp

- **Không có prototype link** (bridge không có `setReactions`). Trang `08 Prototype` của tài liệu 02 chưa làm; cần nối tay trong Figma khi chạy buổi thử KPI-04/05.
- **Chưa có tablet** (768) và chưa có màn hình Teacher ở bề ngang nhỏ; BRD chỉ yêu cầu 360 cho người học nên để sau MVP.
- **Dữ liệu mẫu** là giả định (lớp INT2210 · Nhóm 2, quiz Cây AVL). Khi gắn với seed của `apps/api`, đổi copy cho khớp.
- **Sửa màn hình**: sửa trực tiếp trong Figma như bình thường (mọi thứ là frame auto-layout chuẩn). Nếu muốn sinh lại bằng bridge, giữ hai quy tắc đã rút ra: (1) frame con có `layoutGrow` hoặc `layoutAlign: STRETCH` khác hướng với cha phải đặt `primaryAxisSizingMode`/`counterAxisSizingMode = FIXED` và kích thước tường minh, nếu không sẽ bị co về 0; (2) chữ căn giữa (`textAlign: CENTER`) phải `resize` tường minh, chữ căn trái dùng `layoutAlign: STRETCH` để tự xuống dòng.
- **Mỗi lệnh `figma_write` chỉ nên dưới ~100 thao tác** (khoảng 40–50 giây); quá sẽ bị timeout và để lại frame dở dang.

## 5. Việc tiếp theo cho nhóm

1. Review `DESIGN.md` v0 và các frame theo tài liệu 02 §9 (definition of done); ghi nhận xét ngay trên frame bằng comment Figma.
2. Nếu chuyển sang file/plan Pro: tách 8 trang theo tài liệu 02 §8, gom nút/ô nhập/thẻ lựa chọn thành component set có variant, nối prototype.
3. Bắt đầu lát cắt code theo tài liệu 02 §10, dùng `get_design_context` của bridge hoặc plugin chính thức trên từng frame; tên biến `--<token>` trùng với tên variable.
