# DESIGN.md — Classail (IAP)

Trạng thái: **v3.0 "Biển", đã chốt** ngày 30/11/2026, chủ sản phẩm Đinh Hoàng Nam duyệt (SCRUM-228). Hướng hình ảnh: **Biển** cho khu làm việc (nền cát trắng, chữ mực biển, nhiều tầng xanh, nút nổi cho hành động chính; theme "Sóng biển & cát trắng" chốt 01/12/2026, §2b) và **Sân khấu biển đêm** cho màn chiếu và lúc chơi live. Không gradient. Lịch sử: v0.1 kiểu shadcn/ui trung tính; v1.0 Chibi / Playful 3D-Tactile chốt 10/11/2026; v2.0 Đất sét + Sân khấu chốt 17/11/2026; v3.0 thay v2.0 ngày 30/11/2026 vì tên Classail gắn với biển (aqua, biển kiến thức) và chủ dự án muốn màu chính là xanh dương (quyết định ở §11).

Nguồn thiết kế là canvas Claude Design "Aquora Design" (https://claude.ai/artifact/4K2dvcH2knZaUCUCm4wo1J, bản 77; bản xem chỉ đọc các màn Web, Mobile ở https://design.classail.live/): 275 artboard ở 8 page (Chung, Giáo viên, Phòng Live, Người học, Quản trị tổ chức, Quản trị nền tảng, Dạng câu hỏi, Thương hiệu), đã vẽ khớp code ngày 30/11/2026. Page Thương hiệu (dọn ngày 09/12/2026, canvas bản 132) chỉ còn các bản chốt 09/12/2026: chữ, nền, logo (từ 23/12/2026 là buồm bốn ô, artboard `Logo-Sail-2312`, canvas bản 188), dải sóng hình học, thuyền gấp phẳng (`Doodle-Boat-0912`), bộ hình minh hoạ khối phẳng (từ 23/12/2026, artboard `Ill-Flat-2312`, canvas bản 192) và mẫu nút (`Buttons-0912`). Các bảng cũ `Brand`, `Buttons` và sáu bảng vẽ tay `Doodle-*` đã gỡ, còn trong lịch sử phiên bản canvas (bản 130, 131). Đây là nguồn sự thật dùng chung cho canvas, code và mọi agent AI sinh UI trong repo. Mọi thay đổi design đi theo thứ tự: sửa trên canvas → cập nhật file này → sửa code. CON-04 (BRD Q10): không sao chép tài sản nhận diện của sản phẩm khác, nhân vật và hình vẽ tự vẽ được phép.

## 1. Sản phẩm và không khí

Classail là nền tảng quiz cho lớp học Việt Nam: giảng viên soạn quiz rồi tổ chức **trực tiếp** (PIN, timer, bảng xếp hạng cuối phiên) hoặc **giao bài** cho lớp làm tự do. Bề mặt: khu làm việc giảng viên và quản trị (desktop), người học (mobile 360 và desktop), khách live (mobile 360 và desktop, không đăng nhập), màn chiếu của host, email hệ thống (640).

Hai không khí, một hệ token:

- **Biển** cho chỗ làm việc hằng ngày (soạn quiz, theo dõi bài, làm bài tự do, trang chung, quản trị). Nền cát trắng, chữ mực xanh biển rất đậm, nhiều tầng xanh cho từng việc: xanh sóng cho nút chính, xanh trời cho tiến độ, nước nông cho nhãn và dải thông tin; mục đang chọn ở thanh bên là viên trắng viền cát. Thẻ trắng viền cát, bóng cứng lệch màu cát; ba màn chính có dải sóng ở đầu trang (§2b). Hành động chính của màn là **nút nổi** (viền mực, bóng đặc phía dưới, bấm thì lún), nhiều nhất một nút mỗi màn; nút phụ là nút phẳng viền cát.
- **Sân khấu biển đêm** cho lúc chơi live và màn chiếu (host T-05 đến T-07; khách G-01 đến G-07; người học khi vào live lớp). Nền gần đen, thẻ xanh đậm, chữ kem, số rất to. Bốn đáp án là bốn khối màu đặc.

Giữ kỷ luật của lớp học: một điểm nhấn mỗi màn, con số đang chạy (PIN, timer, số người) là thứ lớn nhất, nội dung câu hỏi luôn rõ hơn trang trí.

Không sao chép Wayground / Quiz.com / Kahoot: không dùng lại nhân vật, meme phản hồi, tên màu đáp án hay confetti của họ. Nhân vật của người tham gia (§3c) chỉ xuất hiện ở lúc vào sảnh, sảnh chờ và bảng xếp hạng. Nhãn A–D phân biệt bằng chữ cái; màu chỉ là phụ.

## 2. Màu

Biển là giá trị mặc định ở `:root`; chế độ Tối là `data-theme="dark"` ở `<html>`; Sân khấu là class `theme-stage` ở phần tử gốc của màn live. Cả ba ghi đè cùng bộ token nên component không cần biến thể riêng. Chỉ dùng tên token trong code, không viết hex cho nền hay chữ.

Bảng xanh (dùng trực tiếp khi cần đúng một tầng): `sea-ink #043042`, `sea-deep #0B5471`, `sea-mid #1478A0`, `sea-sky #1D9BCD`, `sea-wave #40C2FB`, `sea-foam #B1E3FD`, `sea-steel #85B7D6`, `sea-mist #C2DAEA`; cát `sand #DEC6A2` / `on-sand #443B2C` (chỉ cho ảnh đại diện chữ cái, không dùng cho nhãn hạn hay trạng thái); san hô `coral #E4572E`.

| Token                         | Biển (Sáng)                             | Biển tối (`data-theme=dark`)          | Sân khấu (`theme-stage`)              | Dùng cho                                                                              |
| ----------------------------- | --------------------------------------- | ------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------- |
| `bg`                          | `#FFFCF5` cát trắng                     | `#061822`                             | `#010F18`                             | Nền trang, màu phẳng.                                                                 |
| `surface`                     | `#FFFFFF`                               | `#0C2533`                             | `#0B1F2B`                             | Thẻ, bảng, ô nhập, nền nút phẳng (Sân khấu: nút phẳng nền trong suốt).                |
| `muted`                       | `#EFE8DC`                               | `#12303F`                             | `#10283A`                             | Ray tab, hàng bảng và nút phẳng khi hover, skeleton, nền phụ.                         |
| `border` / `border-strong`    | `#E8D9BC` / `#D9CDB8`                   | `#23465A` / `#2F5970`                 | `#334D5D` / `#3F5F72`                 | Viền cát: thẻ, ô nhập, kẻ bảng, header, footer / viền thanh tab, viền 1px nút phẳng.  |
| `ink`                         | `#043042`                               | `#F6F0E7`                             | `#F6F0E7`                             | Chữ chính.                                                                            |
| `text-muted`                  | `#565A61`                               | `#A9C6D8`                             | `#A9C6D8`                             | Chữ phụ, nhãn (6,8:1 trên cát trắng, 6,1:1 trên thanh bên cát).                       |
| `text-subtle`                 | `#6B6E74`                               | `#8CA3B2`                             | `#86A0B0`                             | Placeholder, chữ xám nhạt. Màu đặc, không dùng `opacity`.                             |
| `primary`                     | `#0B5471`                               | `#7FD3FB`                             | `#40C2FB`                             | Liên kết, nút ghost, tiêu đề thương hiệu.                                             |
| `ring`                        | `#1D9BCD` ở 35%                         | `#40C2FB` ở 45%                       | `#40C2FB` ở 45%                       | Quầng focus ô nhập; viền focus nút, lựa chọn dùng `primary`.                          |
| `c-primary` / `on-primary`    | `#40C2FB` / `#043042`                   | như Sáng                              | `#40C2FB` / `#010F18`                 | Mặt nút chính Sóng.                                                                   |
| `c-primary-shade`             | `#1478A0`                               | như Sáng                              | `#1478A0`                             | Bóng đặc của nút Sóng.                                                                |
| `role-bg` / `role-ink`        | `#C2DAEA` / `#0B5471`                   | `#40C2FB` 16% / `#8FD8FB`             | `#40C2FB` 14% / `#40C2FB`             | Icon mục đang chọn ở menu, tab bar, chip đang bật, nút Trời đang bật, nhãn "Tổ chức". |
| `btn-edge`                    | `#043042`                               | `#010F18`                             | `#010F18`                             | Viền và vành bóng của nút nổi.                                                        |
| `c-danger` / `c-danger-shade` | `#FFB8A6` / `#E4572E`, chữ `#043042`    | như Sáng                              | như Sáng, chữ `#010F18`               | Nút San hô: xác nhận Xoá, Loại khỏi phòng.                                            |
| `c-disabled` / `on-disabled`  | `#EDEFF0` / `#6B7275`, viền `#9BA3A8`   | `#1A3442` / `#8AA6B6`, viền `#2F5970` | `#10283A` / `#7F9AAB`, viền `#334D5D` | Nút vô hiệu, cả nút nổi và nút phẳng (viền `disabled-edge`).                          |
| `success` / `-bg`             | `#166534` / `#DCFCE7`                   | `#86EFAC` / 14%                       | `#86EFAC` / 12%                       | Đã lưu, Đã nộp, Đã chấm, Đã xuất bản, ô Đúng.                                         |
| `warning` / `-bg`             | `#92400E` / `#FEF3C7`                   | `#FCD34D` / 14%                       | `#FCD34D` / 14%                       | Chờ duyệt, chưa lưu được, bị chốt khi đóng, mất kết nối.                              |
| `danger` / `-bg`              | `#B3261E` / `#FDE3E0`                   | `#FF9F8A` / 15%                       | `#FFB8A6` / 14%                       | Lỗi, ô nhập sai, chữ nút phẳng mở hộp phá huỷ.                                        |
| `info` / `-bg`                | `#043042` / `#EAF3F9`                   | `#8FD8FB` / 14%                       | `#40C2FB` / 12%                       | Thông báo trung tính, Đang chờ, Đang mở.                                              |
| `neutral` / `-bg`             | `#565A61` / `#EFE8DC`                   | `#A9C6D8` / 7%                        | `#A9C6D8` / 8%                        | Nháp, Đã đóng, Đã kết thúc.                                                           |
| `live` / `-bg`                | `#A8320F` / `#FDE3E0`                   | `#FF9F8A` / 15%                       | `#FFB8A6` / 14%                       | Vùng đang chạy duy nhất của màn: timer, nhãn Đang chạy.                               |
| `notify` / `on-notify`        | `#C2410C` / `#FFFFFF`                   | như Sáng                              | như Sáng                              | Số chưa đọc trên chuông thông báo, chữ 12px (5,2:1).                                  |
| `rank-top` / `on-rank-top`    | `#FBBF24` / `#043042`                   | như Sáng                              | như Sáng                              | Vòng tròn 28px của hạng 1–3 bảng xếp hạng (`RankMark`).                               |
| `choice-a..d`                 | `#40C2FB` `#FFB8A6` `#FFD27A` `#A8E87A` | như Sáng                              | như Sáng, chữ `on-choice #010F18`     | Biển: nền ô chữ cái A–D. Sân khấu: mặt cả khối đáp án.                                |

Quy tắc:

- Không gradient ở bất kỳ đâu: nền, mặt nút, thanh tiến độ, chữ, logo.
- **Vai trò bằng màu + biểu tượng, không nhãn chữ** (chốt 01/12/2026). Khung làm việc vẫn dùng chung bảng xanh (`role-bg`, `role-ink`; các class `role-*` ở gốc màn không ghi đè màu). Riêng dấu hiệu vai trò có màu và biểu tượng lucide riêng (token `--role-<vai trò>-bg/-fg/-ink`, `ui/Badge.tsx`):

  | Vai trò           | Sáng (nền, chữ trắng) | Tối và Sân khấu (nền / biểu tượng) | Biểu tượng       |
  | ----------------- | --------------------- | ---------------------------------- | ---------------- |
  | Người học         | `#0B5471`             | `#40C2FB` 18% / `#B1E3FD`          | `graduation-cap` |
  | Giảng viên        | `#4338CA`             | `#818CF8` 22% / `#C7D2FE`          | `presentation`   |
  | Quản trị tổ chức  | `#7E22CE`             | `#C084FC` 22% / `#E9D5FF`          | `shield-check`   |
  | Khách             | `#52525B`             | `#D4D4D8` 16% / `#E4E4E7`          | `user`           |
  | Quản trị nền tảng | `#B45309`             | `#FBBF24` 20% / `#FDE68A`          | `crown`          |

  Tài khoản thường không còn huy hiệu vai trò từ đợt 1 của mục Nhóm (§3b): một người vừa dạy vừa học nên vai trò xét theo từng nhóm. Phần dưới áp dụng cho quản trị tổ chức, quản trị nền tảng và phòng Live. Máy tính: ảnh đại diện ở chân thanh bên (và ở menu tài khoản đầu trang) nền màu vai trò, chữ trắng, huy hiệu 18px nền trắng chứa biểu tượng ở góc dưới phải (`RoleAvatar`); nút tài khoản có `aria-label` "Tài khoản: <tên>, <vai trò>", `title` "Vai trò: <vai trò>". Điện thoại và phòng Live của người tham gia: ô tròn 28px màu vai trò chứa biểu tượng, `role="img"`, `aria-label` "Vai trò: …" (`RoleDot`); riêng đầu trang mobile của người học không có ô này, vai trò chỉ hiện ở huy hiệu ảnh đại diện trong drawer. Tên vai trò bằng chữ chỉ còn ở Cài đặt → Tài khoản. Trang lời mời giữ nhãn chữ "Tổ chức" (ngữ cảnh tổ chức, không phải vai trò). Màu vai trò không dùng một mình (WCAG 1.4.1) và tránh xanh lá, cam đỏ của trạng thái; hổ phách của Quản trị nền tảng do chủ dự án chọn. Tài khoản soạn quiz ngoài tổ chức ("Cá nhân") dùng màu, biểu tượng của Giảng viên; trang `/platform` hiện vai trò Quản trị nền tảng.

- Chữ trên mặt nút nổi sáng (Sóng, San hô) là `sea-ink`; chỉ nút Khơi (`sea-deep`) dùng chữ trắng. Nút phẳng chữ `ink`.
- Bảng màu "Biển + nhấn" (chốt 01/12/2026): mọi cặp chữ / nền ở bảng trên đạt ≥ 4,5:1 ở cả Sáng, Tối và Sân khấu. Màn hình không viết lại mã màu ngữ nghĩa (kể cả làm giá trị dự phòng trong `var()`); dùng token hoặc `Badge tone`.
- Trạng thái và lỗi không bao giờ chỉ thể hiện bằng màu: luôn có chữ, nhãn có chấm tròn hoặc icon (NFR-05).
- Mỗi màn có nhiều nhất **một** vùng dùng `live`: timer khi có câu hỏi, nhãn Đang chạy. PIN ở sảnh dùng `ink` (chữ kem trên Sân khấu, chốt 09/12/2026: máy chiếu làm nhạt màu, san hô nhạt dễ đọc nhầm thành màu lỗi).
- Người dùng chọn Sáng, Tối hoặc Theo máy ở hộp Cài đặt, mục Giao diện (mở từ menu tài khoản; F55, RB-97); Sân khấu khai báo sau nên màn live không đổi theo lựa chọn này.

## 2b. Theme "Sóng biển & cát trắng"

Chủ dự án chốt ngày 01/12/2026 ("Chốt theme này, áp cho toàn web"; canvas bản 97, bỏ hạt chấm ở bản 100). Áp cho mọi màn web nền sáng (trừ sân khấu Live), cả màn điện thoại vì token dùng chung. Màu thương hiệu, nút nổi, màu ngữ nghĩa (§2) và chữ phụ `#565A61` giữ nguyên.

| Chỗ dùng                   | Token (Sáng)                          | Giá trị                                                    |
| -------------------------- | ------------------------------------- | ---------------------------------------------------------- |
| Nền trang                  | `bg`                                  | `#FFFCF5` cát trắng                                        |
| Thanh bên                  | `side-bg`, `side-border`              | `#F7EFDF` trơn (không họa tiết), viền phải 1,5px `#E8D9BC` |
| Mục thanh bên khi rê chuột | `side-hover`                          | `#EFE3CB`                                                  |
| Mục thanh bên đang chọn    | `side-active-bg`, `-line`, `-ink`     | trắng, viền 1,5px `#E8D9BC`, chữ `#043042`, không vạch     |
| Mục hộp Cài đặt đang chọn  | `nav-plain-active-bg`                 | nền cát `#F7EFDF`, cùng viền; rê chuột `row-hover`         |
| Thẻ, thẻ bài được giao     | `shadow-card` (`border`, `card-drop`) | bo 18, viền 1,5px `#E8D9BC`, bóng cứng `5px 5px 0 #EFE3CB` |
| Ô nhập                     | `shadow-inset-input`                  | viền `#E8D9BC`, nền trắng                                  |
| Dòng bảng                  | `border`, `row-hover`                 | kẻ nét đứt `#E8D9BC`; rê chuột `#FBF6EA`                   |
| Header trang công khai     | `bg`, `border`                        | nền `#FFFCF5`, viền dưới 1px `#E8D9BC`                     |
| Footer                     | `border`                              | viền trên 1,5px nét đứt `#E8D9BC`                          |

**Dải sóng** (`ui/WaveBand.tsx`), chỉ 2 chỗ: Trang chủ C-01 (máy tính) và đầu email E-01…E-04. T-01 và S-01 bỏ dải sóng khi chuyển sang đầu trang năm tab (đợt 1 của mục Nhóm, §3b). Đây là hình vẽ đã chốt, không phải gradient trang trí; không thêm ở màn khác.

- Dựng chung (sóng hình học, chốt 09/12/2026, artboard `WaveBand-Geo-0912`): nền `sea-deep` `#0B5471`; đáy là 3 lớp nước `#1478A0`, `#40C2FB`, `#CDEFF8` và lớp cát màu `bg` (Tối `#061822`, nước giữ màu). Mép trên mỗi lớp là chuỗi cung tròn bán kính 200, dây cung 120, lần lượt lồi lên (`a200 200 0 0 1 120 0`) và võng xuống, nối trơn ở điểm uốn; chu kỳ 240px, nhô và võng 9,2px quanh đường giữa. Khung cao 150 (C-01): đường giữa y 40, 68, 96, cát 124. Mỗi lớp lùi 1/4 chu kỳ và bắt đầu bằng cung lồi tại x = −lệch pha (0, 60, 120, cát 180). Sóng lặp ngang bằng `<pattern>` rộng 240, không kéo giãn, nên cung tròn ở mọi bề rộng. Gợn trắng: 6 nửa vòng tròn r 3, nét trắng 2,5 đầu tròn (cùng dáng sóng của logo 09/12), mỗi chu kỳ một gợn từ x = 42 + 240k, nằm giữa lớp `#40C2FB`. Không còn viền trắng mép cát hay đường bọt chấm đứt. Thuyền gấp phẳng của logo 09/12 (không ô, không sóng, `PaperBoat`; chưa đổi theo logo buồm bốn ô) trôi trên sóng, nghiêng −6°. Chữ: dòng chào `sea-foam` `#B1E3FD` 14px (6,1:1), tiêu đề trắng (8,3:1), lời dẫn `sea-shallow` `#CDEFF8` (6,9:1). Nút đặt trên nền biển có vòng focus trắng; chuông là nút tròn trắng.
- C-01: dải ngay dưới header, "Vào phòng" 56px và lời dẫn; hai thuyền (92px trái nghiêng −7°, 56px phải lật ngang nghiêng 6°, đặt theo artboard `WaveBand-Geo-0912`); sóng cao 150; thẻ nhập mã rộng 560 (đã đăng nhập 480), viền mực 2px, bóng cứng `6px 6px 0 #043042`, lấn xuống phần cát 112px. Phần dưới là nền cát trơn.
- Đầu email: ảnh 600 × 140 (`public/email/header.png`, bản 2x, dựng từ `email-header.svg` của tệp thiết kế 09/12 sau khi đổi chữ thành đường nét; 23/12 thay vùng logo bằng `lockup.svg` buồm bốn ô) nền `#0B5471`; logo kèm chữ ở (32, 22): ô 42px giữ màu xanh khơi như bản thường (hoà vào nền biển, chỉ thấy buồm bốn ô và thân), chữ "Classail" 28px Be Vietnam Pro 700, −0.02em, chấm i hình buồm, màu `#F6F0E7`; thuyền gấp phẳng 64px cách phải 44, cách đáy 26, nghiêng −6°; sóng cung tròn khung 80 ở đáy (đường giữa y 14, 32, 50, 66), lớp cát `#FFFFFF` nối liền thân email trắng. Khung email viền 1,5px `#E8D9BC`, bóng cứng `#EFE3CB`, chân email ngăn bằng nét đứt (`docs/operations/email.md`).

Chưa áp:

- Chế độ Tối chưa vẽ: giữ token tối (thanh bên `surface`, viền `border-strong`, thẻ viền mảnh); dải sóng giữ màu nước, lớp cát lấy `bg` tối.
- Điện thoại chưa có thiết kế dải sóng: C-01 dưới 1024px giữ đầu trang thường.
- Quản trị tổ chức (A-02) và Quản trị nền tảng (X-01) chỉ đổi nền và bề mặt, không có dải sóng.

## 2c. Chủ đề Phòng Live

Chủ dự án duyệt ngày 24/12/2026 (artboard `Live-Themes-2412`; BRD mục 7.11). Phòng Live vẫn là Sân khấu, nhưng mỗi phiên mặc một chủ đề theo mùa, ngày lễ hoặc dùng quanh năm. Máy chủ quyết định chủ đề; web chỉ vẽ mã nhận được, không tự tính theo ngày.

- **Nơi áp dụng:** mọi màn host và người tham gia khi đã vào phòng: sảnh chờ, câu hỏi, đáp án, kết quả, bảng xếp hạng, kết thúc, mất kết nối. Trang vào phòng, Tự chơi, đồng hồ phòng thi và Trò chơi giữ Biển đêm, không có icon trượt.
- **Màu:** gốc màn là `theme-stage` kèm `data-live-theme="<MÃ>"`. Mỗi chủ đề chỉ khai báo bảy token; các token còn lại của Sân khấu suy ra từ bảy màu này ở một khối chung trong `tokens.css`. `DEEP_SEA` là Sân khấu gốc.
- **Không đổi theo chủ đề:** bốn màu đáp án A–D và chữ cái, màu trạng thái (`success`, `warning`, `danger`, `live`), bố cục, cỡ chữ.
- **Tương phản:** chữ trên nền, thẻ và nhãn từ 4,5:1 ở mọi chủ đề, kể cả khi icon nền nằm sau chữ. `liveThemes.test.ts` tính thẳng từ `tokens.css`, chủ đề mới tự được kiểm.

| Chủ đề            | Mã              | `bg`      | `surface` | `border`  | `ink`     | `text-muted` | `primary` | `live-c2` |
| ----------------- | --------------- | --------- | --------- | --------- | --------- | ------------ | --------- | --------- |
| Biển đêm          | `DEEP_SEA`      | `#010F18` | `#0B1F2B` | `#334D5D` | `#F6F0E7` | `#A9C6D8`    | `#40C2FB` | `#40C2FB` |
| Xuân              | `SPRING`        | `#30122A` | `#43203B` | `#7D4C70` | `#FFF1F7` | `#E5BDD3`    | `#FFB0D0` | `#BDE88E` |
| Hạ                | `SUMMER`        | `#07344F` | `#0E4565` | `#3F7898` | `#F1FAFF` | `#B5D9EA`    | `#FFD95A` | `#7FE0F5` |
| Thu               | `AUTUMN`        | `#371A07` | `#4C290F` | `#855A36` | `#FFF3E6` | `#E8C5A5`    | `#FFB066` | `#FFDD8A` |
| Đông              | `WINTER`        | `#142A42` | `#203A55` | `#4F6F90` | `#F2F8FF` | `#BCD2E8`    | `#BFE3FF` | `#F6F0E7` |
| Tết Nguyên đán    | `TET`           | `#4B0810` | `#63151C` | `#A04A4B` | `#FFF3E2` | `#F2C3B8`    | `#FFD35E` | `#FF9FB4` |
| Năm mới           | `NEW_YEAR`      | `#14121C` | `#25222F` | `#5C5770` | `#FBF8FF` | `#CCC6DC`    | `#FFE08A` | `#8FE3F5` |
| Giỗ Tổ Hùng Vương | `HUNG_KINGS`    | `#26220C` | `#39341A` | `#746A3A` | `#FBF6E2` | `#D9CFA2`    | `#E6C767` | `#B9D07E` |
| Mừng đại lễ       | `NATIONAL_DAYS` | `#0D1E3C` | `#1A2E50` | `#4A628C` | `#F5F7FF` | `#BECDE8`    | `#FFDF3D` | `#FF9A8C` |
| Tết Trung thu     | `MID_AUTUMN`    | `#2A1145` | `#3B2059` | `#6F5096` | `#FBF2FF` | `#D8C2EC`    | `#FFC24F` | `#FF9C8A` |
| Nhà giáo Việt Nam | `TEACHERS_DAY`  | `#12372F` | `#1E4A40` | `#4F8374` | `#F6FBF3` | `#BEDACD`    | `#FFBBA8` | `#FFE29A` |
| Giáng sinh        | `CHRISTMAS`     | `#0A3022` | `#164233` | `#4C7F6A` | `#FFF8EA` | `#BFDCCB`    | `#FFD66E` | `#FF9D92` |
| Ngày của phụ nữ   | `WOMENS_DAY`    | `#541738` | `#6B274B` | `#A55C80` | `#FFF1FA` | `#EBC1DC`    | `#FFA8DA` | `#FFD9A0` |
| Quốc tế Thiếu nhi | `CHILDRENS_DAY` | `#0B2D66` | `#173D7D` | `#4D74B8` | `#F4F8FF` | `#BFD3F5`    | `#FFE066` | `#FFACCB` |
| Halloween         | `HALLOWEEN`     | `#1B0E26` | `#2E1C3C` | `#64497C` | `#FBF3FF` | `#D2BFE0`    | `#FFA14A` | `#B9E07A` |
| Vũ trụ            | `SPACE`         | `#0D0F2B` | `#191C42` | `#454A85` | `#F3F1FF` | `#BDC0E8`    | `#A9B4FF` | `#A9B4FF` |
| Rừng đêm          | `NIGHT_FOREST`  | `#07190F` | `#10291B` | `#365A45` | `#F2F5E9` | `#AFCDB8`    | `#7FE0A0` | `#7FE0A0` |
| Phòng thí nghiệm  | `LABORATORY`    | `#101416` | `#1D2326` | `#4A5559` | `#F2F6F5` | `#B8C5C7`    | `#5CE6D2` | `#5CE6D2` |
| Bảng đen          | `BLACKBOARD`    | `#17352C` | `#204438` | `#4D7566` | `#FBF8EC` | `#C3D8CC`    | `#FFD98A` | `#FFD98A` |

**Lớp icon nền** (`LiveBackdrop`): ô 560×560 lặp kín màn, 12 chỗ cho 6 icon của chủ đề, nét 1.5, mờ 20%, xen kẽ `primary` và `live-c2`. Lớp trượt từ trên xuống đúng một ô trong 26 giây rồi lặp, chỉ đổi `transform`. Lớp nằm dưới nội dung, không nhận thao tác, trình đọc màn hình bỏ qua; `prefers-reduced-motion` thì đứng yên. Icon lấy từ lucide; thứ lucide không có thì vẽ cùng khung 24×24, nét tròn (`apps/web/src/lib/liveTheme/icons.ts`).

**Chọn chủ đề** (`ThemePicker`): dòng "Chủ đề" ở nhóm Hiển thị của sảnh chờ có ô xem trước 3 icon, tên và chữ Đổi; trên điện thoại dòng này nằm ngay trong thẻ Lối chơi. Hộp chọn rộng 1240, trên cùng là "Tự động theo ngày", dưới là bốn nhóm, mỗi nhóm một hàng ngang để thấy hết mà không cuộn dọc: từ 1180px hai nhóm cạnh nhau, hẹp hơn thì mỗi nhóm một hàng, dưới 640px vuốt ngang trong từng hàng và mở ra ở chủ đề đang chọn. Ô vẽ bằng màu của chính chủ đề đó. Bấm là lưu, cả phòng đổi theo.

## 3. Chữ

Hai họ chữ, cả hai có bộ chữ tiếng Việt, đóng gói bằng Fontsource (`@fontsource/be-vietnam-pro` 400–700, `@fontsource-variable/bricolage-grotesque`) để build không cần mạng; `--font` và `--font-display` ở `tokens.css`.

**Bricolage chỉ dùng cho số lớn (PIN, timer, điểm, số người, hạng) và chữ cái A–D. Mọi tiêu đề và chữ khác dùng Be Vietnam Pro** (chốt 09/12/2026, artboard `Brand-Type-0912`, hướng 3).

- **Be Vietnam Pro** cho mọi tiêu đề (trang, khối, dialog, trạng thái rỗng, tiêu đề trên dải sóng, trang vào, màn khách) và mọi chữ làm việc: thiết kế cho tiếng Việt, dấu rõ ở cỡ nhỏ. Tiêu đề lớn ngoài `h1` (dải sóng T-01 34px, tên S-01 32px, "Vào phòng" C-01 56 / 60, tiêu đề trang đăng nhập) giữ cỡ riêng, cùng đậm 700, chữ khít −2%.
- **Bricolage Grotesque** chỉ cho số lớn đọc từ xa trên màn chiếu (PIN, timer, điểm, số người, số đã trả lời, hạng) và chữ cái A–D trên khối đáp án. Không dùng cho tiêu đề, đoạn văn hay nội dung câu hỏi.

| Token     | Họ / cỡ / dòng                                     | Weight | Dùng cho                                                       |
| --------- | -------------------------------------------------- | ------ | -------------------------------------------------------------- |
| `pin`     | Bricolage 48–112 / 1, cách chữ 4%                  | 800    | PIN trên màn host (màu `ink`). Timer host 96 / 100.            |
| `rank`    | Bricolage, `tabular-nums`                          | 800    | Hạng trên bảng xếp hạng; chữ cái A–D trên khối Sân khấu, host. |
| `display` | Bricolage 56 / 60, `tabular-nums`                  | 700    | Số người, số đã trả lời, điểm tổng, điểm trung bình.           |
| `h1`      | Be Vietnam Pro 28 / 36, chữ khít −2%               | 700    | Tiêu đề trang.                                                 |
| `h2`      | Be Vietnam Pro 20 / 28, chữ khít −1%               | 600    | Tiêu đề khối, dialog, trạng thái rỗng.                         |
| `h3`      | Be Vietnam Pro 17 / 24                             | 600    | Tiêu đề thẻ. Nội dung câu hỏi trên 360 tối thiểu 20 / 29.      |
| `body`    | Be Vietnam Pro 15 / 22 (desktop), 16 / 24 (mobile) | 400    | Chữ thường. Nút 15 / 20 weight 600.                            |
| `body-sm` | Be Vietnam Pro 14 / 20                             | 400    | Bảng, chú thích, mô tả phụ.                                    |
| `label`   | Be Vietnam Pro 14 / 20                             | 600    | Nhãn ô nhập, tiêu đề nhóm. **Không viết hoa toàn bộ.**         |
| `caption` | Be Vietnam Pro 12 / 16                             | 500    | Thời gian, mã môn, nhãn trạng thái.                            |

Không có chữ nào dưới 12px (kể cả chữ trong ô sơ đồ phòng thi, số trên chuông, chữ viết tắt lớp). Dòng chữ ≤ 72 ký tự. Số lớn bật `tabular-nums`. Khi thử font mới, kiểm tra "Ướ, ỡ, ặ, ề, ỵ" ở cỡ nhỏ nhất và đậm nhất.

## 3b. Component

Web dùng bộ component của Classail (React, ở `libs/shared/ui` (`@classail/ui`, dùng chung cho web và trang quản trị), class dùng chung ở `libs/shared/ui/src/styles/clay.css`, token ở `tokens.css`) và icon **Lucide** (`lucide-react`, 16–20px). Tailwind có sẵn cho tiện ích bố cục; không dùng shadcn/ui làm lớp hình ảnh.

**Lớp hành vi (ADR-0011):** component có tương tác phức tạp dựng trên `react-aria-components`: thư viện lo bàn phím, focus, vai trò ARIA; hình vẫn là class của Classail (thư viện không kèm CSS), trạng thái đọc qua `data-*` của thư viện (`data-selected`, `data-focus-visible`, `data-disabled`). Màn hình chỉ import từ `@classail/ui`, không import thẳng thư viện (lint `@nx/enforce-module-boundaries` chặn ở dự án `type:app`). Đã có: `Menu` (`MenuButton`, `MenuItem`, `MenuSeparator`, `SubMenu`), `Tabs`, `Segmented`; tiếp theo Select, ComboBox, Dialog, Table, rồi kéo thả và chọn ngày. Chuỗi dựng sẵn của thư viện (nhãn cho trình đọc màn hình) lấy từ i18n (`a-aria.ts`), ngày và số theo ngôn ngữ đang chọn qua `AriaProvider`.

- **Nút** (`Button`, class `.btn`; mẫu và mọi trạng thái ở artboard `Buttons-0912`, page Thương hiệu, chốt 09/12/2026). Mỗi màn có nhiều nhất **một nút nổi**, là hành động chính của màn; mỗi hộp thoại cũng nhiều nhất một (nút xác nhận). Mọi nút khác là **nút phẳng**. Hai loại cùng cỡ để bố cục không xê dịch: cao 44 (desktop) / 52 (mobile, chữ 16), nhỏ `sm` 36 / 44 (mobile), lớn `lg` 54 / 56 (mobile), nút ở đầu trang mobile giữ 44; bo 12 (sm 10, lg 14); chữ 15/20 weight 600. Focus mọi nút là viền đặc `primary` 3px cách nút 4px (đạt 3:1 trên cả ba nền; `ring` trong suốt không đủ tương phản). Lựa chọn A–D cũng dùng viền này, cách 3px, nên không bị màu khối Sân khấu che.

  - **Nút nổi**: viền 2px `btn-edge`; bóng `0 4px 0 0 <bóng>, 0 4px 0 2px <viền>`; hover nhấc 1px; nhấn lún 4px và bóng thu về 0.
  - **Nút phẳng**: nền `surface` (Sân khấu: trong suốt), viền 1px `border-strong`, chữ `ink`, không bóng, không nhấc, không lún; rê chuột và nhấn nền `muted`. Trời đang bật (`aria-pressed="true"`): nền `role-bg`, chữ `role-ink`, viền trong suốt (vẫn chiếm 1px).

  | Variant       | Tên    | Loại  | Mặt / bóng / chữ                                            | Dùng cho                                                                                                                        |
  | ------------- | ------ | ----- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
  | `primary`     | Sóng   | nổi   | `#40C2FB` / `#1478A0` / `#043042`                           | Nút chính của màn: Vào phòng, Xuất bản, Bắt đầu phiên, Đóng bài, Nộp bài.                                                       |
  | `deep`        | Khơi   | nổi   | `#0B5471` / `#043042` / trắng                               | Thay Sóng khi hành động chính là bước chốt trên nền sáng: Công bố điểm. Không đứng cùng màn với Sóng, không dùng trên Sân khấu. |
  | `danger`      | San hô | nổi   | `#FFB8A6` / `#E4572E` / `#043042`                           | Chỉ là nút xác nhận của hộp thoại phá huỷ: Xoá, Loại khỏi phòng.                                                                |
  | `secondary`   | Bọt    | phẳng | `surface`, viền `border-strong`, `ink`                      | Nút phụ: Huỷ, Quay lại, Sửa bài, Nhập từ file, Chiếu mã QR.                                                                     |
  | `soft`        | Trời   | phẳng | như Bọt; đang bật `role-bg` / `role-ink`                    | Hành động nhẹ, công tắc: Sao chép link, Xem thử, Ẩn câu trả lời.                                                                |
  | `danger-flat` |        | phẳng | như Bọt, chữ `danger`                                       | Nút trên trang mở hộp thoại phá huỷ, kèm icon lucide `trash-2` (Xoá) hoặc `user-x` (Loại).                                      |
  | `quiet`       | Lặng   | phẳng | không nền, không viền, chữ `text-muted`; rê chuột chữ `ink` | Lối thoát kín đáo, chủ yếu trên Sân khấu: Kết thúc phiên ở sảnh chờ.                                                            |
  | `ghost`       | Chữ    | phẳng | không nền, không viền, chữ `primary`                        | Liên kết dạng nút, hành động trong dòng, trong bảng, nút biểu tượng.                                                            |

  Giá trị nút phẳng theo theme:

  |                                | Sáng                              | Tối                               | Sân khấu                          |
  | ------------------------------ | --------------------------------- | --------------------------------- | --------------------------------- |
  | Nền                            | `surface` `#FFFFFF`               | `surface` `#0C2533`               | trong suốt                        |
  | Viền `border-strong`           | `#D9CDB8`                         | `#2F5970`                         | `#3F5F72`                         |
  | Rê chuột, nhấn `muted`         | `#EFE8DC`                         | `#12303F`                         | `#10283A`                         |
  | Trời đang bật (nền / chữ)      | `#C2DAEA` / `#0B5471`             | `#40C2FB` 16% / `#8FD8FB`         | `#40C2FB` 14% / `#40C2FB`         |
  | Vô hiệu (nền / chữ / viền 1px) | `#EDEFF0` / `#6B7275` / `#9BA3A8` | `#1A3442` / `#8AA6B6` / `#2F5970` | `#10283A` / `#7F9AAB` / `#334D5D` |
  | Chữ `danger` (mở hộp phá huỷ)  | `#B3261E`                         | `#FF9F8A`                         | `#FFB8A6`                         |
  | Focus `primary` 3px cách 4px   | `#0B5471`                         | `#7FD3FB`                         | `#40C2FB`                         |

  Vô hiệu: nút nổi mặt `c-disabled`, viền `disabled-edge`, bóng nhạt, không nhấc; nút phẳng cùng nền, chữ, viền 1px nhưng không bóng; Lặng và Chữ giữ nền trong suốt, chữ `on-disabled`. Tên cũ `dark`, `purple` hiện như Khơi; `info` như Trời; `success` là nút nổi mặt xanh lá. Không đổi theo quy tắc này: khối đáp án A–D (là lựa chọn, không phải thao tác), chip, ô chọn, tab.

- **Thẻ (Card)**: `surface`, bo 18, viền 1,5px `border` và bóng cứng `5px 5px 0 card-drop` (vẽ bằng `shadow-card`, §2b). Thẻ con dùng `shadow-sm` (chỉ viền mảnh).
- **Ô nhập**: cao 46 / 52 (mobile, chữ 16 để iPhone không tự phóng to khi chạm; `textarea` tối thiểu 96), bo 10, nền `input-bg` trắng, viền trong 1px `border` cát. Focus: viền trong 2px `primary-face` cộng vòng `ring`. Lỗi: viền 2px `danger`.
- **Thanh bên** (chỉ còn ở quản trị tổ chức, `OrgShell`; mọi màn của tài khoản thường dùng đầu trang năm tab): 256px (thu gọn 76px), nền cát trơn `side-bg`, **lằn ranh phải 1,5px `side-border`**. Đầu thanh: logo buồm bốn ô 32px, chữ "Classail" gõ 21px (§3d), nút nhập mã PIN; ảnh đại diện chân thanh chỉ có huy hiệu vai trò với quản trị. Mục cao 40, bo 10, chữ `text-muted` 500, rê chuột nền `side-hover`; mục đang chọn là viên nền `side-active-bg` (trắng) viền 1,5px `side-active-line`, chữ `side-active-ink` 600, không vạch (§2b). Vùng nội dung bên phải nền `bg` cát trắng.
- **Đầu trang năm tab** (`PublicHeader`; artboard `NH-01`, `NH-03`, chốt 25/12/2026): mọi trang của tài khoản thường và trang chung, trừ màn tập trung (làm bài, Phòng Live, màn chiếu) (`PageShell`). Trang bên trong đánh dấu tab của mục cha: môn học, bài kiểm tra giấy thuộc Nhóm; quiz công khai (`/explore/quizzes`), tự chơi, soạn, mở live thuộc Quiz; theo dõi bài, báo cáo thuộc Hoạt động; điểm, kết quả bài thuộc Trang chủ. Cao 68, nền `bg`, viền dưới 1px `border`, trải hết bề ngang màn, lề 40 (dưới 1024px còn 16; đổi 26/12/2026, trước đó bó trong 1280); nội dung trang bên dưới vẫn tối đa 1280 căn giữa. Logo 32 kèm chữ, cách 36 tới các tab cách nhau 28: Trang chủ, Cộng đồng, Nhóm, Quiz, Hoạt động (khách và quản trị tổ chức chỉ có hai tab đầu); chữ 15 đậm 500 `text-muted`, tab đang mở chữ `ink` đậm 600 và vạch đáy 3px `side-active-bar`, `aria-current="page"`. Bên phải, đã đăng nhập: chuông, ảnh đại diện màu cát **không có huy hiệu vai trò** kèm tên người dùng (chữ 15 đậm 500, rộng tối đa 180, dưới 1024px còn 96, dưới 900px ẩn; dài hơn thì cắt bằng dấu ba chấm) và mũi tên chạm lề phải (đọc "Tài khoản: <tên>"), menu có Cài đặt, Trợ giúp, Đăng xuất, không có mục đổi giao diện; quản trị tổ chức thêm nút phẳng `sm` Vào làm việc; khách: Đăng nhập, Đăng ký. Dưới 768px: đầu trang mobile có ☰, tiêu đề trang (Trang chủ hiện logo) và chuông; drawer có các mục trên, ở đáy là Trợ giúp, Cài đặt, Đăng xuất và khối tên, email; khách có Trợ giúp, Đăng nhập, Đăng ký.
- **Danh sách thông báo xổ từ chuông** (`NotificationBell`, `ui/PopoverPanel.tsx`; artboard `N01-panel`, `N01-panel-side`, `N01-panel-states`, `N01-panel-mobile`): bấm chuông ở mọi khung trang mở bảng nổi ngay dưới chuông, không chuyển trang. Rộng 400, cao tối đa 600, bo 14, nền `surface` (Tối: `surface-raised`), viền 1px `border`. Đầu bảng cao 52: chữ "Thông báo" 16 / 24 đậm 600 và nút Chữ `sm` "Đọc tất cả" (ẩn khi không còn tin chưa đọc). Giữa là 5 thông báo mới nhất, tự cuộn; mỗi dòng là một nút: ô icon 36 bo 10 (chưa đọc nền `role-bg` chữ `primary`, đã đọc nền `muted`), tiêu đề 14 / 20, nội dung, thời gian, chấm 8px `side-active-bar` khi chưa đọc; rê chuột nền `row-hover` trong 140ms. Bấm dòng thì đánh dấu đã đọc và mở nơi liên quan nếu có. Đáy bảng là "Xem tất cả thông báo", sang trang Thông báo. Có trạng thái đang tải, rỗng, lỗi kèm Thử lại. Điện thoại: rộng hết màn trừ lề 8, phần còn lại của trang tối đi. Esc hay bấm ra ngoài thì đóng, focus về chuông.
- **Trang Thông báo** (`/notifications`, artboard `N01-desktop`, `N01`): khung trang năm tab ở mọi tài khoản, không thanh bên, nội dung rộng 840. Điện thoại: số mới thay chuông ở đầu trang, hai nút dính ở đáy (`PageShell` `phoneFooter`).
- **Khung trang năm tab** (`PageShell`, `.page-main`): một cột tối đa 1280, đệm 36 40 56, các khối cách 24 (mobile 16). Đầu khối: đường dẫn trang cha nếu có, `h1`, một dòng mô tả; nút bên phải, nút chính đứng cuối. Điện thoại: tiêu đề ở đầu trang, nút trải hết ngang xếp dọc, nút chính trên cùng. Trang của một bài, một môn (`name`): đầu trang điện thoại ghi loại trang, tên riêng là `h1` cỡ `h2` hiện đủ ở đầu nội dung. Nút chốt của biểu mẫu (`footer`) ở cuối nội dung, trên điện thoại dính ở đáy. Bảng danh sách (`table-stack`) trên điện thoại xếp mỗi dòng thành khối tên, thông tin, nút, không phải cuộn ngang mới thấy nút.
- **Hoạt động** (`/activities`, artboard `NH-17` đến `NH-20`): hai tab Tôi tổ chức và Tôi tham gia (`?tab=joined`, thay trang Lịch sử), ô lọc Tất cả, Trực tiếp, Giao bài cùng hàng với tab. Máy tính là bảng; điện thoại hai tab chia đôi bề ngang cao 44, ô lọc xuống hàng dưới, mỗi hoạt động là một dòng: tên 16/24 đậm 600 và nhãn trạng thái bên phải, hình thức và thời gian, kết quả 14/20 đậm 500; cả dòng là liên kết. Một nút nổi: Tổ chức quiz.
- **Nhóm** (artboard `NH-01` đến `NH-16`, trang canvas "Web · Nhóm" và "Mobile · Nhóm", duyệt 25/12/2026; BRD mục 7.12, làm theo bốn đợt; đợt 1 là đầu trang, Trang chủ, danh sách nhóm, tạo nhóm, Quiz và trang một nhóm; đợt 2 là vai trò Admin; đợt 3 là Cộng đồng, Công khai và Riêng tư, duyệt người xin vào; Bảng tin chưa làm):
  - **Trang chủ đã đăng nhập** (`HomeWork`): dưới ô PIN là Bài cần làm và Việc bạn quản lý thành hai cột, rồi Nhóm của bạn; mỗi khối là các dòng ngăn bằng vạch `border` (`.rows`, `.row`), không đóng khung thẻ. Điện thoại thay ô PIN bằng nút nổi Nhập mã PIN. Khách thấy khối Quiz công khai. Người xin vào nhóm đứng đầu Việc bạn quản lý.
  - **Danh sách nhóm**: Bạn quản lý (kèm hạn mức gói) và Bạn tham gia; máy tính là thẻ tối thiểu 340, điện thoại là dòng. Vai trò là nhãn: Chủ nhóm nền nước nông, Thành viên chỉ có viền.
  - **Cờ hiệu** là ảnh của nhóm: hình vuông bo 22%, vẽ phẳng theo cờ hàng hải, 9 mẫu, màu lấy trong `#0B5471`, `#40C2FB`, `#CDEFF8`, `#FFC94D`, `#F0705A`. Hệ thống chọn mẫu theo mã nhóm nên một nhóm luôn cùng cờ ở mọi màn. Cỡ 44 ở danh sách, 52 ở thẻ (mobile 48), 60 ở đầu trang nhóm mobile. Chỉ trang trí, `aria-hidden`.
  - **Đầu trang nhóm** (`ghead`): cờ, tên `h1`, dòng 14/20 `text-muted` gồm Công khai (`globe`) hoặc Riêng tư (`lock`), loại, số thành viên, vai trò của người xem; nút bên phải. Chủ nhóm, Admin: Giao bài là nút nổi, Mở live là nút phẳng. Người ngoài: Tham gia nhóm hoặc Xin vào nhóm là nút nổi.
  - **Tab trang nhóm** (`gtabs`): chữ 15 cao 48, cách nhau 28 (mobile 22, cuộn ngang), tab đang mở có vạch đáy 3px `side-active-bar`. Chủ nhóm: Bảng tin, Bài tập, Thành viên kèm số chờ duyệt, Bảng điểm (nhãn Pro khi gói chưa có), Cài đặt. Admin như trên trừ Cài đặt. Thành viên: Bảng tin, Bài và điểm. Live không có tab riêng, lọc bằng "Trực tiếp" trong Bài tập.
  - **Bảng tin** (`post`, `attach`, `composer`): các mục cách nhau bằng vạch `rule`, không đóng khung thẻ; chữ 15/23 rộng tối đa 64ch. Bài hoặc phiên gắn kèm là khối `subtle-bg` bo 12 có nút ở cuối. Ô viết là nút cao 52 mở hộp thoại.
  - **Cộng đồng** (`/explore`, artboard `NH-02`): ô tìm và ô lọc Tất cả, Công khai, Riêng tư; mỗi nhóm một thẻ (`community-card`): cờ 52, tên, loại và số thành viên, mô tả tối đa hai dòng, tên chủ nhóm và một việc làm được (Tham gia, Xin vào, nhãn Chờ duyệt có `clock`, "Xin lại được từ …", Mở nhóm). Cả thẻ mở trang giới thiệu; nút trên thẻ là nút phẳng `sm`.
  - **Trang giới thiệu nhóm** (`/explore/{id}`, `NH-04` đến `NH-06`): đầu trang nhóm thêm mô tả (trên điện thoại xuống dưới cờ). Riêng tư chỉ có khối khoá kèm Vào bằng mã và cột Chủ nhóm; Công khai có danh sách bài và cột Người quản lý.
  - **Chờ duyệt** (`NH-10`): đứng trên danh sách thành viên, số người cũng ở nhãn vàng trên tab. Máy tính là bảng, điện thoại mỗi người một khối có hai nút chia đôi, "Duyệt cả" ở cuối.
  - **Cài đặt nhóm** (`NH-14`, `NH-25`, `NH-26`): cột tối đa 760; cài đặt có hiệu lực ngay là hàng chữ và công tắc (`setting-row`), phần còn lại chung một nút Lưu thay đổi; đổi sang Công khai phải qua hộp thoại nêu người ngoài thấy gì và không thấy gì.
  - **Chọn loại nhóm và phạm vi** (`option-card`): khối bo 14, đang chọn viền 2px `primary` nền `info-bg`; loại chưa mở nền `subtle-bg` chữ `text-muted` và nhãn "Đang được phát triển".
  - Trang nhóm hai cột từ 900px: nội dung và cột phụ 312, cách 56; dưới đó một cột.
- **Đầu trang mobile** (artboard `MobileHeader`): cao 52, nền `surface`, viền dưới 1px `border`, các phần cách 8px. Mọi trang có đầu trang năm tab có nút ☰ ở đầu trái (lề trái 4px, phải 14px): nút `quiet` 44×44 bo 10, icon `menu` 22px, đọc "Mở menu", `aria-haspopup="dialog"`, `aria-expanded` theo drawer. Sau ☰ là tiêu đề 15/22 đậm 600 cắt "…" (Trang chủ hiện logo kèm chữ Classail 19px), chuông phẳng tròn 44×44, số chưa đọc nền `notify` chữ 12px. Màn làm bài, live, kích hoạt tài khoản, lời mời không có ☰.
- **Drawer mobile** (artboard `S01-drawer`, `Sidebar` chế độ drawer): mobile **không có thanh tab dưới**, mọi mục điều hướng nằm trong drawer. Drawer trượt từ trái: rộng 296px (tối đa 85% màn), cao hết màn, nền `side-bg`, bóng `12px 0 32px -12px rgba(4,48,66,.35)`, lớp phủ `rgba(4,48,66,.45)` (Tối: `scrim`). Từ trên xuống: hàng đầu cao 52 có logo kèm chữ Classail 24px và nút Đóng 44×44 (icon `x` 20px, đọc "Đóng menu"); năm mục của đầu trang; ở đáy là Trợ giúp, Cài đặt (mở hộp Cài đặt), Đăng xuất và khối tên, email. Mục cao 44. Đóng khi bấm Đóng, chạm lớp phủ, Esc, chọn mục; focus nằm trong drawer khi mở và về lại nút ☰ khi đóng (React Aria `ModalOverlay`, `Modal`, `Dialog`, `ui/Drawer.tsx`). Trượt vào 200ms ease-out; `prefers-reduced-motion` thì chỉ hiện dần.
- **Hộp thoại** (`Dialog`, `ui/Layout.tsx`): desktop là thẻ ở giữa lớp phủ, rộng tối đa 512 (tuỳ hộp), lề trong 24, nút Đóng icon `x` ở góc phải, nút xếp ngang ở góc dưới phải. Dưới 768px mở từ đáy màn (bottom sheet, chốt 14/12/2026): rộng hết màn, góc trên bo 24, lề trong 12 / 16 / 24 (cộng vùng an toàn đáy), thanh kéo 36×4 `border-strong` ở giữa đầu, tiêu đề `h2`, nút Đóng 44×44, nội dung 16/24, nút trải hết chiều ngang xếp dọc, nút chính (nút cuối trong `actions`) ở trên cùng. Hộp có form dài đặt `pinned`: phần nhập cuộn, hàng nút ghim ở đáy hộp với vạch ngăn, không có nút Huỷ (đóng bằng nút X). Trượt lên 200ms ease-out; `prefers-reduced-motion` thì chỉ hiện dần.
- **Tabs**: ray pill nền `muted`; tab đang chọn là viên `surface`. Mũi tên trái, phải chọn tab, Home, End; nội dung tab truyền làm `children` (vẽ trong `tabpanel`). Chọn một giá trị cho ô bên cạnh (chia nhóm, công cụ vẽ ô) dùng `Segmented`: cùng hình, là nhóm nút chọn một.
- **Menu**: nút mở (`MenuButton`) và bảng nổi `.menu-panel` (nền `surface-raised`, viền `border`, bo 16; mọi menu dùng một hình này, kể cả menu tài khoản và menu dòng trong bảng), mục kiểu dòng `.navitem`, mục xoá, loại chữ `danger`. Mũi tên, Home, End chuyển mục, gõ chữ nhảy tới mục, Esc đóng và trả con trỏ về nút mở. Menu tài khoản là modal (phủ lớp trong suốt, khoá cuộn); menu dòng trong bảng truyền `isNonModal` để bấm nút của dòng khác vẫn ăn.
- **Nút giải thích** (`InfoTip`): icon `info` 16 trong nút 24px (vùng chạm 40px), đặt cạnh nhãn, thay cho dòng ghi chú dưới từng cài đặt. Chú thích nền `ink`, chữ `bg` 14/20, rộng tối đa 260px. Mở bằng rê chuột, focus bàn phím hoặc chạm; đóng bằng Esc, chạm lại hay chạm ra ngoài. Lỗi nhập liệu và điều bắt buộc phải biết vẫn hiện thẳng trên màn, không giấu trong chú thích.
- **Nhãn trạng thái**: pill cao 26, chữ 12/16 weight 500, nền `-bg`, chấm 6px. **Nhãn "Tổ chức"** (trang lời mời): cùng khung, có icon, nền `role-bg`, chữ `role-ink`. **Ảnh đại diện** (`AccountAvatar`, artboard `AV01`–`AV13`, chốt 28/12/2026): tròn, viền trong 1px `avatar-edge`; 36 ở đầu trang, menu, danh sách thành viên (40 trên điện thoại), 28 ở bảng điểm, 72 ở Cài đặt, 96 trong hộp Đổi ảnh (88 trên điện thoại); chưa có ảnh hoặc ảnh lỗi thì hiện chữ viết tắt. Quiz (thẻ, thư viện, trang tự chơi) chỉ hiện tên tác giả, không kèm ảnh. Phòng Live giữ nhân vật tự chọn. Mười hai ảnh có sẵn ở `apps/web/public/avatars/avatar-01.svg`…`avatar-12.svg` là bộ tạm: thay tệp, giữ tên. **Hộp nhiều nội dung** (`Dialog panel`): hàng nút có vạch ngăn, dưới 768px phủ cả màn và hàng nút ghim ở đáy. **Avatar chữ viết tắt**: nền `sand`, chữ `on-sand`; avatar của tài khoản đang đăng nhập lấy màu vai trò (§2).
- **Thanh tiến độ**: cao 8, bo 999, nền `muted`, phần đầy `sea-sky`.
- **Lựa chọn A–D**: Biển: thẻ `surface` viền `border`, ô chữ cái 40 bo 8 nền `choice-x` viền 2px `btn-edge`; đã chọn nền `role-bg` viền 2px `c-primary`. Sân khấu: cả khối là mặt `choice-x`, chữ `on-choice`, ô chữ cái Bricolage 800; đã chọn có vòng `ink` 3px cách khối 3px, các ô khác mờ 40%. Host: khối cao 112, chữ 26/34, ô chữ cái 56.
- **Dialog**: thẻ bo 18 trên lớp phủ `scrim`; khi chiếu mã QR cho cả phòng, nền phía sau làm mờ `blur(14px)`.
- **EmptyState / ErrorState**: hình minh hoạ (§3d) phía trên tiêu đề `h2`, mô tả, một nút. `ErrorState` mặc định dùng hình máy chủ lỗi; không tìm thấy thì truyền `IllNotFound`.

## 3c. Nhân vật của người tham gia (BR-GST-05)

Nhân vật là SVG tự vẽ, hệ toạ độ 200 × 200, viền 4px màu `#2B2340` (nét thuộc hình vẽ nhân vật), ba thuộc tính chọn từ danh mục cố định (RB-35): **con vật** (Mèo, Gấu, Cáo, Cánh cụt, Slime), **màu lông** (Cam, Hồng, Bạc hà, Tím, Xanh trời, Chanh) và **phụ kiện** (Không, Nón phù thủy, Kính râm, Vương miện, Tai nghe, Nơ). Mã nguồn `libs/shared/ui/src/Character.tsx`. Chỉ hiện ở lúc vào sảnh, sảnh chờ và bảng xếp hạng; mỗi lựa chọn có tên chữ; hoạt ảnh nhún và chớp mắt tắt khi `prefers-reduced-motion`.

## 3d. Logo và hình minh hoạ

- **Logo buồm bốn ô** (`ui/Brand.tsx`, `BoatMark`; chốt 23/12/2026, hướng B, artboard `Logo-Sail-2312` canvas bản 188; thay logo thuyền gấp phẳng 09/12): cánh buồm là phần tư hình tròn chia 2×2 như lưới bốn đáp án của Phòng Live, dựng bằng hình học, không nét vẽ tay. Khung 64: ô `#0B5471` bo góc 15, không viền, không bóng (tương phản 8,3:1 trên nền trắng). Buồm: phần tư hình tròn tâm (20, 38) bán kính 28, cột buồm là cạnh đứng x = 20, chân buồm ở y = 38; hai khe rộng 2 (x 33–35, y 23–25) chia thành bốn ô: trên trái `M20 23V10A28 28 0 0 1 33 13.2V23Z`, trên phải `M35 23V14.36A28 28 0 0 1 43.64 23Z`, dưới trái `M20 25H33V38H20Z`, dưới phải `M35 38V25H44.8A28 28 0 0 1 48 38Z`; trên trái và dưới phải `#FFFFFF`, trên phải và dưới trái `#7FE0F5`. Thân: hình thang (11,42) (53,42) (45,52) (19,52) trắng, khe 4 với chân buồm. Không sóng, không tông thứ ba, thuyền không dịch. Bản nhỏ dưới 32px (favicon 16, 24, đầu trang khách 28): buồm liền khối `M20 38V10A28 28 0 0 1 48 38Z` cùng thân, cả hai trắng. Bản một màu: ô `#043042`, bốn ô buồm và thân trắng. Bản tròn (Android): nền tròn `#0B5471`, thuyền thu 0,8 ở giữa (`translate(32 32) scale(0.8) translate(-32 -31)`). Ô và buồm giữ màu ở mọi theme; trên Tối và Sân khấu thêm viền trong 1,5px `#2F5970` (token `--brand-logo-edge`, Sáng là `transparent`) để ô không chìm vào nền `#061822`. Logo đi trong `LogoMark` (`shells/parts.tsx`).
- **Chữ "Classail"** (`ui/Brand.tsx`, `Wordmark`; chốt 09/12/2026, chấm i đổi 23/12/2026): chữ gõ HTML, không phải hình. Chữ "Classail" chỉ gõ bằng Be Vietnam Pro 700, cách chữ −0.02em, viết hoa chữ A; không dùng Bricolage hay độ đậm khác. Chấm chữ i là buồm phần tư cùng dáng logo, màu chữ: gõ chữ ı (không chấm) rồi đặt buồm rộng 0,1875em, mép trái lệch 0,075em so với gốc chữ ı, đỉnh cách đỉnh hộp chữ 0,2105em (đáy buồm cách chân chữ 0,602em), bo góc trên phải 100%. Phần nhìn thấy để `aria-hidden` và không chọn được; trình đọc màn hình đọc chữ ẩn "Classail", không đọc chữ ı. Màu `#043042` trên nền sáng (13,9:1 trên `#FFFFFF`, 12,2:1 trên `#F7EFDF`), `#F6F0E7` trên Tối và Sân khấu (token `--brand-word-ink`). Có `translate="no"` để trình dịch không đổi tên.
- **Ô + chữ** (`BrandLockup`): ô cao bằng 1,5 lần cỡ chữ (ô 36px với chữ 24px), ô cách chữ 0,42 lần cỡ chữ (10px ở cỡ 24), giữa chữ hoa canh thẳng giữa ô. Dùng ở đầu trang, trang chủ, trang lỗi, trang vào và đăng nhập của web và admin, đầu email, ảnh chia sẻ. Thanh bên web và admin đặt ô 32px cạnh cột chữ "Classail" 21px và dòng phụ. Favicon, tab, biểu tượng app, apple-icon chỉ dùng ô. Tên app dưới biểu tượng màn hình chính và tiêu đề tab ("Tổng quan · Classail") là chữ thường.
- **Tệp gốc** (`public/brand/`, chép từ tệp thiết kế 23/12; sửa trên canvas trước rồi chép lại): `logo-boat.svg` (buồm bốn ô, từ 32px), `logo-boat-small.svg` (buồm liền khối, dưới 32px), `logo-boat-dark.svg` (viền trong `#2F5970`), `logo-boat-mono.svg` (một màu), `logo-boat-round.svg` (biểu tượng tròn Android), `wordmark.svg`, `wordmark-dark.svg`, `wordmark-mono.svg`, `lockup.svg`, `lockup-dark.svg` (ô + chữ). Chữ trong `wordmark*` và `lockup*` là đường nét dựng từ `@fontsource/be-vietnam-pro` 700 (SVG dùng qua `<img>` không tải được phông web); chấm i là đường `M163.06 13.1V4.1A9 9 0 0 1 172.06 13.1Z` (wordmark) và `M226.86 22.11V14.11A8 8 0 0 1 234.86 22.11Z` (lockup). Tệp dựng từ đó: `app/icon.svg` (bản small), `app/apple-icon.png` (180, ô tràn hết khung vì iOS tự bo góc), `public/favicon.ico` (16, 32 bản small; 48 bản thường), ảnh chia sẻ link `app/opengraph-image.png` (1200 × 630, lockup 247 × 64 ở (82, 100)), đầu email `public/email/header.png` (600 × 140 có dải sóng, §2b; bản 2x, PNG vì nhiều trình email không hiện SVG). Admin dùng cùng `icon.svg`, `apple-icon.png`, `favicon.ico`; trang tài liệu (`apps/docs`) dùng `logo-boat.svg` và `logo-boat-small.svg` làm logo và favicon.
- **Hình minh hoạ khối phẳng** (`ui/Illustrations.tsx`, 34 component `Ill*`; chốt 23/12/2026, artboard `Ill-Flat-2312` canvas bản 192; thay bộ nét vẽ tay v3.0 "Biển"): cùng cách dựng với logo buồm bốn ô. Mỗi hình một khối chính đậm (lớp `a`) và tối đa hai màu nhấn; không viền mực, không bóng, không khối lệch, không gradient. Hình lặp lại dáng của logo: buồm phần tư chia 2×2, ô 2×2 như lưới đáp án, thân thuyền hình thang. Đồ vật lớp học giữ ý tượng cũ, trừ bảy hình đổi ý tượng: `IllNoQuizzes` thẻ 2×2 kèm dấu cộng, `IllNoClasses` bảng có buồm 2×2 và hai dãy bàn, `IllNotFound` hải đăng, `IllOffline` wifi gạch chéo, `IllNoNotifications` chuông đang ngủ, `IllForbidden` ổ khoá, `IllServerError` màn hình 2×2 có một ô lỗi. `IllMailBoat` là phong bì vàng làm buồm trên thân thuyền. Giữ tên hàm, props `size`, `label` và viewBox (`IllClassroom` 300 × 204, các hình khác 100 × 100).
- **Nền mẫu ảnh bìa quiz** (`apps/web/public/quiz-covers/*.svg`, danh sách ở `screens/teacher/coverPresets.ts`; chủ dự án duyệt 26/12/2026): 10 nền 1600×900, mỗi nền một tông, hình học phẳng, không gradient, không chữ. Tám nền sáng: Sóng lặng, Gợn nước, Cánh buồm, Cồn cát, Bình minh, Giấy ô ly, Nhành lá, Gạch bông; hai nền tối: Đồng mức `#0B5471`, Quỹ đạo `#043042`. Màu nằm trong tệp, giữ nguyên ở Sáng và Tối như ảnh. Phần chính của hình nằm trong dải giữa vì thẻ Cộng đồng trên điện thoại cắt còn 12:5. Hộp Chọn nền mẫu ở Cài đặt quiz (T-02): máy tính năm ô một hàng, điện thoại hai ô; bấm một ô là lưu ngay. Thêm nền: thêm tệp SVG cùng cỡ, một mục trong danh sách và tên Việt, Anh.
- **Màu theo lớp** (lớp `il-f-*` tô, `il-s-*` nét ở `styles/clay.css`; token `--ill-*` ở `styles/tokens.css`):

  | Lớp, token               | Vai trò                              | Sáng      | Tối       | Sân khấu  |
  | ------------------------ | ------------------------------------ | --------- | --------- | --------- |
  | `a`, `--ill-a`           | Khối chính                           | `#0B5471` | `#F6F0E7` | `#FFFFFF` |
  | `b`, `--ill-b`           | Nhấn xanh                            | `#40C2FB` | `#40C2FB` | `#7FE0F5` |
  | `c`, `--ill-c`           | Nền mềm                              | `#DDF3FA` | `#123F55` | `#16506C` |
  | `s`, `--ill-s`           | Khối phụ                             | `#A9DEF0` | `#2B6A89` | `#2D7FA6` |
  | `d`, `--ill-d`           | Vàng                                 | `#FFC94D` | `#FFD27A` | `#FFD27A` |
  | `e`, `--ill-e`           | San hô, chỉ cho lỗi và hết giờ       | `#F0705A` | `#FF8F7A` | `#FF8F7A` |
  | `g`, `--ill-g`           | Xanh lá, chỉ cho trạng thái đã xong  | `#7CD36B` | `#A8E87A` | `#A8E87A` |
  | `cw`, `--ill-cw`         | Đá, ô trong khối                     | `#7FE0F5` | `#0B5471` | `#0B5471` |
  | `on-a`, `--ill-on-a`     | Chi tiết đặt trên khối chính (= `c`) | `#DDF3FA` | `#123F55` | `#16506C` |
  | `hole`, `--ill-hole`     | Ô khoét quanh huy hiệu               | `bg`      | `bg`      | `bg`      |
  | `ink` (nét), `--ill-ink` | Nét đậm trên nền vàng hoặc xanh lá   | `#043042` | `#043042` | `#043042` |
  | `glint` (nét)            | Vệt sáng trên giọt nước              | trắng 85% | trắng 85% | trắng 85% |

  Ô khoét lấy màu nền nơi đặt hình: nền trang (`bg`), trong `.card` là `surface`. Đặt hình trên khối `sea-deep` (cột trái trang đăng nhập) thì thêm class `ill-on-deep`: bảng màu Sân khấu, riêng nền mềm và chi tiết trên khối là `#1478A0` cho tách khỏi nền khối, ô khoét `sea-deep`. Sao đánh giá quiz dùng `--ill-y` `#FFD27A`, không thuộc bộ hình.

- **Thuyền gấp phẳng trong hình** (`IllPaperBoat`, `IllBoatAshore`; chốt 09/12/2026, artboard `Doodle-Boat-0912`): vẫn là thuyền của logo 09/12 (`FLAT_BOAT` trong `Brand.tsx`), không đổi theo logo buồm bốn ô. Chia đôi ở x = 32: nửa trái buồm và thân lớp `a`, buồm phải lớp `b`, thân phải lớp `s`. Đặt vào khung 100 bằng `translate(-1.2 -2.8) scale(1.6)` (đáy thân ở y 74); `IllBoatAshore` thu nhỏ, nghiêng và hạ đáy thân để mũi chạm bờ cát.
- Ba cỡ: nhỏ 48–88px (cạnh tiêu đề, góc khối), vừa 104–150px (live, công cụ lớp, trạng thái rỗng trong một vùng), lớn 160–200px (trạng thái rỗng và lỗi cả trang). Tấm lớp học ở trang đăng nhập, đăng ký rộng theo cột trái, tối đa 560px.
- Hình trang trí để `aria-hidden` (mặc định); hình mang nghĩa riêng thì truyền `label`. **Không đặt hình ở màn đang trả lời câu hỏi.**
- Hình học trong `Illustrations.tsx` chép nguyên từ artboard `Ill-Flat-2312` (tệp `ill-flat.json` của hộp thư design 23/12/2026). Bộ nét vẽ tay cũ còn trong lịch sử phiên bản canvas trước bản 192; sáu bảng vẽ tay `Doodle-*` đầu tiên ở bản 131. Hình mới hay hình sửa: vẽ trên canvas trước rồi chép vào code.

| Chỗ dùng                                     | Component                                                          |
| -------------------------------------------- | ------------------------------------------------------------------ |
| Màn chờ tải                                  | `IllLoadingDrop`                                                   |
| Trang vào nhập PIN, hoạt động trống          | `IllPaperBoat`                                                     |
| Không có báo cáo vi phạm                     | `IllIcedTea`                                                       |
| Chưa có bài nộp (theo dõi bài giao)          | `IllBoardEraser`                                                   |
| Chưa có điểm (người học, sổ điểm)            | `IllCalculator`                                                    |
| Chưa có quiz / lớp / bài được giao / lịch sử | `IllNoQuizzes`, `IllNoClasses`, `IllNoAssignments`, `IllNoHistory` |
| Không có kết quả tìm kiếm (quiz công khai)   | `IllNoResults`                                                     |
| Chưa có thông báo                            | `IllNoNotifications`                                               |
| Chưa có thành viên, lớp chưa có người học    | `IllNoMembers`                                                     |
| Hàng chờ duyệt quiz trống                    | `IllEmptyTray`                                                     |
| 404, 403, lỗi máy chủ                        | `IllNotFound`, `IllForbidden`, `IllServerError`                    |
| Mất kết nối khi live                         | `IllOffline`                                                       |
| Bài được giao đã đóng, phòng không nhận thêm | `IllClosed`                                                        |
| Mã PIN sai hoặc phòng không tồn tại          | `IllEmptyRoomPlate`                                                |
| Đăng nhập, đăng ký (desktop)                 | `IllClassroom`                                                     |
| Quên mật khẩu / đã gửi email                 | `IllKeyRing`, `IllMailBoat`                                        |
| Hướng dẫn soạn quiz, live, giao bài          | `IllModeAuthor`, `IllModeLive`, `IllModeAssign`                    |
| Chờ câu tiếp, đã làm xong chờ kết thúc       | `IllCeilingFan`                                                    |
| Đã nhận câu trả lời                          | `IllRaiseHand`                                                     |
| Kết thúc phiên (khách)                       | `IllCertificate`                                                   |
| Phòng đã kết thúc                            | `IllBoatAshore`                                                    |
| Chọn người ngẫu nhiên / chưa chia nhóm       | `IllDrawSticks`, `IllGroupDesks`                                   |

## 3e. Âm thanh

Âm thanh chỉ là báo hiệu (SCRUM-344): mọi thông tin vẫn hiện bằng chữ và hình, tắt tiếng không mất gì. Bộ phát ở `apps/web/src/lib/sound/player.ts`; tệp ở `apps/web/public/sounds/`, tổng hợp bằng `apps/web/scripts/generate-sounds.mjs`, không lấy tiếng hay nhạc của sản phẩm khác (CON-04).

- **Nút âm thanh** (`SoundControl`): nút nổi `soft` khi bật, `ghost` khi tắt, icon `Volume2` / `VolumeX`, `aria-pressed`. Host (T-05 → T-07) đặt ở góc phải header cùng thanh âm lượng; khách và live lớp (G-01 → G-07) đặt ở header 60px dạng chỉ biểu tượng để tên phòng không bị cắt. Trình duyệt còn chặn tự phát thì thêm nút "Bật âm thanh" bên cạnh; không có Web Audio thì không hiện gì.
- **Thanh âm lượng** là `<input type="range">` của trình duyệt với `accentColor: var(--primary)`: ngoại lệ được phép trên Sân khấu, không vẽ lại thanh trượt.
- **Mặc định theo hồ sơ:** màn chiếu (`host`) bật, âm lượng 70%, có nhạc lặp ở sảnh và lúc trả lời; máy người học (`player`) tắt, âm lượng 80%, chỉ tiếng ngắn để lớp không ồn. Hệ điều hành bật `prefers-reduced-motion` thì màn chiếu cũng mặc định tắt. Lựa chọn lưu trong localStorage từng máy, người dùng bật lại được.
- **Màn chiếu:** sảnh nhạc `lobby`, người vào `join` (gộp khi vào dồn); đang trả lời nhạc `question`; giáo viên chuyển câu thì tích tắc 5 giây cuối, hết giờ `time-up`, thống kê hiện ra `reveal`; kết thúc `end` rồi `leaderboard`. Chỉ phát cho thay đổi xảy ra khi màn đang mở, tải lại trang không phát lại.
- **Máy người học:** `tap` khi chọn đáp án; cuối phiên một tiếng theo kết quả của mình: đúng từ một nửa số câu có chấm trở lên là `correct`, không thì `wrong`. Trước đó không có tín hiệu đúng sai (RB-16).

## 4. Khoảng cách, bán kính, vùng chạm

- Thang 4px: `4 8 12 16 24 32 48 64`. Lề trang mobile 16px; khu làm việc 28–32px; host 36px.
- Bán kính: 8 (ô chữ cái), 10 (ô nhập, mục nav, nút nhỏ), 12 (nút), 14 (băng thông báo, nút lớn), 16–18 (thẻ, dialog), 999 (nhãn, chip, tab).
- Vùng chạm ≥ 44×44 (desktop nút cao 44, mobile 52). Dưới 768px, khối mobile cuối `clay.css` áp chuẩn điện thoại cho mọi khung (§5): nút nhỏ, nút icon, tab, chip, mục menu, công tắc, liên kết đứng riêng (`.tap-link`) và liên kết chân trang tối thiểu 44×44. Link trong dòng chữ không bắt buộc (WCAG 2.5.8 miễn trừ).
- Ô nhập luôn có nhãn: `TextField`, `TextArea`, `SelectField` tự nối `<label for>` với `id` và nối gợi ý, lỗi qua `aria-describedby`. Ô không có nhãn hiện thì có `aria-label` qua i18n (ví dụ "Lựa chọn A", "Vế trái 1", "Đáp án chấp nhận 1"). Bốn lựa chọn xếp dọc cách nhau 14–16px; trên 360px mỗi ô cao ≥ 64px.
- Nút chính luôn ở **góc dưới phải** (desktop) hoặc **đáy màn hình, trải rộng** (mobile). Nút huỷ/phụ ở bên trái nút chính.

## 5. Bố cục theo bề mặt

- **Trang năm tab (mọi cỡ, Biển)**: mọi trang của tài khoản thường trừ màn tập trung: không thanh bên, một cột tối đa 1280 (biểu mẫu 760), xem Khung trang năm tab ở §3b.
- **Quản trị tổ chức (≥1024, Biển)**: thanh bên cát 256px có lằn ranh, nội dung trên nền cát trắng rộng tối đa 1120px, căn trái. Đầu trang: tiêu đề `h1`, một dòng mô tả, chuông thông báo và nút chính bên phải.
- **Host khi chiếu (T-05 → T-07, Sân khấu)**: 1280 × 720, nền `bg` phẳng, không thanh bên. Header 76px chỉ có tên quiz, số người và nút âm thanh, không nhãn trạng thái hay ô vai trò (chủ dự án chốt 24/12/2026); giữa là PIN và mã QR (sảnh), câu hỏi và 4 khối đáp án (đang chạy), bục ba hạng đầu (kết thúc); footer 92px hàng điều khiển ở góc phải. Chữ không dưới 20px. Màn câu hỏi (T-06) vừa một màn, không cuộn: câu hỏi (tới 500 ký tự) và đáp án (tới 200 ký tự) dài thì chữ co lại cho vừa khung, cả lưới đáp án chung một cỡ, không dưới 20px; lưới cao 52% màn thay cho 40% khi có đáp án trên 120 ký tự hoặc từ năm lựa chọn; tới 20px mà vẫn tràn (khảo sát sáu lựa chọn 200 ký tự, hoặc bốn đáp án 200 ký tự khi mở cột Người tham gia ở bề rộng dưới 1440px) thì khung đó cuộn được và đáy khung mờ dần để biết còn chữ (dải mờ dài bằng phần chữ còn khuất, tối đa 26px). Câu có ảnh: chữ co trong khối bên trái, ảnh lấp chiều cao còn lại ở bên phải; chữ dưới ảnh của lựa chọn giữ 20px, cao tối đa nửa ô, dài hơn thì cuộn và mờ đáy như trên. Câu đã khoá trên màn chiếu: nhãn số người chọn xếp dọc trong lề phải của ô. Tên quiz ở đầu trang giữ một dòng, dài thì cắt "…". Dưới 1001px cột Người tham gia (330px) không đứng cạnh câu hỏi: ở chế độ giáo viên chuyển câu, mở cột thì danh sách thay chỗ câu hỏi; ở chế độ tự động, tiến độ của phòng nằm trên, danh sách nằm dưới; đầu trang bỏ thanh âm lượng, nút loa chỉ còn biểu tượng (khi trình duyệt còn chặn âm thanh thì là một nút biểu tượng mở khoá). **Chủ phiên cầm máy trên tay khi đang chạy** (hẹp dưới 768px, hoặc thấp dưới 500px như điện thoại xoay ngang): không co chữ, câu hỏi 24px (dạng điền, sắp xếp, ghép cặp, trả lời mở 22px), cột câu hỏi cuộn dọc, ô đáp án cao theo chữ. Điện thoại cầm dọc: đầu trang hai hàng (tên quiz, đồng hồ 28px và nút loa; số người và số câu dạng gọn "3 / 10"), chân trang hai hàng (số đã trả lời và thanh tiến độ trải hết hàng; Kết thúc phiên co theo chữ, Chuyển câu chiếm phần còn lại). Xoay ngang thì đầu trang và chân trang mỗi phần một hàng.
- **Chuẩn điện thoại (dưới 768px, chốt 14/12/2026)**: chữ thường 16/24; nút 52 chữ 16 đậm 600, `sm` 44, `lg` 56, nút icon 44×44, nút ở đầu trang 44; ô nhập 52 chữ 16, `textarea` tối thiểu 96; mọi thứ chạm được tối thiểu 44×44 (nút Đóng hộp thoại, Thử kết nối lại, ô lọc, liên kết chân trang). Hộp thoại mở từ đáy màn (§3b). Chân trang pháp lý (Điều khoản sử dụng · Chính sách quyền riêng tư · Trợ giúp): chữ 14, mỗi liên kết cao 44, cách nhau 20, được xuống dòng. Đầu trang mobile không có ô tròn vai trò, cả người học lẫn khách Phòng Live; vai trò xem ở ảnh đại diện trong drawer.
- **Khách và live lớp (360 và desktop, Sân khấu)**: một cột, header 60px, nội dung, khối trạng thái hoặc nút ở đáy. Bản desktop rộng tối đa 640px. Đầu trang điện thoại: logo 28 (bản nhỏ, buồm liền khối), tên quiz, nhãn trạng thái (không có ô vai trò); bản desktop giữ ô vai trò. Tiêu đề màn trạng thái (Đã vào phòng, Đã làm hết, Phiên đã kết thúc, Bị mời ra) 28px đậm, căn giữa, trên điện thoại 26px; tiêu đề câu hỏi trên điện thoại 24px. Câu hỏi dài dùng chữ nhỏ hơn: trên 160 ký tự là 20px (desktop 32px), trên 320 ký tự là 18px (desktop 26px). Lưới đáp án muốn cao 40% màn, thiếu chỗ thì co tới chiều cao theo chữ; câu hỏi hay đáp án dài hơn một màn thì vùng câu hỏi và đáp án cuộn dọc, ô đáp án cao theo chữ, không cắt chữ; lựa chọn bằng ảnh có chữ dài thì ô cao thêm, ảnh giữ ít nhất 96px. Hàng số câu và đồng hồ ở trên cùng với nút Gửi đáp án ở đáy đứng ngoài vùng cuộn nên luôn thấy. Từ 768px, có đáp án trên 120 ký tự thì cả lưới dùng chữ 24px; dải 768 đến 1023px (tablet dọc, điện thoại xoay ngang) dùng ô kiểu gọn, chữ 20px.
- **Người học làm bài tự do (360, Biển)**: một cột, header 60px, khối hành động nổi ở đáy chứa Câu trước, Câu tiếp và Nộp bài. Không có thanh tab dưới: màn điều hướng chính có đầu trang 52px với ☰ mở drawer (§3b).
- **Màn tập trung, desktop (từ 1024px)**: làm bài, kích hoạt tài khoản, lời mời: thanh tiêu đề 64px + một cột (làm bài 760, còn lại 640), không điều hướng.
- **Trang chung**: đăng nhập và đăng ký trên desktop (từ 1024px) chia đôi toàn màn, không có thanh đầu trang. Cột trái 50% là khối `sea-deep` sát mép, cao bằng màn và đứng yên khi cột phải cuộn: tiêu đề 40 / 48 đậm 700 chữ trắng, một dòng `sea-foam` 17 / 26, tấm lớp học dồn xuống đáy. Cột phải 50% nền `bg`, form không bọc thẻ, cột rộng tối đa 400px căn giữa: logo và "Quiz cho lớp học" (dẫn về Trang vào), `h1` 28 / 34, hai nút phẳng Tiếp tục với Google, Microsoft (cao 44, chữ 14, icon thương hiệu 18px giữ màu ở mọi chế độ; nhà cung cấp chưa bật trên Supabase của môi trường đó thì bấm chỉ báo "Tính năng đang được phát triển"), vạch "hoặc dùng email", các ô nhập, nút chính rộng hết cột, liên kết sang trang kia; đáy cột là Điều khoản sử dụng, Chính sách quyền riêng tư, Trợ giúp 13px màu `text-muted`. Nền cột phải có 12 icon lucide nét chìm theo bốn mùa (nét 1.5, màu `primary`, độ mờ 9%), mỗi bên form 6 icon, đặt từ mép form 400px trở ra nên không icon nào nằm dưới chữ hay ô nhập; bộ icon theo tháng hiện tại, giờ Việt Nam: Xuân tháng 2–4 (Flower, Sprout, Bird, Flower2), Hạ 5–7 (Sun, Waves, Sailboat, Shell), Thu 8–10 (Leaf, Moon, Star, Wind), Đông 11–1 (Snowflake, TreePine, CloudSnow, MountainSnow). Cột phải hẹp hơn 640px thì chỉ còn 6 icon gần form. Lớp icon chỉ để trang trí, nằm trong khung nên trượt xuống cùng khung; không có ở khối xanh. Mobile và các trang khác dùng ô hoạ tiết bốn mùa bên dưới. Dưới 1024px dùng khung mobile, vẫn có hai nút và vạch ngăn ngay dưới tiêu đề. Vào trang thì cả khung trượt xuống một khối từ phía trên cửa sổ (§7). Các trang chung khác (xác minh email, quên mật khẩu, lỗi) là một thẻ giữa trang có thanh đầu.
- **Nền bốn mùa** (chốt 12/12/2026, canvas bản 164): mọi trang nền trắng (`bg`) ở web và admin, desktop và mobile, có ô hoạ tiết 560×560 lặp kín nền. Mỗi ô 6 icon lucide nét 1.5, màu `primary`, độ mờ 9%, cùng bộ icon theo mùa với cột form đăng nhập; mật độ khoảng 25 icon trên màn 1440×900. Hoạ tiết nằm dưới nội dung của khung gốc màn: thẻ, ô nhập, hộp thoại, menu, thanh đầu, thanh bên có nền riêng nên vẫn trắng trơn; bảng nằm thẳng trên nền thì icon lộ sau hàng. Mùa đặt một lần cho cả trang (`data-season` trên `<html>`, script đầu trang). Không áp cho giao diện Tối, Phòng Live (Sân khấu), bản in, email và cột phải đăng nhập, đăng ký trên desktop (đã có 12 icon đặt sẵn quanh form).

## 6. Trạng thái là nội dung

Mọi vòng đời hiển thị bằng **nhãn chữ** đúng thuật ngữ BRD §2.3, qua `StatusBadge`:

| Đối tượng  | Nhãn hiển thị                                       |
| ---------- | --------------------------------------------------- |
| Quiz       | Nháp · Đã xuất bản                                  |
| Phiên live | Đang chờ · Đang chạy · Đã kết thúc                  |
| Bài giao   | Đang mở · Đã đóng                                   |
| Lượt làm   | Chưa bắt đầu · Đang làm · Đã nộp · Bị chốt khi đóng |
| Lưu        | Đã lưu · Đang lưu… · Chưa lưu được (có nút Thử lại) |
| Kết nối    | Mất kết nối. Đang kết nối lại… · Đã đồng bộ         |

Mỗi màn có dữ liệu máy chủ phải có đủ: rỗng (hình minh hoạ + lời mời), đang tải (skeleton; cả trang dùng giọt nước), lỗi (chuyện gì + làm gì tiếp), và nếu áp dụng: mất kết nối, đã khoá, không có quyền.

Trước công bố không hiển thị đáp án đúng, điểm, hạng hay tín hiệu đúng/sai cho người học (RB-16). Sau khi chọn ở live chỉ hiện "Đã nhận câu trả lời" và khoá lựa chọn.

## 6b. Dạng câu hỏi

Tám dạng câu (BRD RB-02a đến RB-02h), vẽ ở page "Dạng câu hỏi" (soạn, kiểm tra) và "Phòng Live" (màn chiếu, trả lời).

- **Trả lời (Sân khấu):** một đáp án, Đúng/Sai và khảo sát chạm một lần là gửi; các dạng còn lại có nút Gửi ở đáy. Sắp xếp đổi chỗ bằng tay nắm hoặc nút lên xuống 44px; ghép cặp chạm vế trái rồi vế phải. Khảo sát và trả lời mở có nhãn "không tính điểm" (RB-17a).
- **Host:** đáp án đúng có nhãn Đúng kèm dấu tick; trả lời mở ẩn được từng câu trước khi chiếu, không hiện tên người viết.
- **Soạn (T-02):** nút "Đổi dạng" mở lưới 8 dạng; đổi dạng giữ nội dung câu, xoá lựa chọn và đáp án. Giới hạn theo `QUESTION_LIMITS` ở contracts. Điền đáp án có 1–10 đáp án chấp nhận và 4 ô cách so (phân biệt hoa/thường, bỏ dấu, bỏ khoảng trắng, đáp án số).
- **Kiểm tra (T-03):** liệt kê từng câu với dạng và kết quả; câu lỗi bấm vào mở đúng câu. Khi soạn, câu lỗi có chấm đỏ trên dải câu, ô sai viền đỏ, thông báo ngay dưới ô có biểu tượng.

## 7. Chuyển động

Chỉ phản hồi hành động: hover nhấc 1px; nhấn lún 4px (100ms); chọn đáp án ở live → các ô còn lại mờ dần 160ms; chuyển câu mờ dần 200ms; mục thanh bên, drawer, menu đổi màu khi rê trong 140ms; 5 giây cuối timer nhịp nhẹ 1 lần/giây; màn chờ tải giọt nước rơi và sóng lan (1,6 giây). Không confetti, không hạt bay. Lớp icon nền trượt chậm của Phòng Live (§2c) là chuyển động nền duy nhất. Tôn trọng `prefers-reduced-motion`: tắt nhấc, lún, đổi màu dần, nhịp timer, giọt rơi, hoạt ảnh nhân vật và chuyển động vào trang đăng nhập, đăng ký; âm thanh màn chiếu cũng mặc định tắt (§3e).

Ngoại lệ duy nhất không gắn với một hành động là lúc **vào trang đăng nhập, đăng ký** (chủ dự án chốt lại 12/12/2026, canvas bản 162): cả khung màn hình trượt xuống một khối từ phía trên cửa sổ, `translateY(-100%)` → vị trí cũ trong 600ms, easing `cubic-bezier(.16, 1, .3, 1)`.

- Desktop: khung là cả lưới chia đôi (khối xanh lẫn cột form); mobile: cả màn gồm đầu trang, nội dung và thanh nút đáy. Mọi phần bên trong đi cùng khung, không có rèm hay hiện dần từng khối.
- Đổi qua lại đăng nhập ↔ đăng ký bằng liên kết cuối form thì khung không trượt lại, trang mới hiện ngay. Tải lại trang hoặc đi từ trang khác vào thì trượt.
- Chỉ trượt một lần khi vào trang (lỗi, đang gửi không trượt lại); ô nhập bấm được ngay; không sinh thanh cuộn thừa.

## 8. Giọng văn

Tiếng Việt, câu chủ động, sentence case. Nút nói đúng việc và giữ cùng tên suốt luồng: "Xuất bản" → toast "Đã xuất bản"; "Bắt đầu phiên"; "Chuyển câu"; "Kết thúc phiên"; "Nộp bài" → "Đã nộp bài". Lỗi nói rõ chuyện gì và làm gì tiếp. Màn hình rỗng là lời mời: "Chưa có quiz nào. Tạo quiz đầu tiên."

Thuật ngữ cố định: Quiz · Phiên trực tiếp · Quiz trực tiếp · Bài được giao · Lớp · Lượt làm · Người tham gia (live) · Người học (tài khoản). Không dùng "người chơi", "học viên", "học sinh". Ngoại lệ có chủ ý: nút vào sảnh ở G-01 ghi "Sẵn sàng chiến!".

## 9. Nên / không nên

Nên: làm mờ dữ liệu cá nhân phía sau khi chiếu mã QR hay PIN; công tắc ẩn nhân vật trên màn chiếu (RB-42); một điểm nhấn mỗi màn; số lớn có nhãn nhỏ bên dưới; chỉ hành động chính của màn là nút nổi, nhiều nhất một nút mỗi màn và mỗi hộp thoại; nút khác phẳng; focus ring thấy rõ trên cả nền sáng và tối; dòng phụ dưới tên quiz ghi mã môn (CSC…); trạng thái rỗng có hình minh hoạ.

Không nên: gradient; bóng mềm mờ kiểu bộ thẻ SaaS; eyebrow viết hoa tracked-out; icon emoji; Bricolage cho tiêu đề hay đoạn văn; nhân vật hay hình minh hoạ ở màn đang trả lời câu hỏi; meme, confetti; "→" sau chữ nút; màu làm cách duy nhất phân biệt A–D hay đúng/sai; hex cho nền hay chữ trong màn hình (chế độ Tối không đổi theo được).

## 10. Hướng dẫn cho agent

`apps/web` chạy v3.0 từ SCRUM-228: token ở `libs/shared/ui/src/styles/tokens.css` (Biển ở `:root`, Biển tối ở `data-theme='dark'`, Sân khấu ở `theme-stage`), thành phần ở `clay.css`, bố cục bổ sung ở `app.css`, font Be Vietnam Pro và Bricolage Grotesque. Cuối `tokens.css` còn bí danh cho tên biến cũ (`--foreground`, `--muted-foreground`, `--accent`, `--host-*`, `--sidebar`…) để màn cũ nhận màu mới; màn mới dùng tên token ở §2. `HostShell` và `GuestShell` đặt `theme-stage`; màn khác không tự đổi nền.

Khi sinh UI cho Classail (màn hình mới, sửa màn hình có sẵn):

1. Đọc file này, `apps/web/README.md` và `docs/design/06-ai-screen-guide.md`. Tìm màn tương tự trong `apps/web/src/screens/**` và artboard cùng nhóm trên canvas làm mẫu.
2. Dùng tên token (không hex), thành phần ở `libs/shared/ui` (`@classail/ui`: Button, Form, Badge, Feedback, Layout, Character, Toast, Brand, Illustrations) và khung ở `apps/web/src/shells`. Không vẽ lại nút, thẻ, ô nhập; không dùng shadcn/ui làm lớp hình ảnh.
3. Đường dẫn khai báo ở `apps/web/src/routes.ts`; màn hình ở `apps/web/src/screens/<nhóm>/`, gắn route bằng `page.tsx` trong `apps/web/src/app/`. URL viết tiếng Anh, chữ hiển thị qua i18n.
4. Mỗi màn có dữ liệu máy chủ kèm trạng thái rỗng (`EmptyState` + hình `Ill*` theo bảng §3d), đang tải (`Skel*`), lỗi (`ErrorState`).
5. Kiểm tra ở 360px và 1280px, ở Sáng và Tối; thuật ngữ và giọng văn theo §8; không thêm tính năng ngoài BRD.
6. Thêm mã màn hình, artboard theo quy trình "Thêm một màn hình mới" ở `docs/design/README.md`.

## 11. Quyết định đã chốt

Chủ sản phẩm xác nhận ngày 30/11/2026 khi chốt v3.0:

- **Màu chính xanh dương, chủ đề biển:** tên Classail (aqua) gợi đại dương và biển kiến thức. Bảng màu theo bảng tham khảo của chủ dự án: xám `#797C82`, kem `#F6F0E7`, xanh thép `#85B7D6`, xanh biển `#0B5471` và các dải của chúng.
- **Giữ kiểu nút nổi** (viền mực, bóng đặc, bấm lún) của các bản trước nhưng dùng nhiều tầng xanh: năm nút Sóng, Bọt, Trời, Khơi, San hô (artboard `Buttons` 30/11, đã gỡ khỏi canvas ngày 09/12/2026). Thay ngày 09/12/2026: chỉ nút chính là nút nổi, Bọt và Trời thành nút phẳng (xem dưới, artboard `Buttons-0912`).
- **Thanh bên có lằn ranh** phân biệt với vùng nội dung (chủ dự án thấy thanh bên cùng nền, không lằn ranh thì khó quan sát). Từ 01/12/2026 thanh bên nền cát `#F7EFDF` trơn trên nền trang cát trắng (§2b); bản thử có hạt chấm cát bị bỏ.
- **Mục đang chọn ở thanh bên là viên trắng viền cát** (chủ dự án chốt 27/12/2026, canvas bản `1798352146-4518`): thay nền nước nông và vạch trái 3px, vì vạch bị uốn theo góc bo và màu xanh lạc tông trên nền cát. Áp cho thanh bên, drawer (web, trang quản trị) và cột mục hộp Cài đặt; gạch đáy của tab đầu trang và tab trang nhóm giữ nguyên (§2b).
- **Vai trò không còn màu riêng:** cả web dùng một bảng xanh; nhãn vai trò bằng chữ và icon. (Thay ngày 01/12/2026: vai trò bằng màu + biểu tượng ở ảnh đại diện và ô tròn, xem §2.)
- **Phòng Live dùng Sân khấu** cho cả màn host lẫn màn khách và người học khi chơi live; từ 24/12/2026 màu và icon nền đổi theo chủ đề của phiên (§2c), Biển đêm là một trong các chủ đề.
- **Chữ:** Be Vietnam Pro thay Lexend; Bricolage Grotesque thay Unbounded cho tiêu đề và số lớn. Thay ngày 09/12/2026: tiêu đề chuyển sang Be Vietnam Pro, Bricolage chỉ còn cho số lớn và chữ cái A–D (xem dưới).
- **Logo Giọt hỏi** và bộ vẽ tay 33 chỗ dùng theo kế hoạch asset duyệt 30/11 (19 hình đổi màu, 12 hình vẽ mới, 2 hình dùng lại). Ngày 01/12 logo đổi sang Thuyền giấy và chữ "Classail" vẽ tay; ngày 09/12 đổi tiếp sang thuyền gấp phẳng và chữ gõ; ngày 23/12 đổi sang buồm bốn ô (§3d).
- **Logo, chữ thương hiệu và dải sóng hình học (09/12/2026):** chủ dự án yêu cầu làm lại logo và chữ thương hiệu không dùng nét vẽ tay. Trong ba hướng (A thuyền gấp phẳng, B chữ q đuôi sóng, C chữ A gạch ngang là sóng), chủ dự án chọn B rồi đổi sang A cùng ngày: A giữ ý thuyền giấy người dùng đã quen từ 01/12, ô đặc rõ ở 16px, một bộ tệp dùng cho mọi chỗ. Chữ "Classail" gõ Be Vietnam Pro 700. Cùng ngày, dải sóng đổi sang cung tròn lặp đều (sóng Bézier kéo giãn bị dẹt ở màn rộng) và thuyền ở ba hình vẽ tay đổi sang thuyền gấp phẳng, để logo, dải sóng và hình minh hoạ dùng chung một chiếc thuyền. Đồ vật lớp học trong bộ vẽ tay vẫn giữ nét tay (§2b, §3d).
- **Logo buồm bốn ô, chấm chữ i hình buồm (23/12/2026):** chủ dự án nhờ làm lại logo theo skill logo-design. Trong ba hướng (A thuyền gọn lại, B buồm bốn ô, C chữ C ôm buồm), chủ dự án chọn B: cánh buồm phần tư hình tròn chia 2×2 nối logo với lưới bốn đáp án của Phòng Live, bỏ sóng và tông thứ ba nên ô gọn hơn ở cỡ nhỏ; chấm chữ i trong "Classail" thành cánh buồm nhỏ để chữ mang dấu riêng (artboard `Logo-Sail-2312`, canvas bản 188; `Logo-New-0912` đổi tên thành bản cũ). Thuyền trôi trên dải sóng, thuyền trong ba hình vẽ tay và thuyền trôi ở đầu email vẫn là thuyền gấp phẳng 09/12; đổi những chỗ đó là việc khác, chưa chốt.
- **Hình minh hoạ khối phẳng (23/12/2026):** chủ dự án thấy hình "đã gửi email" xấu và chìm trên nền tối, nhờ vẽ lại bộ hình theo logo buồm bốn ô. Phiên tổng vẽ thử 10 hình cạnh bản cũ; chủ dự án duyệt "Duyệt, vẽ đủ 34" (artboard `Ill-Flat-2312`, canvas bản 192). Bộ khối phẳng thay bộ nét vẽ tay v3.0 "Biển": bỏ nét mực mảnh, khối nhạt và bóng lệch màu hồng, vàng; mỗi hình một khối chính đậm, tối đa hai màu nhấn, bảng màu riêng cho Sáng, Tối, Sân khấu nên không còn chìm trên nền tối. Thuyền gấp phẳng 09/12 vẫn giữ trong `IllPaperBoat`, `IllBoatAshore` (§3d).
- **Không dùng shadcn/ui làm lớp hình ảnh:** hướng shadcn thử sáng 30/11 bị thay bằng bảng màu biển và nút nổi; component vẫn là bộ của Classail.

Chủ dự án chốt ngày 09/12/2026 sau đợt soát "AI-slop" (canvas bản 116, artboard `Buttons-0912` ở page Thương hiệu):

- **Nút nổi chỉ cho nút chính:** mỗi màn và mỗi hộp thoại có nhiều nhất một nút nổi (Sóng, Khơi hoặc San hô); Bọt, Trời, Lặng và nút mở hộp phá huỷ là nút phẳng (§3b). Nút nổi ở mọi chỗ làm mọi nút to như nhau, người dùng không thấy ngay đâu là bước chính; giữ nút nổi cho đúng một hành động vẫn giữ bản sắc Classail.
- **Đóng bài dùng nút Sóng:** Đóng bài là bước bình thường (RB-15, RB-16) và mở lại được (RB-12, RB-105), nên không dùng San hô; San hô chỉ cho thao tác phá huỷ.
- **Một họ chữ cho màn làm việc** (SCRUM-330, artboard `Brand-Type-0912`, hướng 3 trong ba hướng chữ): mọi tiêu đề dùng Be Vietnam Pro (`h1` 28 / 36 đậm 700 chữ khít −2%, `h2` 20 / 28 đậm 600 −1%); Bricolage chỉ cho số lớn (PIN, timer, điểm, số người, hạng) và chữ cái A–D (§3). Hai họ chữ cạnh nhau ở mọi màn là một dấu hiệu AI-slop trong báo cáo soát 08/12; dồn cá tính Bricolage vào thứ phải đọc từ xa trên màn chiếu.
- **PIN ở sảnh chữ kem (`ink`)**, không dùng `live`: máy chiếu lớp học làm nhạt và ám màu, chữ kem cho tương phản cao nhất.

Bổ sung ngày 09/12/2026 (SCRUM-344):

- **Âm thanh cho quiz live:** màn chiếu mặc định bật, máy người học mặc định tắt; nút bật tắt ở header host và khách, thanh âm lượng của trình duyệt trên Sân khấu; `prefers-reduced-motion` tắt cả âm thanh mặc định; tiếng tự tổng hợp, không chép của app khác (§3e).

Chủ dự án chốt ngày 09/12/2026 (SCRUM-346, canvas bản 147, thay quyết định thanh tab 3 mục cùng ngày):

- **Mobile không có thanh tab dưới, mọi mục vào drawer ☰:** bỏ thanh nổi 5 mục; drawer dùng lại thanh bên Web của người học, không làm bản riêng (§3b, §5). Thay ngày 28/12/2026: drawer theo năm mục của đầu trang.
- **Thanh bên người học thêm Lớp của tôi**, icon Điểm của tôi là `award`; nhãn nút nhập mã là "Nhập mã PIN tham gia" ở cả drawer và Trang chính. Thay ngày 28/12/2026: người học không còn thanh bên (§3b).
- **Đầu trang mobile của người học không có ô vai trò** (chốt 12/12/2026): chỉ còn ☰, tiêu đề (logo ở Trang chính) và chuông, ở mọi màn người học kể cả màn không có ☰; vai trò chỉ hiện ở huy hiệu ảnh đại diện trong drawer (§3b).

Chủ dự án chốt ngày 12/12/2026 (canvas bản 159, C-02 và C-04 web):

- **Đăng nhập, đăng ký chia đôi toàn màn trên desktop:** minh hoạ trái 50%, form phải 50%, thay bố cục tấm minh hoạ và thẻ 440px lọt giữa trang (màn rộng để trống nhiều). Không có thanh đầu trang; logo ở đầu form thay chỗ đó (§5).
- **Nền bốn mùa** (canvas bản 163, 164): nền trắng một màu trông đơn điệu, nên thêm icon chìm đổi theo mùa: 12 icon đặt sẵn quanh form đăng nhập, đăng ký trên desktop, và ô hoạ tiết lặp ở mọi trang nền trắng khác ("chỉ những trang có nền trắng, không bao gồm email") (§5).
- **Vào trang đăng nhập, đăng ký cả khung trượt xuống một khối** (canvas bản 162, thay bản 161 có rèm khối xanh và từng dòng form hiện dần): chủ dự án muốn nguyên khung cửa sổ trượt xuống chứ không tải từ từ (§7).

Chủ dự án chốt ngày 14/12/2026 (đồng bộ mobile; duyệt canvas 16/12, ghi chú "Chốt 14/12: đồng bộ mobile" ở trang Mobile · Chung):

- **Một chuẩn kích thước cho mọi màn dưới 768px:** nút 52 chữ 16, nút nhỏ 44, nút lớn 56, ô nhập 52 chữ 16 (iPhone không tự phóng to), chữ thường 16/24, mọi thứ chạm được tối thiểu 44×44 (§4, §5). Trước đó chuẩn này chỉ có ở khung mang lớp `.m`, còn nút Đóng hộp thoại 32, Thử kết nối lại 30, ô lọc 40 trên canvas.
- **Đầu trang mobile không còn ô tròn vai trò, kể cả khách Phòng Live:** khách còn logo, tên quiz, nhãn trạng thái; giảng viên, desktop không đổi. (Từ 24/12/2026 màn chủ phòng cũng bỏ ô vai trò và nhãn trạng thái, §5.)
- **Hộp thoại trên điện thoại mở từ đáy màn** (bottom sheet, §3b): gần ngón cái, nút trải ngang dễ bấm; desktop giữ hộp ở giữa.
- **Tiêu đề màn trạng thái Phòng Live 26px**, tiêu đề câu hỏi 22px; chân trang pháp lý mobile chữ 14, liên kết cao 44.

Chủ dự án xác nhận ngày 25/12/2026 khi duyệt 27 màn Nhóm:

- **Một giao diện cho mọi vai trò:** bỏ hai khu Giảng viên và Người học; tab và nút của trang nhóm hiện theo vai trò trong nhóm đó (§3b, mục Nhóm).
- **Ảnh nhóm là cờ hiệu do hệ thống chọn, không tải ảnh lên**, nên không phải kiểm duyệt ảnh.
- **Live không có tab riêng trong nhóm**; thành viên thường không thấy danh sách thành viên, chỉ thấy người quản lý.

Chủ dự án chốt ngày 28/12/2026 (canvas bản `1798429460-4234`):

- **Bấm chuông xổ danh sách tại chỗ**, chỉ "Xem tất cả thông báo" mới chuyển sang trang Thông báo; trang này không có thanh bên (§3b).
- **Màn đồng ý điều khoản có sẵn toàn văn** (artboard `C09-web`, `C09-web-end`, `C09-mobile`, `C09-mobile-end`): Điều khoản rồi Chính sách trong một khung cuộn, không phải mở trang khác rồi quay lại. Nút "Tôi đã đọc và đồng ý" luôn thấy ở đáy nhưng bị khoá tới khi cuộn hết văn bản, câu bên cạnh nói rõ vì sao. Đầu trang có Đăng xuất cho người chưa muốn đồng ý.

Vẫn giữ từ các bản trước:

- **Hạn liên kết trong email:** lời mời và liên kết kích hoạt 7 ngày (RB-32), xác minh email 24 giờ, đặt lại mật khẩu 30 phút.
- **Giá và thanh toán Enterprise:** thẻ gói ở A-01 dùng dữ liệu mẫu, chưa có bước thanh toán.
- **Không có bản tablet cho giảng viên:** giao diện giảng viên dùng máy tính từ 1024px (NFR-05, Q13).
- **Nhân vật trên màn chiếu:** giảng viên có công tắc ẩn nhân vật ở T-05 (RB-42, Q11); nhân vật không xuất hiện ở màn đang trả lời.
- Nhãn A–D bằng chữ cái, nhãn trạng thái bằng chữ, một vùng live mỗi màn, nhân vật tự vẽ, giọng văn và thuật ngữ.
