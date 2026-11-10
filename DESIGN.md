# DESIGN.md — Aquora (IAP)

Trạng thái: **v1.0, đã chốt** ngày 10/11/2026, chủ sản phẩm Đinh Hoàng Nam duyệt (lịch sử: v0.1 kiểu shadcn/ui trung tính; v0.2 bản nháp Chibi ngày 04/11/2026). Hướng hình ảnh: **Chibi / Playful 3D-Tactile** (quyết định của chủ dự án 04/11/2026). Biên bản chốt: `docs/design/07-design-v2-review.md`. Đã dựng 228 artboard (5 page theo vai trò) cho 43 màn hình và 4 email trên Claude Design theo hướng này (xem `docs/design/05`); Đã dựng frontend từ canvas này ở `apps/web` (dữ liệu mẫu, chưa có API). Đây là nguồn sự thật dùng chung cho canvas, code và mọi agent AI sinh UI trong repo. Mọi thay đổi design đi theo thứ tự: sửa trên canvas → cập nhật file này → sửa code. Căn cứ: BRD v0.6 (`docs/brd`), kế hoạch tái cấu trúc (`docs/design/02`). CON-04 đã được sửa ở BRD v0.5 (Q10): không sao chép tài sản nhận diện của sản phẩm khác, phong cách chibi và nhân vật tự vẽ được phép.

## 1. Sản phẩm và không khí

Aquora là nền tảng quiz cho lớp học Việt Nam: giáo viên soạn một quiz trắc nghiệm rồi tổ chức **trực tiếp** (PIN, timer, leaderboard cuối phiên) hoặc **giao bài** cho lớp làm tự do. Ba bề mặt: Teacher workspace (desktop), Learner app (mobile 360 và desktop), Guest live (mobile 360 và desktop, không đăng nhập). Thêm email hệ thống (640).

Không khí: **đồ chơi học tập, vui và chắc tay**. Mọi thứ bấm được trông như nút cơ học: mặt màu rực, viền mực đậm, bóng cứng phía dưới, bấm thì lún xuống. Nền kem có chấm bi nhẹ, thẻ trắng viền mực, chữ tròn đậm. Vẫn giữ kỷ luật của lớp học: một điểm nhấn mỗi màn, con số đang chạy (PIN, timer, số người) là thứ lớn nhất, nội dung câu hỏi luôn rõ hơn trang trí.

Một ý để nhớ: giao diện giống **hộp bút chì màu**: mỗi nút một màu đậm, tất cả cùng một kiểu viền và bóng, xếp ngay ngắn.

Không sao chép Wayground / Quiz.com / Kahoot: không dùng lại nhân vật, meme phản hồi, tên màu đáp án hay confetti của họ. IAP có nhân vật riêng (con vật, màu, phụ kiện tự vẽ bằng SVG, BR-GST-05): chỉ xuất hiện ở lúc vào sảnh, sảnh chờ và leaderboard, không chen vào màn trả lời. Nhãn A–D phân biệt bằng chữ cái; màu chỉ là phụ.

## 2. Màu theo vai trò

Chỉ dùng tên vai trò trong canvas và code; hex ở đây là giá trị mode sáng. Mode tối chỉ dùng cho màn host khi chiếu.

