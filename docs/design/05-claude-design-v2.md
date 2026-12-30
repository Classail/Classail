# Bản dựng Design v2 trên Claude Design (canvas)

> **Tài liệu lịch sử, không cập nhật nữa.** Mô tả canvas ở bản Design v2 (04/11/2026, 228 artboard). Canvas hiện chia trang theo Web và Mobile và đã đổi hướng hình ảnh sang v3.0 "Biển". Quy tắc hiện hành: [`DESIGN.md`](../../DESIGN.md). Cách thêm màn hình: [README](README.md).

Ngày dựng: 04/11/2026. Canvas Claude Design là nơi dựng design duy nhất của dự án (nhóm không dùng Figma nữa từ 06/11/2026): mỗi màn hình là một artboard HTML, chia sẻ qua link, chỉnh trực tiếp trên canvas hoặc nhờ Claude sửa.

Link canvas: https://claude.ai/artifact/4K2dvcH2knZaUCUCm4wo1J (riêng tư; chủ canvas chia sẻ qua menu Share để nhóm xem và comment).

Đối chiếu: BRD v0.6 (`docs/brd/IAP_BRD_MVP_v0.6.md`), `DESIGN.md` v1.0 (đã chốt 10/11/2026), khung xương màn hình ở `02`. Khi canvas và `DESIGN.md` lệch nhau thì `DESIGN.md` thắng, sửa canvas theo.

## 1. Có gì trên canvas

228 artboard chia 5 page theo vai trò (menu page ở góc trên trái canvas), cho 43 màn hình và 4 email hệ thống (47 mã). Mỗi page có các hàng với tiêu đề riêng. Tên artboard theo quy ước `<ID> <Tên> / <trạng thái>`; bản desktop của màn mobile có hậu tố "desktop" (62 artboard).

| Page             | Số artboard | Mã màn hình                                      | Nội dung                                                                                                                                                                                                    |
| ---------------- | ----------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chung            | 32          | Cover, Foundations, C-01..C-07, N-01, E-01..E-04 | Bản đồ page và quy tắc; Foundations (màu theo vai trò, thang chữ, nhãn trạng thái, phím A–D, nút); trang vào PIN trên web (1280) và mobile; Auth và lỗi; Tài khoản; Thông báo; 4 email (640).               |
| Giáo viên        | 62          | T-01..T-12                                       | Thư viện, soạn, kiểm tra, chọn chế độ; sảnh chờ host, điều khiển, leaderboard (nền tối); chế độ tự động chuyển câu; live lớp, ẩn nhân vật, loại người tham gia; theo dõi bài giao, báo cáo, lớp, mã QR lớp. |
| Khách live       | 44          | G-01..G-07                                       | Vào phòng, sảnh chờ, trả lời, chờ, kết quả, nối lại, phòng đã kết thúc; chế độ tự động chuyển câu; bản desktop của cả bảy màn (1280).                                                                       |
| Người học        | 74          | S-01..S-11                                       | Trang chính, vào lớp bằng mã và mã QR, trước khi làm, làm bài, nộp, chờ, kết quả, xung đột nhiều thiết bị, lịch sử, vào live lớp, Lớp của tôi; mọi màn có bản desktop (thanh bên + cột 760px căn giữa).     |
| Quản trị tổ chức | 16          | A-01..A-03, I-01, I-02                           | Đăng ký tổ chức Enterprise, thành viên (menu hành động, đổi vai trò, loại khỏi tổ chức), mời có xem trước TH1/TH2, lời mời, kích hoạt tài khoản.                                                            |

Khổ artboard: mobile 360 (cao 780 trở lên theo nội dung), Teacher và desktop 1280 co giãn (`expand: fill`), host 1280 × 720, email 640. Chiều cao của từng artboard được chỉnh để nội dung không bị cắt và không tràn.

G-02 (sảnh chờ của khách) từng bị xoá rồi vẽ lại cùng ngày 04/11/2026 sau rà soát BRD v0.5 vì RB-07 cần trạng thái này: có nhân vật, số người, cách chơi, các bản mất kết nối, tự động chuyển câu và bị loại khỏi phòng.

### Lịch sử bổ sung trong ngày 04/11/2026