| Vai trò (token)            | Hex                                     | Dùng cho                                                                                                                                       |
| -------------------------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `ink`                      | `#2B2340`                               | Chữ chính, viền cartoon 3px của nút/thẻ/ô nhập, lớp bóng ngoài.                                                                                |
| `bg`                       | `#FFF8E7`                               | Nền trang (Teacher, Learner), có chấm bi `dots #F1E7CC` cách 26px.                                                                             |
| `surface`                  | `#FFFFFF`                               | Thẻ, bảng, ô nhập, nút trung tính.                                                                                                             |
| `muted` / `accent`         | `#F3EFFA` / `#EFE6FF`                   | Header bảng, nền skeleton, hover mục nav.                                                                                                      |
| `border`                   | `#E6E3F0`                               | Đường kẻ mảnh trong bảng và danh sách (viền ngoài luôn là `ink`).                                                                              |
| `text-muted`               | `#6E6890`                               | Chữ phụ, nhãn (tương phản ≥ 5:1 trên trắng).                                                                                                   |
| `primary` (chữ/link)       | `#6E3BCC`                               | Link, mục đang chọn, focus ring (`ring #A66CFF`).                                                                                              |
| `c-primary` + shade        | `#FFC53D` / `#D98E00`                   | Mặt nút hành động chính và mục đang chọn của vai trò Giáo viên và trang chung; vai trò khác đổi màu theo bảng bên dưới.                        |
| `c-success` + shade        | `#58CC02` / `#3E9A00`                   | Nút Kiểm tra, thanh tiến độ, đáp án đúng.                                                                                                      |
| `c-danger` + shade         | `#FF5C8A` / `#C92A5C`                   | Nút Kết thúc sớm, Đóng bài, Loại thành viên.                                                                                                   |
| `c-info` + shade           | `#1CC8EE` / `#0E8FB0`                   | Nút phụ nổi bật, lựa chọn A.                                                                                                                   |
| `c-purple` + shade         | `#A66CFF` / `#6E3BCC`                   | Phần thưởng, lựa chọn B.                                                                                                                       |
| `c-neutral` + shade        | `#FFFFFF` / `#CFCBE0`                   | Nút phụ (Huỷ, Để sau).                                                                                                                         |
| `c-disabled` + shade       | `#E6E3F0` / `#B9B4CC`                   | Nút vô hiệu, chữ `#9A95B0`, không nảy.                                                                                                         |
| `success` / `-bg`          | `#2E7D00` / `#E3F8CF`                   | Chữ và nền nhãn Đã lưu, Đã nộp, Đã xuất bản.                                                                                                   |
| `warning` / `-bg`          | `#B35C00` / `#FFF1C9`                   | Chưa lưu được, bị chốt khi đóng, banner mất kết nối.                                                                                           |
| `danger` / `-bg`           | `#C92A5C` / `#FFE1EA`                   | Lỗi, ô nhập sai.                                                                                                                               |
| `info` / `-bg`             | `#0B7A99` / `#D9F6FC`                   | Thông báo trung tính, Đang chờ, Đang làm.                                                                                                      |
| `live` / `-bg`             | `#E8552B` / `#FFE3D6`                   | Timer trên điện thoại, nhãn Đang chạy. Trên host dùng `live-on-dark #FFC53D`.                                                                  |
| `choice-a..d`              | `#1CC8EE` `#A66CFF` `#FFC53D` `#58CC02` | Nhãn A–D là chữ cái trong viên tròn nền màu lựa chọn, cùng một hình cho cả bốn (không dùng hình khối khác nhau); mỗi màu có `-shade` và `-bg`. |
| `host-bg` / `host-surface` | `#1E1B33` / `#2A2645`                   | Màn host khi chiếu; viền `host-border #3F3A66`, bóng `host-shade #141127`; chữ `#FFFFFF`, phụ `#B9B4D6`.                                       |

Quy tắc:

- Chữ trên mặt nút màu luôn là `ink` (không dùng chữ trắng trên vàng/xanh lá/cyan vì tương phản thấp). Trên host, chữ trắng trên `host-surface`.
- Trạng thái/lỗi không bao giờ chỉ thể hiện bằng màu: luôn có chữ và icon (NFR-05).
- Lựa chọn A–D phân biệt được khi in đen trắng: chữ cái là bắt buộc, màu là phụ. Các nút đáp án xếp dọc cách nhau 20px (bóng cứng 6px cộng viền 3px nên cần khoảng này mới không dính nhau); lưới đáp án trên màn host cách 24px.
- Mỗi màn hình chỉ có **một** vùng dùng `live`. Nếu đã có timer thì PIN không dùng `live` nữa.
- Không gradient; độ nổi thể hiện bằng viền `ink` và bóng cứng (§4), không bóng mờ.

### Màu theo vai trò (role theme)

Mỗi vai trò có một nhãn (badge) và một màu chủ đạo. Màu đó là màu nút chính, mục đang chọn (menu, tab, chip), tiêu điểm và nền nhấn trong giao diện của vai trò, nên nhìn màu là biết đang ở vai trò nào. Cài bằng class `role-teacher | role-learner | role-guest | role-admin` ở phần tử gốc, ghi đè các biến `--c-primary`, `--c-primary-shade`, `--primary`, `--primary-hover`, `--primary-bg`, `--accent`, `--secondary`.

| Vai trò          | Nhãn             | `--c-primary` / shade             | Chữ link `--primary` | Phạm vi                                                    |
| ---------------- | ---------------- | --------------------------------- | -------------------- | ---------------------------------------------------------- |
| Giáo viên        | Giáo viên        | `#FFC53D` / `#D98E00` (vàng)      | `#6E3BCC`            | Màn Teacher T-01 đến T-12 và màn host khi chiếu            |
| Người học        | Người học        | `#58CC02` / `#3E9A00` (xanh lá)   | `#2E7D00`            | Bài tự làm S-01 đến S-11 (kể cả Lớp của tôi, vào live lớp) |
| Khách            | Khách            | `#1CC8EE` / `#0E8FB0` (xanh ngọc) | `#0B7A99`            | Vào phòng và tham gia live G-01 đến G-07                   |
| Quản trị tổ chức | Quản trị tổ chức | `#A66CFF` / `#6E3BCC` (tím)       | `#6E3BCC`            | A-01 đến A-03; I-01, I-02 dùng nhãn "Tổ chức"              |

Trang chung (đăng nhập, lỗi, vào bằng PIN trên web, Tài khoản, Thông báo) và email không có nhãn vai trò, dùng màu vàng. Nhãn nằm ở đầu thanh bên (Teacher, Quản trị), đầu header (host, mobile). Chữ trên mặt nút luôn là màu mực, không dùng chữ trắng. Màu nguy hiểm (hồng) và màu trạng thái giữ nguyên ở mọi vai trò.

## 3. Chữ

Một họ chữ duy nhất: **Baloo 2** (Google Fonts, weight 500–800, có subset tiếng Việt). Khai báo `family=Baloo+2:wght@500;600;700;800` và `font-family: 'Baloo 2', system-ui, sans-serif`. Số lớn bật `font-variant-numeric: tabular-nums`.

Lý do đổi (04/11/2026): bản trước dùng Fredoka và Nunito. Fredoka **không có** subset tiếng Việt nên các chữ có dấu bị lấy từ font dự phòng, nhìn lệch nét khi in đậm; ghép hai họ chữ cũng làm dấu thanh không đồng đều. Baloo 2 bo tròn hợp phong cách chibi và vẽ sẵn mọi dấu tiếng Việt. Weight 900 không còn: dùng 800 cho nút và số lớn. Khi thử font mới, kiểm tra các từ "Ướ, ỡ, ặ, ề, ỵ" ở cỡ nhỏ nhất và đậm nhất.

| Token         | Họ / cỡ / dòng        | Weight | Dùng cho                                                                             |
| ------------- | --------------------- | ------ | ------------------------------------------------------------------------------------ |
| `display-pin` | Baloo 2 76 / 84       | 700    | PIN và timer trên màn host (màu `live-on-dark`).                                     |
| `display`     | Baloo 2 48 / 56       | 700    | Timer trên điện thoại, điểm tổng ở kết quả.                                          |
| `h1`          | Baloo 2 28 / 34       | 700    | Tiêu đề trang Teacher.                                                               |
| `h2`          | Baloo 2 24 / 30       | 700    | Tiêu đề khối, dialog, nội dung câu hỏi trên host (30 / 40).                          |
| `h3`          | Baloo 2 20 / 26       | 600    | Tiêu đề thẻ; trên 360 là 21 / 28 cho nội dung câu hỏi.                               |
| `body`        | Baloo 2 16 / 24       | 600    | Mặc định trên mobile. Lựa chọn A–D và nút dùng weight 800 (không dùng 900).          |
| `body-sm`     | Baloo 2 14–15 / 20–22 | 600    | Mặc định trên Teacher desktop (15), bảng và chú thích (14).                          |
| `label`       | Baloo 2 14 / 20       | 800    | Nhãn ô nhập. Nhãn trạng thái (badge) 12 / 18 weight 800. **Không viết hoa toàn bộ.** |
| `caption`     | Baloo 2 12 / 16       | 700    | Thời gian, mã, ghi chú rất phụ; không dùng cho nội dung chính.                       |