1. Bản đầu theo DESIGN.md v0, 20 artboard cho khung xương `02`; đổi sang shadcn/ui + Lucide rồi sang phong cách Chibi / Playful 3D-Tactile (prototype ở `docs/design/prototypes/chibi-buttons`).
2. Sau rà soát BRD v0.5: C-07, N-01, T-01 nhân bản, T-02 bản sửa của quiz đã xuất bản, T-05 xác nhận loại người tham gia, T-06 danh sách người tham gia, T-09 báo cáo phiên live, G-02, S-02 từ mã QR, S-10, A-02 menu/đổi vai trò/loại khỏi tổ chức.
3. Sau khi chốt Q11 đến Q13: email E-01..E-04, T-05 live lớp và ẩn nhân vật (RB-42), S-10 phòng đã bắt đầu, G-01..G-07 bản desktop, S-11 Lớp của tôi.
4. Đợt rà soát toàn bộ cuối ngày: bổ sung trạng thái đang tải, lỗi, rỗng, không có quyền cho mọi màn có dữ liệu từ máy chủ (mục 3), thống nhất thuật ngữ, bỏ mã BRD khỏi chữ hiển thị cho người dùng (chỉ còn ở Cover và Foundations), sửa nút nhỏ về 36px (desktop) và 44px (mobile), chữ trên nút màu luôn là mực đậm.

## 2. Token và cách dựng

- Biến CSS khai báo trong `<helmet>` của mỗi artboard đúng tên `DESIGN.md` §2: `--ink --bg --dots`, mặt/bóng nút `--c-primary --c-primary-shade …`, semantic `--success --warning --danger --info --live` (+ `-bg`), `--choice-a..d` (+ `-shade`, `-bg`), `--host-*`, bán kính `--radius-sm/md/lg/xl` (12/16/20/24), `--depth`. Sang code giữ nguyên tên: `libs/shared/ui/src/styles/tokens.css` (token) và `clay.css` (class dùng chung).
- Chữ: Baloo 2 là họ chữ duy nhất (đủ dấu tiếng Việt, bold không vỡ dấu) qua Google Fonts; desktop 15px, mobile 16px (root có class `m`); số lớn bật `tabular-nums`.
- Thành phần dùng chung là class CSS trong helmet theo công thức Chibi (`DESIGN.md` §3b): `.btn` (viền 3px ink, bóng cứng 6px, lún khi `:active`; biến thể primary, secondary, ghost, danger, dark cho host, success, purple), `.input` (viền 3px, bo 16), `.card` (bo 24, bóng cứng), `.badge` (pill viền 2px), `.choice` (thẻ lựa chọn với vòng chữ A–D), `.table`, `.tabs`/`.tab`, `.chip`, `.bar`, `.navitem`, `.skel` (khung tải), `.scrim` + hộp thoại làm mờ nền, `.tabbar`. Icon Lucide inline nét 2.5. Bố cục bằng flex/grid inline để chỉnh được trên canvas.
- Màu theo vai trò: class `role-teacher | role-learner | role-guest | role-admin` đổi `--c-primary`, `--primary`, `--accent`, `--secondary`; nhãn vai trò (`role-badge`) hiện ở thanh bên (desktop) và thanh tiêu đề (mobile). Vàng: Giáo viên và trang chung; xanh lá: Người học; xanh ngọc: Khách; tím: Quản trị tổ chức. I-01 và I-02 (người được mời, chưa chắc thuộc tổ chức) dùng nhãn "Tổ chức" màu tím.
- Shell: Teacher và Learner desktop (thanh bên 256px + nội dung, root co giãn), Host (1280 × 720 nền `--host-bg`, chữ từ cỡ h2 trở lên), Guest/Learner mobile (360 × 780, tiêu đề 52px, thanh hành động hoặc tab ở đáy).
- Nhân vật: SVG xuất từ `LobbyJoin.tsx` (prototype `chibi-buttons`); đổi nhân vật thì dựng lại bằng bộ sinh.
- Nguồn sinh: bộ script Python trong phiên Claude Code (`scratchpad/aquora-design/gen/*.py`, không commit). Muốn dựng lại hàng loạt, nhờ Claude trong phiên có canvas; muốn sửa lẻ, sửa thẳng trên canvas rồi báo để cập nhật `DESIGN.md`.

## 3. Độ phủ trạng thái