Dòng chữ ≤ 72 ký tự. Trên 360px, nội dung câu hỏi tối thiểu `h3`; lựa chọn tối thiểu `body` 800.

## 3b. Bộ component và icon

Web dùng bộ component **Chibi** của Aquora (React + Tailwind, cài đặt ở `apps/web/src/ui`, class dùng chung ở `apps/web/src/styles/chibi.css`; nguồn gốc ở `docs/design/prototypes/chibi-buttons/ChibiButton.tsx`) và icon **Lucide** (`lucide-react`, 18–20px, `strokeWidth` 2.5; trên nút 2.75–3). Không dùng shadcn/ui làm lớp hình ảnh nữa; vẫn có thể dùng Radix (qua shadcn) cho hành vi của Dialog, Select, Tabs rồi phủ class Chibi lên.

Công thức chung cho mọi thứ bấm được (nút, thẻ lựa chọn, chip, tab, mục nav đang chọn):

- Mặt nút `--face`, tone tối `--shade`, viền `3px solid ink`, bo góc 16 (nút) / 24 (thẻ, lựa chọn) / 999 (chip, tab, badge).
- Bóng cứng hai lớp, không blur: `0 depth 0 0 shade, 0 depth 0 3px ink`; `depth` 6px (nút, thẻ lựa chọn), 4px (nút nhỏ, mục nav), 3px (chip, badge).
- Hover: nhấc 2px, sáng 105%. Active: lún đúng `depth` và bóng về 0. Disabled: mặt xám, không transform.
- Thẻ (Card): trắng, viền 3px ink, bo 24, bóng `0 6px 0 0 #CFCBE0, 0 6px 0 3px ink`. Thẻ thống kê dùng bóng 4px.
- Ô nhập: cao 46 (desktop) / 52 (mobile), viền 3px ink, bo 16, bóng lõm nhẹ trên; focus: vòng 4px `accent`; lỗi: viền `c-danger-shade` + vòng `danger-bg`.
- Badge trạng thái: pill, viền 2px ink, nền tint theo vai trò (§2), chữ ink 12/18 weight 800.
- Dialog: thẻ bo 24 trên lớp phủ `rgba(43,35,64,.6)`; tiêu đề `h2`; nút chính (màu vai trò) ở góc phải. Khi hộp hiện cho cả phòng xem (chiếu mã QR), nền phía sau làm mờ `blur(14px)`.
- Sidebar (Teacher, Learner): 256px, viền phải 3px ink; mục cao 44, bo 14; mục đang chọn mặt `c-primary` của vai trò + viền ink + bóng 4px.
- Tabs: ray pill nền `muted` viền 3px ink; tab đang chọn mặt `c-primary` của vai trò, bóng 3px.
- Thanh tiến độ: cao 14, viền 2px ink, bo 999, phần đầy `c-success`.

Component nghiệp vụ (danh mục ở `docs/design/02` §7) dựng trên công thức này: `ChibiButton` (variant primary/success/danger/info/purple/neutral; size sm/md/lg/icon), `QuizOptionButton` (A–D, state idle/selected/correct/wrong/locked), `FloatingButton` (tròn, cho tạm dừng/tắt âm/gợi ý), StatusBadge, PinDisplay, Timer, ConnectionBanner, LeaderboardRow, EmptyState (icon trong huy hiệu tròn màu `c-primary` của vai trò).

### Nhân vật của người tham gia (BR-GST-05)

Nhân vật là SVG tự vẽ, hệ toạ độ 200 × 200, viền ink 4px, ba thuộc tính chọn từ danh mục cố định (RB-35): **con vật** (Mèo, Gấu, Cáo, Cánh cụt, Slime), **màu lông** (Cam `#FF9A3D`, Hồng `#FF8FB1`, Bạc hà `#5EE6C0`, Tím `#B58CFF`, Xanh trời `#4DD0F5`, Chanh `#FFE14D`) và **phụ kiện** (Không, Nón phù thủy, Kính râm, Vương miện, Tai nghe, Nơ). Mã nguồn: `Avatar` trong `docs/design/prototypes/chibi-buttons/LobbyJoin.tsx`.

- Ba khung vẽ: toàn thân (màn chọn ở G-01 và trạng thái đã vào sảnh của prototype Lobby Join), đầu (ô chọn con vật và phụ kiện), mặt (28–36px cạnh tên ở chip sảnh T-05 và dòng leaderboard T-07, G-05).
- Chỉ hiện ở lúc vào sảnh, sảnh chờ và leaderboard. Không đặt ở màn trả lời câu hỏi, không dùng làm định danh.
- Mỗi lựa chọn có tên chữ (`aria-label` và nhãn giá trị bên phải tiêu đề nhóm); ô đang chọn đổi mặt vàng, màu lông đang chọn có dấu tick. Không chỉ dựa vào màu.
- Hoạt ảnh nhún và chớp mắt chỉ ở màn chọn; tắt khi `prefers-reduced-motion`.

## 4. Khoảng cách, bán kính, vùng chạm

- Thang 4px: `4 8 12 16 24 32 48 64`. Lề trang mobile 16px; Teacher 28px.
- Bán kính: 12 (badge, nút nhỏ, skeleton), 16 (nút, ô nhập), 20 (alert), 24 (thẻ, lựa chọn, dialog), 999 (chip, tab, pill). Không gradient; bóng chỉ là bóng cứng theo §3b.
- Vùng chạm ≥ 44×44 (desktop nút cao 44, mobile 52). Nút nhỏ `sm` cao 36 chỉ dùng trong bảng và thanh công cụ desktop, trên mobile cao 44; khoảng cách giữa 4 nút lựa chọn xếp dọc là 20px (host 24px, xem §2); trên 360px bốn nút xếp 1 cột, mỗi nút cao ≥ 60px.
- Nút chính luôn ở **góc dưới phải** (desktop) hoặc **đáy màn hình, trải rộng** (mobile). Nút huỷ/phụ ở bên trái nút chính, kiểu ghost (chữ `primary` của vai trò, không viền) hoặc neutral (trắng).

## 5. Bố cục theo bề mặt

- **Teacher workspace (≥1024)**: sidebar trái 256px (Quiz · Hoạt động · Lớp · Tài khoản; nhóm Tổ chức cho quản trị viên), nội dung một cột rộng tối đa 1120px, căn trái, chữ mặc định 15px. Bảng viền ngoài ink, hàng cao 52px.
- **Host khi chiếu (T-05 → T-07)**: nền `host-bg` có chấm bi, toàn màn, không sidebar; thẻ `host-surface` viền 3px `host-border`, bóng cứng `host-shade`; PIN và timer màu `live-on-dark`. Trên cùng: tên quiz + trạng thái phiên (chữ) + nhãn vai trò + số người. Giữa: PIN hoặc câu hỏi. Dưới: hàng điều khiển (Chuyển câu, Kết thúc) ở góc phải. Mọi chữ đọc được từ cuối lớp: không dưới `h2`.
- **Learner / Guest (360)**: một cột, header 52px viền dưới 3px ink (nhãn vai trò, tên bài, trạng thái lưu/kết nối), nội dung, thanh hành động cố định ở đáy. Không có menu hamburger ở Guest.
- **Learner (desktop, từ 1024px)**: thanh bên 256px (nhãn vai trò, Trang chính, Lịch sử, Tài khoản) + thanh tiêu đề 64px + một cột nội dung rộng tối đa 760px căn giữa; nút hành động ở cuối cột, nút đầy ngang chuyển thành nút rộng tối thiểu 260px. Cùng nội dung và trạng thái với bản 360. Khách live cũng có bản desktop: không thanh bên, một cột rộng tối đa 640px, thanh tiêu đề có logo, nhãn "Khách" và tên phiên. Chuông thông báo (mở N-01) nằm ở thanh tiêu đề của Teacher và Learner; mục Tài khoản dẫn tới C-07.