Ký hiệu như `02` §4: R rỗng, L đang tải, E lỗi, O mất kết nối hoặc đang đồng bộ, K đã khóa, D không có quyền. Mọi trạng thái nêu ở cột "Trạng thái" của `02` §4 đều có artboard (kiểm tra bằng bộ audit render: 228 artboard, 0 lỗi tràn hoặc cắt chữ, không có liên kết chết).

| Nhóm             | Màn hình và trạng thái đã có artboard                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chung            | C-01 mặc định, lỗi (mobile và web) · C-02, C-03, C-04, C-05 mặc định và lỗi · C-06 không có quyền, 404 · C-07 mặc định, đổi tổ chức, mobile, người học desktop, đang tải, lỗi · N-01 mặc định, rỗng, đang tải, lỗi, desktop (giáo viên và người học) · E-01..E-04.                                                                                                                                                                                                                     |
| Giáo viên        | T-01 mặc định, R, L, E, nhân bản · T-02 mặc định, R, L, E, O, bản sửa · T-03 còn lỗi, hợp lệ · T-04 mặc định, giao bài, tự động, E · T-05 mặc định, R, L, O, tự động, loại người tham gia, live lớp, ẩn nhân vật · T-06 mặc định, O, K, xác nhận chuyển/kết thúc, danh sách, tự động · T-07 mặc định, L, ẩn nhân vật · T-08 mặc định, R, L, E, xác nhận đóng, đã đóng · T-09 mặc định, theo câu, R, L, E, báo cáo live · T-10, T-11 mặc định, R, L, E · T-12 mặc định, R, L, E, mã QR. |
| Khách live       | G-01 mặc định, lỗi · G-02 mặc định, tự động, O, bị loại · G-03 mặc định, đã nhận, O, tự động (3 bản) · G-04 hết giờ, chờ, O, tự động đã xong · G-05 mặc định, L · G-06 đang khôi phục, hết hạn · G-07 đã kết thúc, đang chạy; mỗi màn có bản desktop.                                                                                                                                                                                                                                  |
| Người học        | S-01 mặc định, R, L, E · S-02 mặc định, mã sai, đã vào, từ mã QR · S-03 tiếp tục, bắt đầu, L, E, D · S-04 mặc định, L, E, O, bị chốt · S-05 xác nhận nộp, nộp chưa được · S-06 · S-07 mặc định, L, E, D · S-08 · S-09 mặc định, R, L · S-10 mặc định, D, đã đóng · S-11 mặc định, đã lưu trữ, R, L, E; mỗi màn có bản desktop.                                                                                                                                                         |
| Quản trị tổ chức | A-01 mặc định, E · A-02 mặc định, R, L, E, menu, đổi vai trò, loại khỏi tổ chức · A-03 mặc định, E · I-01 chờ, đã chấp nhận, hết hạn · I-02 kích hoạt, hết hạn.                                                                                                                                                                                                                                                                                                                        |

## 4. Luồng link

Các artboard có nút chính được nối với nhau bằng link (Play trên canvas): C-01 → G-01 → G-02 → G-03 → …; T-01 → T-02 → T-03 → T-04 → T-05 → T-06 → T-07 → T-09; S-01 → S-03 → S-04 → S-05 → S-06; S-11 → S-10; A-02 → A-03; I-02 → I-01. Chuông thông báo nối tới N-01 và mục Tài khoản nối tới C-07 ở Teacher và Learner. Đây là luồng thử cho KPI-04/05 mà Figma bridge không làm được.

## 5. Quy tắc nghiệp vụ đã thể hiện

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
| Lựa chọn phân biệt không chỉ bằng màu (NFR-05)                                         | Ô đáp án: chữ cái + hình (tròn, vuông, tam giác, thoi) + màu; dùng ở mọi màn hình có lựa chọn.                                                   |
| Mất mạng không im lặng (BR-GST-02, NFR-04)                                             | Băng mất kết nối và trạng thái lưu lỗi ở G-02/G-03/S-04/T-02/T-05/T-06 offline; nút Nộp vô hiệu khi chưa lưu được.                               |

Ngoài bảng trên:

- T-06 xác nhận chuyển câu sớm nêu rõ số người chưa trả lời và không hoàn lại thời gian; chế độ tự động theo dõi tiến độ từng người (BR-LIV-03).
- T-05 có công tắc ẩn nhân vật trên màn chiếu (RB-42) và hộp loại người tham gia (RB-41); không lọc tên tự động.
- Nhân vật chỉ xuất hiện ở vào phòng, sảnh chờ và leaderboard (BR-GST-05); cả live mở và live lớp dùng chung.
- Hộp mã QR cỡ lớn làm mờ nền phía sau vì nền có dữ liệu cá nhân.
- S-08 nêu rõ câu nào vừa được cập nhật ở thiết bị khác; A-03 xem trước TH1/TH2 cho từng email trước khi gửi; I-01 nhắc không bắt buộc tham gia tổ chức (BR-ORG-04).
- Hạn liên kết trong email, chủ dự án chốt 04/11/2026 theo đề xuất: lời mời và kích hoạt 7 ngày (RB-32), xác minh email 24 giờ, đặt lại mật khẩu 30 phút.

## 6. Chưa làm và cần nhóm kiểm tra

- Đã review và chốt ngày 10/11/2026 (`07-design-v2-review.md`): canvas không có comment; `DESIGN.md` lên v1.0. Comment mới thì ghi ngay trên artboard, xử lý theo quy trình ở `README.md`.
- Không làm bản tablet 768 (đã chốt, NFR-05 chỉ yêu cầu desktop từ 1024px cho giáo viên); từ 1100px trở xuống, thanh bên thu còn 208px, bảng thu lề ô và cuộn ngang trong thẻ thay vì cắt cột; đã kiểm tra mọi artboard co giãn ở 1024px. Ô nhập đáp án của T-02 vẫn cắt chữ ở đáp án dài (ô một dòng, cuộn khi sửa); chủ sản phẩm chấp nhận cho MVP ngày 10/11/2026.
- Giá và thanh toán Enterprise dùng dữ liệu mẫu (chủ dự án chốt 04/11/2026): thẻ gói ở A-01 ghi 2.400.000 đ / năm, tối đa 200 thành viên kèm chú thích là dữ liệu mẫu; chưa có bước thanh toán, tạo tổ chức xong là dùng ngay. BRD chưa có mô hình doanh thu nên khi chốt giá thì đổi copy.
- Sửa design trên canvas này rồi cập nhật `DESIGN.md`.
- Q10 đến Q13 đã đóng ở BRD v0.5: phong cách chibi và nhân vật tự vẽ được phép (CON-04); nhân vật chỉ trong phiên live; giáo viên ẩn được nhân vật trên màn chiếu; tự động chuyển câu áp dụng cho live mở và live lớp; giáo viên tự loại người tham gia.

## 7. Frontend dựng từ canvas

Ngày 06/11/2026 đã dựng frontend `apps/web` từ canvas này (Next.js, React, Tailwind, Lucide; dữ liệu mẫu, chưa có API). Quan hệ giữa canvas và code:

| Canvas                                                                                                             | Code                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Token trong `<helmet>` và class `.btn`…                                                                            | `libs/shared/ui/src/styles/tokens.css`, `clay.css` (cùng tên biến và class)                                                                                           |
| Shell (Teacher, Learner, Host, Guest)                                                                              | `apps/web/src/shells` (một khung responsive thay cho cặp artboard mobile 360 và desktop 1280)                                                                         |
| Thành phần (nút, ô nhập, nhãn, lựa chọn)                                                                           | `libs/shared/ui/src`; nhân vật SVG ở `Character.tsx` (xuất từ `LobbyJoin.tsx`)                                                                                        |
| Màn hình và trạng thái                                                                                             | `apps/web/src/screens/<nhóm>` (route ở `src/app`): common (C, N, E), teacher (T-01 đến T-04, T-08 đến T-12), live (T-05 đến T-07, G, S-10), learner (S), admin (A, I) |
| Trạng thái rỗng, tải, lỗi, mất kết nối                                                                             | `useMockQuery` và bảng Demo trong app (ép trạng thái để xem từng artboard tương ứng)                                                                                  |
| Dữ liệu mẫu HCMUS (CSC10004 · Nhóm 2, email `@hcmus.edu.vn`, PIN 482 913), canvas và code giống nhau từ 21/11/2026 | `apps/web/src/mock/seed.ts`                                                                                                                                           |

Khi canvas và code lệch nhau thì `DESIGN.md` thắng; sửa theo thứ tự canvas, `DESIGN.md`, code.