Sơ đồ G-03 (trả lời câu hỏi, 360):

```
┌──────────────────────────────┐
│ [Khách] Câu 3/10   ⏱ 00:18   │  header: nhãn vai trò, tiến độ, timer (live)
├──────────────────────────────┤
│ Hàm băm h(k) = k mod 7...    │  h3, tối đa 4 dòng, cuộn nếu dài
│                              │
│ ┌ (A) ──────────────────────┐│  nhãn A–D: chữ trong viên tròn màu lựa chọn
│ ├ (B) ──────────────────────┤│  mỗi nút cách nhau 20px
│ ├ (C) ──────────────────────┤│
│ └ (D) ──────────────────────┘│
├──────────────────────────────┤
│ Đã nhận câu trả lời ✓        │  footer: trạng thái gửi (success)
└──────────────────────────────┘
```

## 6. Trạng thái là nội dung

Mọi vòng đời hiển thị bằng **nhãn chữ** đúng thuật ngữ BRD §2.3, qua component `StatusBadge`:

| Đối tượng  | Nhãn hiển thị                                       |
| ---------- | --------------------------------------------------- |
| Quiz       | Nháp · Đã xuất bản                                  |
| Phiên live | Đang chờ · Đang chạy · Đã kết thúc                  |
| Bài giao   | Đang mở · Đã đóng                                   |
| Lượt làm   | Chưa bắt đầu · Đang làm · Đã nộp · Bị chốt khi đóng |
| Lưu        | Đã lưu · Đang lưu… · Chưa lưu được (có nút Thử lại) |
| Kết nối    | Mất kết nối. Đang kết nối lại… · Đã đồng bộ         |

Mỗi màn hình có dữ liệu máy chủ phải thiết kế đủ: rỗng, đang tải (skeleton, không spinner toàn trang), lỗi (chuyện gì + làm gì tiếp), và nếu áp dụng: mất kết nối, đã khoá, không có quyền.

Trước công bố không hiển thị đáp án đúng, điểm, hạng hay bất kỳ tín hiệu đúng/sai nào cho người học (RB-16). Sau khi bấm chọn ở live chỉ hiện "Đã nhận câu trả lời" và khoá lựa chọn.

## 7. Chuyển động

Chỉ phản hồi hành động, theo cảm giác nút cơ học: giữ chuột → lún `depth` (100ms); thả → nảy `squish` 260ms (`translateY(depth) scale(1.04,.92)` → `translateY(-3px) scale(.97,1.05)` → về 0, easing `cubic-bezier(.34,1.56,.64,1)`); gửi đáp án → banner "Đã nhận" trượt lên 160ms; chuyển câu mờ dần 200ms; 5 giây cuối timer đổi sang `live` và nhịp nhẹ 1 lần/giây. Hạt sao bay lên khi bấm chỉ dùng ở màn khách/learner, không dùng ở Teacher. Không có hiệu ứng khi tải trang. Tôn trọng `prefers-reduced-motion`: tắt nảy và nhịp timer, giữ đổi màu.

## 8. Giọng văn

Tiếng Việt, câu chủ động, sentence case. Nút nói đúng việc và giữ cùng tên suốt luồng: "Xuất bản" → toast "Đã xuất bản"; "Bắt đầu phiên"; "Chuyển câu"; "Kết thúc phiên"; "Nộp bài" → "Đã nộp bài". Lỗi nói rõ chuyện gì và làm gì tiếp: "Chưa lưu được câu 3. Kiểm tra mạng rồi bấm Thử lại." Màn hình rỗng là lời mời: "Chưa có quiz nào. Tạo quiz đầu tiên."

Thuật ngữ cố định: Quiz · Phiên trực tiếp (một lần tổ chức) · Quiz trực tiếp (tên chế độ, đối lập với Giao bài) · Bài được giao · Lớp · Lượt làm · Người tham gia (live) · Người học (tài khoản). Không dùng "người chơi", "học viên", "học sinh". Ngoại lệ có chủ ý: nút vào sảnh ở G-01 ghi "Sẵn sàng chiến!" theo yêu cầu của chủ dự án.

## 9. Nên / không nên

Nên: khi chiếu mã QR hay mã PIN cho cả phòng xem, làm mờ (blur) mọi dữ liệu cá nhân phía sau như tên và email người học; màn chiếu có công tắc ẩn nhân vật (RB-42); một điểm nhấn mỗi màn (nút chính theo màu vai trò); số lớn có nhãn nhỏ bên dưới; bảng có header dính; mọi thứ bấm được cùng một công thức viền/bóng; focus ring 4px `accent` thấy rõ trên mọi nền.

Không nên: eyebrow viết hoa tracked-out; bóng mờ xám hay gradient; icon emoji; nhân vật ở màn đang trả lời câu hỏi; meme, confetti; "→" sau chữ nút; dấu "·" nối chuỗi meta trong nội dung người dùng đọc; màu làm cách duy nhất phân biệt A–D hay đúng/sai; chữ trắng trên mặt nút vàng, xanh lá, cyan.

## 10. Hướng dẫn cho agent

Khi sinh UI cho Aquora (màn hình phát sinh, sửa màn hình có sẵn):

1. Đọc file này, `apps/web/README.md` và `docs/design/06-ai-screen-guide.md` (prompt mẫu, khuôn màn hình, danh sách kiểm tra) trước. Tìm một màn hình tương tự trong `apps/web/src/screens/**` hoặc artboard cùng nhóm làm mẫu.
2. Dùng tên token (không hex), thành phần ở `apps/web/src/ui` (Button, Form, Badge, Feedback, Layout, Character, Toast) và khung ở `apps/web/src/shells` (TeacherShell, LearnerShell, GuestShell, HostShell, PublicShell). Không vẽ lại nút, thẻ, ô nhập; không dùng shadcn/ui làm lớp hình ảnh.
3. Đường dẫn khai báo ở `apps/web/src/routes.ts`; màn hình đặt ở `apps/web/src/screens/<nhóm>/` và gắn vào route bằng một `page.tsx` trong `apps/web/src/app/` (Next.js App Router); trang cần đăng nhập đặt trong nhóm `(app)`, dưới thư mục giao diện (`teacher/`, `learn/`, `org/`). URL viết tiếng Anh (`/teacher/quizzes`, `/learn/history`), chữ hiển thị vẫn tiếng Việt.
4. Mỗi màn hình có dữ liệu máy chủ kèm trạng thái rỗng, đang tải, lỗi (và mất kết nối, đã khoá, không có quyền nếu áp dụng) bằng `useMockQuery`, `EmptyState`, `ErrorState`, `Skel*`; bảng Demo ở góc phải dưới của app ép được các trạng thái để kiểm tra.
5. Kiểm tra ở 360px và 1280px (Teacher từ 1024px); thuật ngữ và giọng văn theo §8; không thêm tính năng ngoài BRD §5.1.
6. Thêm mã màn hình, artboard và cập nhật số liệu theo quy trình "Thêm một màn hình mới" ở `docs/design/README.md`.

## 11. Quyết định đã chốt

Chủ sản phẩm xác nhận ngày 10/11/2026 khi chốt v1.0:

- **Hạn liên kết trong email:** lời mời và liên kết kích hoạt 7 ngày (RB-32), xác minh email 24 giờ, đặt lại mật khẩu 30 phút. Email E-01..E-04 và màn hết hạn ghi đúng các hạn này.
- **Giá và thanh toán Enterprise:** thẻ gói ở A-01 dùng dữ liệu mẫu, có chú thích là dữ liệu mẫu; chưa có bước thanh toán, tạo tổ chức xong dùng ngay.
- **Không có bản tablet cho giáo viên:** giao diện giáo viên dùng máy tính từ 1024px (NFR-05, Q13); người học và khách dùng bản 360px và desktop (§5).
- **Nhân vật trên màn chiếu:** giáo viên có công tắc ẩn nhân vật ở T-05 (RB-42, Q11); nhân vật không xuất hiện ở màn đang trả lời (§9).
- **Ô đáp án ở T-02:** giữ ô một dòng cho MVP; đáp án dài cuộn ngang khi sửa.
