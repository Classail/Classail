# DESIGN.md — Aquora (IAP)

Trạng thái: **v2.0, đã chốt** ngày 17/11/2026, chủ sản phẩm Đinh Hoàng Nam duyệt. Hướng hình ảnh: **Đất sét** (khu làm việc, nền sáng) và **Sân khấu** (màn chiếu và lúc chơi live, nền tối), không gradient. Lịch sử: v0.1 kiểu shadcn/ui trung tính; v0.2 bản nháp Chibi ngày 04/11/2026; v1.0 Chibi / Playful 3D-Tactile chốt ngày 10/11/2026 (biên bản `docs/design/07-design-v2-review.md`); v2.0 thay v1.0 sau khi chủ dự án thấy bản Chibi quá đại trà và cổ điển (quyết định ở §11).

Canvas Claude Design (xem `docs/design/05`) có 264 artboard chia 7 page: 228 artboard của 43 màn hình và 4 email vẫn vẽ theo v1.0; vẽ theo v2.0 gồm 9 artboard ở page "Thử nghiệm v3" (V3-Foundations là bảng token, cùng T-01, T-05, T-06, T-07, G-01, G-03, S-01, S-04) và 27 artboard ở page "Dạng câu hỏi" (màn trả lời, màn host, T-02 soạn câu và T-03 kiểm tra cho các dạng câu hỏi mới). Frontend `apps/web` chạy giao diện v2.0 từ F35 (SCRUM-173, §10). Đây là nguồn sự thật dùng chung cho canvas, code và mọi agent AI sinh UI trong repo. Mọi thay đổi design đi theo thứ tự: sửa trên canvas → cập nhật file này → sửa code. Căn cứ: BRD v0.8 (`docs/brd`), kế hoạch tái cấu trúc (`docs/design/02`). CON-04 đã được sửa ở BRD v0.5 (Q10): không sao chép tài sản nhận diện của sản phẩm khác, nhân vật tự vẽ được phép.

## 1. Sản phẩm và không khí

Aquora là nền tảng quiz cho lớp học Việt Nam: giáo viên soạn một quiz trắc nghiệm rồi tổ chức **trực tiếp** (PIN, timer, leaderboard cuối phiên) hoặc **giao bài** cho lớp làm tự do. Ba bề mặt: Teacher workspace (desktop), Learner app (mobile 360 và desktop), Guest live (mobile 360 và desktop, không đăng nhập). Thêm email hệ thống (640).

Hai không khí, một hệ token:

- **Đất sét** cho chỗ làm việc hằng ngày (giáo viên soạn quiz, theo dõi bài; người học làm bài tự do; trang chung; quản trị). Sáng, mềm, dễ đọc lâu. Khối bo tròn trên nền phẳng xám tím nhạt, bóng mềm nhiều lớp thay cho viền. Nút chính là viên màu đặc theo vai trò, trông như bấm được nhờ lớp sáng và tối bên trong mặt nút.
- **Sân khấu** cho lúc chơi live và màn chiếu (host T-05 đến T-07; khách G-01 đến G-07; người học khi vào live lớp). Tối như trường quay, tương phản cao, số rất to. Bốn đáp án là bốn khối màu đặc.

Giữ kỷ luật của lớp học: một điểm nhấn mỗi màn, con số đang chạy (PIN, timer, số người) là thứ lớn nhất, nội dung câu hỏi luôn rõ hơn trang trí.

Không sao chép Wayground / Quiz.com / Kahoot: không dùng lại nhân vật, meme phản hồi, tên màu đáp án hay confetti của họ. IAP có nhân vật riêng (con vật, màu, phụ kiện tự vẽ bằng SVG, BR-GST-05): chỉ xuất hiện ở lúc vào sảnh, sảnh chờ và leaderboard, không chen vào màn trả lời. Nhãn A–D phân biệt bằng chữ cái; màu chỉ là phụ.

## 2. Màu

Đất sét là giá trị mặc định ở `:root`. Sân khấu là theme: class `theme-stage` ở phần tử gốc của màn ghi đè cùng bộ token (cột thứ ba), nên component không cần biến thể riêng cho nền tối. Chỉ dùng tên token trong canvas và code, không viết hex.

| Token                      | Đất sét                                 | Sân khấu (`theme-stage`)                                         | Dùng cho                                                                                           |
| -------------------------- | --------------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `bg`                       | `#F3F2F8`                               | `#0C0C14`                                                        | Nền trang, màu phẳng. Không chấm bi, không quầng màu.                                              |
| `surface`                  | `#FFFFFF`                               | `#161624`                                                        | Thẻ, bảng, ô nhập, nút phụ.                                                                        |
| `muted`                    | `#F7F6FB`                               | `#1F1F33`                                                        | Nền phụ: hàng bảng khi hover, ray tab, chip sảnh, skeleton.                                        |
| `border`                   | `#ECEAF4`                               | `#2A2A42`                                                        | Đường kẻ trong bảng, viền trong 1px của nút phụ và ô nhập.                                         |
| `ink`                      | `#1F1B3A`                               | `#F2F2F7`                                                        | Chữ chính. Không còn dùng làm viền.                                                                |
| `text-muted`               | `#5F5B7D`                               | `#A6A6C2`                                                        | Chữ phụ, nhãn (tương phản ≥ 4.5:1 trên `surface`).                                                 |
| `primary`                  | `#4B3BD1`                               | `#3DE0FF`                                                        | Link, focus ring (`ring` = `primary-face #6C5CFF` ở 32%; Sân khấu: `#3DE0FF` ở 40%).               |
| `c-primary` / `on-primary` | theo vai trò (bảng dưới)                | theo vai trò (bảng dưới)                                         | Mặt nút hành động chính và chữ trên mặt nút.                                                       |
| `role-bg` / `role-ink`     | theo vai trò (bảng dưới)                | màu vai trò ở 14% / màu vai trò                                  | Nhãn vai trò, icon mục đang chọn, mục đang chọn ở tab bar, ô đang chọn của bộ chọn nhân vật.       |
| `c-danger`                 | `#D93468`, chữ trắng                    | `#FF5C8A`, chữ `#2A0010`                                         | Nút Đóng bài, Loại thành viên, Xoá.                                                                |
| `c-disabled`               | `#ECEAF3`, chữ `#7E7A98`                | `#1A1A28`, chữ `#6E6E8A`                                         | Nút vô hiệu.                                                                                       |
| `success` / `-bg`          | `#1E7A45` / `#DDF6E7`                   | `#8CF5A8` / `rgba(140,245,168,.12)`                              | Đã lưu, Đã nộp, Đã xuất bản, "Đã nhận câu trả lời".                                                |
| `warning` / `-bg`          | `#8F4A00` / `#FFEFD2`                   | `#FFC46B` / `rgba(255,196,107,.14)`                              | Chưa lưu được, bị chốt khi đóng, băng mất kết nối.                                                 |
| `danger` / `-bg`           | `#B3214E` / `#FFE3EB`                   | `#FF7FA0` / `rgba(255,92,138,.14)`                               | Lỗi, ô nhập sai.                                                                                   |
| `info` / `-bg`             | `#0B6A85` / `#DCF3FA`                   | `#7FE6FF` / `rgba(61,224,255,.12)`                               | Thông báo trung tính, Đang chờ, Đang làm, Đang mở.                                                 |
| `neutral` / `-bg`          | `#55527A` / `#EFEDF6`                   | `#A6A6C2` / `rgba(255,255,255,.08)`                              | Nháp, Đã đóng, Đã kết thúc.                                                                        |
| `live` / `-bg`             | `#E8552B` / `#FFE3D6`                   | `#C6FF3D` / `rgba(198,255,61,.12)`                               | Vùng đang chạy duy nhất của màn: PIN ở sảnh, timer khi có câu hỏi, nhãn Đang chạy trong danh sách. |
| `choice-a..d`              | `#7FE0F5` `#C9A8FF` `#FFD27A` `#A8E87A` | `#3DE0FF` `#B18CFF` `#FFD23D` `#C6FF3D`, chữ `on-choice #0C0C14` | Đất sét: nền ô chữ cái A–D trên thẻ lựa chọn trắng. Sân khấu: mặt của cả khối đáp án.              |

Quy tắc:

- Không gradient ở bất kỳ đâu: nền, mặt nút, thanh tiến độ, chữ, logo. Độ nổi chỉ đến từ bóng (§3b).
- Chữ trên mặt nút màu là `on-primary` của vai trò (tông rất tối của chính màu đó), không dùng chữ trắng trên vàng, xanh lá, xanh ngọc. Chỉ `c-danger` ở Đất sét dùng chữ trắng.
- Trạng thái và lỗi không bao giờ chỉ thể hiện bằng màu: luôn có chữ, nhãn có chấm tròn hoặc icon (NFR-05).
- Lựa chọn A–D phân biệt được khi in đen trắng: chữ cái là bắt buộc, màu là phụ.
- Mỗi màn hình chỉ có **một** vùng dùng `live`. Ở sảnh chờ đó là PIN; khi có câu hỏi đó là timer. Nhãn Đang chạy cạnh timer dùng `info` thay cho `live`.

### Đất sét tối (F55, RB-97)

Người dùng chọn Sáng, Tối hoặc Theo máy ở trang Tài khoản (khách chọn ở đầu trang công khai). Chế độ Tối đặt `data-theme="dark"` ở `<html>` và ghi đè cùng bộ token của Đất sét ở `tokens.css`; Sân khấu (`theme-stage`) khai báo sau nên màn live và màn chiếu không đổi theo lựa chọn này.

| Token                              | Đất sét tối                       |
| ---------------------------------- | --------------------------------- |
| `bg` / `surface` / `muted`         | `#14131F` / `#1E1C2E` / `#262439` |
| `border` / `ink` / `text-muted`    | `#34314C` / `#EDECF6` / `#B0ADC9` |
| `primary` / `primary-face`         | `#AB9EFF` / `#8B7CFF`             |
| `c-danger` / `on-danger`           | `#FF6B93` / `#2A0010`             |
| `success`, `warning`, `danger`     | `#84E3A5`, `#FFC46B`, `#FF8FAB`   |
| `info`, `neutral`, `live`          | `#80DAF2`, `#B6B3CF`, `#FF9466`   |
| Nền trạng thái (`*-bg`), `role-bg` | màu chữ của chính nó ở 14–18%     |

Quy tắc: mặt nút theo vai trò, ô A–D và nghĩa của nhãn trạng thái giữ nguyên ở cả hai chế độ; chữ trên `surface` đạt tương phản ≥ 4.5:1 (NFR-05); vẫn dùng bóng mềm (đậm hơn), không chuyển sang viền trong như Sân khấu. Màn hình dùng tên token, không viết hex cho nền hay chữ, để tự đổi theo chế độ.

### Màu theo vai trò (role theme)

Mỗi vai trò có một nhãn và một màu chủ đạo. Màu đó là mặt nút chính, nhãn vai trò, icon mục đang chọn và nền nhấn trong giao diện của vai trò, nên nhìn màu là biết đang ở vai trò nào. Cài bằng class `role-teacher | role-learner | role-guest | role-admin` ở phần tử gốc, ghi đè `--c-primary`, `--on-primary`, `--role-bg`, `--role-ink`.

| Vai trò          | Nhãn             | Đất sét: `c-primary` / `on-primary` / `role-bg` / `role-ink` | Sân khấu: `c-primary` / `on-primary` | Phạm vi                                          |
| ---------------- | ---------------- | ------------------------------------------------------------ | ------------------------------------ | ------------------------------------------------ |
| Giáo viên        | Giáo viên        | `#FFB82E` / `#3A2200` / `#FFF0D6` / `#8A4B00` (vàng)         | `#FFD23D` / `#1A1400`                | Màn Teacher T-01 đến T-13 và màn host khi chiếu  |
| Người học        | Người học        | `#6CCB45` / `#0F3300` / `#E1F7D6` / `#24661A` (xanh lá)      | `#86E35F` / `#0F2A00`                | Bài tự làm S-01 đến S-11; live lớp dùng Sân khấu |
| Khách            | Khách            | `#3CCBEF` / `#00323F` / `#DCF3FA` / `#0B6A85` (xanh ngọc)    | `#3DE0FF` / `#00242E`                | Vào phòng và tham gia live G-01 đến G-07         |
| Quản trị tổ chức | Quản trị tổ chức | `#AA80FA` / `#1E0B45` / `#EEE6FF` / `#5A2EAB` (tím)          | không dùng                           | A-01 đến A-03; I-01, I-02 dùng nhãn "Tổ chức"    |

Trang chung (đăng nhập, lỗi, vào bằng PIN trên web, Tài khoản, Thông báo) và email không có nhãn vai trò, dùng màu vàng. Nhãn nằm dưới logo ở thanh bên (Teacher, Quản trị), đầu header (host, mobile). Màu nguy hiểm và màu trạng thái giữ nguyên ở mọi vai trò.

Trên canvas, bảng token v2.0 nằm ở artboard `V3-Foundations`. Các artboard thử dùng tên biến ngắn hơn: `--face` là `c-primary`, `--line` là `border`, `--brand` là `primary`, `--role-tint` là `role-bg`, `--role-text` là `role-ink`, `--ok` là `success` của Sân khấu, class `.stage` là `theme-stage`. Khi dựng lại hàng loạt artboard thì đổi sang tên ở file này.

## 3. Chữ

Hai họ chữ, cả hai có bộ chữ tiếng Việt trên Google Fonts:

- **Lexend** (weight 400–700) cho mọi chữ ở cả hai không khí. Lexend được thiết kế để dễ đọc, dấu tiếng Việt rõ ở cỡ nhỏ.
- **Unbounded** (weight 600–800) chỉ cho số lớn và vài tiêu đề ngắn trên Sân khấu: PIN, timer, số người, điểm, hạng, chữ cái A–D trên khối đáp án, tiêu đề "Vào phòng", "Bảng xếp hạng". Không dùng Unbounded cho đoạn văn hay nội dung câu hỏi.

Khai báo `family=Lexend:wght@400;500;600;700&family=Unbounded:wght@600;700;800`; trong code đóng gói cục bộ bằng `@fontsource-variable/lexend` và `@fontsource-variable/unbounded` (có bộ chữ tiếng Việt) để build không cần mạng; `--font` và `--font-display` ở `tokens.css`. Số lớn bật `font-variant-numeric: tabular-nums`. Khi thử font mới, kiểm tra các từ "Ướ, ỡ, ặ, ề, ỵ" ở cỡ nhỏ nhất và đậm nhất.

| Token         | Họ / cỡ / dòng                             | Weight | Dùng cho                                                                                   |
| ------------- | ------------------------------------------ | ------ | ------------------------------------------------------------------------------------------ |
| `display-pin` | Unbounded 112 / 112                        | 800    | PIN trên màn host (màu `live`). Timer host 96 / 100.                                       |
| `display`     | Unbounded 56–64 / 60–64                    | 700    | Số người đã vào, số đã trả lời, điểm tổng ở kết quả. Timer trên điện thoại 22 / 28.        |
| `h1`          | Lexend 28 / 36, chữ khít −1%               | 600    | Tiêu đề trang Teacher.                                                                     |
| `h2`          | Lexend 22 / 30                             | 600    | Tiêu đề khối, dialog. Nội dung câu hỏi trên host 34 / 46.                                  |
| `h3`          | Lexend 18 / 26                             | 600    | Tiêu đề thẻ. Nội dung câu hỏi trên 360 là 20–21 / 29–30.                                   |
| `body`        | Lexend 15 / 22 (desktop), 16 / 24 (mobile) | 400    | Chữ thường. Nút 15 / 20 weight 600. Lựa chọn A–D 16 / 22 (Đất sét 500, Sân khấu 600).      |
| `body-sm`     | Lexend 14 / 20                             | 400    | Bảng, chú thích, mô tả phụ.                                                                |
| `label`       | Lexend 14 / 20                             | 600    | Nhãn ô nhập, tiêu đề nhóm. Nhãn trạng thái 12 / 16 weight 500. **Không viết hoa toàn bộ.** |
| `caption`     | Lexend 12 / 16                             | 400    | Thời gian, mã môn, ghi chú rất phụ; không dùng cho nội dung chính.                         |

Lexend không dùng weight 800: chữ đậm nhất là 600–700. Dòng chữ ≤ 72 ký tự. Trên 360px, nội dung câu hỏi tối thiểu `h3`; lựa chọn tối thiểu 16px.

## 3b. Bộ component và icon

Web dùng bộ component của Aquora (React + Tailwind, ở `apps/web/src/ui`, class dùng chung ở `apps/web/src/styles/clay.css`) và icon **Lucide** (`lucide-react`, 18–20px, `strokeWidth` 2). Tên component trong code (`ChibiButton`, `QuizOptionButton`…) giữ nguyên khi chuyển sang v2.0, chỉ đổi lớp hình ảnh. Không dùng shadcn/ui làm lớp hình ảnh; vẫn có thể dùng Radix cho hành vi của Dialog, Select, Tabs rồi phủ class của Aquora lên.

Bóng là công cụ tạo độ nổi duy nhất (không viền mực, không bóng cứng, không gradient):

- `shadow-sm`: `0 1px 2px rgba(31,27,58,.06), 0 8px 18px -10px rgba(31,27,58,.22)`. Mục nav đang chọn, thẻ trong danh sách mobile, thẻ lựa chọn.
- `shadow-card`: `0 1px 2px rgba(31,27,58,.06), 0 22px 40px -22px rgba(31,27,58,.34)`. Thẻ lớn, bảng, tab bar nổi, khối hành động ở đáy mobile.
- Sân khấu không đổ bóng ra ngoài: thẻ dùng viền trong `inset 0 0 0 1px border` và một vệt sáng 1px phía trên `inset 0 1px 0 rgba(255,255,255,.05)`.

Thành phần:

- **Nút**: pill bo 999, cao 44 (desktop) / 52 (mobile); nút nhỏ `sm` cao 36 chỉ trong bảng và thanh công cụ desktop (mobile 44).
  - Chính: mặt `c-primary` màu đặc, chữ `on-primary` weight 600, bóng trong `inset 0 2px 0 rgba(255,255,255,.55), inset 0 -4px 0 rgba(0,0,0,.14)` cộng bóng màu dưới `0 12px 22px -12px` theo màu mặt ở khoảng 55%.
  - Phụ: mặt `surface`, viền trong 1px `border`, bóng nhẹ. Ghost: không nền, chữ `primary`. Nguy hiểm: `c-danger`. Vô hiệu: `c-disabled`, không bóng, không nhấc.
  - Hover nhấc 1px và sáng 103%; nhấn lún 1px, bóng màu dưới thu lại. Focus: vòng 4px `ring`.
- **Thẻ (Card)**: `surface`, bo 28 (thẻ lớn, dialog) hoặc 24 (thẻ trong danh sách mobile), `shadow-card`; thẻ con dùng `shadow-sm`.
- **Ô nhập**: cao 46 (desktop) / 52 (mobile), bo 16, nền `surface`, viền trong 1px `border` và bóng lõm `inset 0 2px 4px rgba(31,27,58,.05)`; icon bên trái thì lề trái 44. Focus: viền trong 2px `primary-face` cộng vòng `ring`. Lỗi: viền trong 2px `danger` cộng vòng `danger-bg`. Sân khấu: nền `#10101B`.
- **Nhãn trạng thái (StatusBadge)**: pill cao 26, chữ 12/16 weight 500, nền `-bg` của trạng thái, chấm tròn 6px màu chữ đứng trước chữ. **Nhãn vai trò**: cùng khung, không chấm, có icon 14px, nền `role-bg`, chữ `role-ink` weight 600.
- **Thanh bên Teacher / Quản trị / Learner desktop**: 256px, trong suốt trên `bg` (không viền phải). Đầu thanh: logo khối tròn màu `c-primary`, chữ "Aquora", nhãn vai trò. Mục cao 44, bo 14, chữ `text-muted` 500; mục đang chọn là viên `surface` với `shadow-sm`, chữ `ink` 600, icon `role-ink`. Cuối thanh: thẻ người dùng (chữ viết tắt trên `role-bg`, tên, email).
- **Tab bar mobile**: viên nổi cách mép 12px, bo 999, nền trắng 90%, `shadow-card`; mỗi mục cao 52 gồm icon 20 và nhãn 12; mục đang chọn nền `role-bg`, chữ `role-ink`.
- **Tabs**: ray pill nền `muted`; tab đang chọn là viên `surface` với `shadow-sm`.
- **Bảng**: nằm trong thẻ, không viền ngoài; header chữ `caption` 500 `text-muted`, đường kẻ 1px `border`; hàng cao 68 khi có dòng phụ (tên quiz và mã môn), 52 khi một dòng.
- **Thanh tiến độ**: cao 8, bo 999, nền `#ECEAF3`, phần đầy `c-primary` của vai trò. Trên Sân khấu, tiến độ câu là dãy đoạn 6px: câu đã qua `ink`, câu hiện tại `role-ink`, câu còn lại `border`.
- **Điều hướng câu (S-04)**: hàng chấm tròn 28px; đã trả lời nền `role-bg` chữ `role-ink`; đang xem nền `ink` chữ trắng; chưa trả lời nền `surface` viền trong `border`.
- **Lựa chọn A–D (`QuizOptionButton`)**:
  - Đất sét (làm bài tự do): thẻ `surface` bo 20, `shadow-sm`, cao ≥ 64; ô chữ cái 40 bo 12 nền `choice-x` với bóng trong. Đã chọn: nền `role-bg`, viền 2px `c-primary`, dấu tick `role-ink` bên phải. Không có trạng thái đúng/sai trước công bố.
  - Sân khấu (live): cả khối là mặt `choice-x` màu đặc, chữ `on-choice`, bóng trong như nút; ô chữ cái 40 bo 12 nền `rgba(12,12,20,.14)`, chữ Unbounded 800. Đã chọn: vòng trắng 3px cách khối 3px và icon khoá; các ô còn lại mờ còn 40%.
  - Host: khối cao 112, chữ 26/34, ô chữ cái 56, lưới 2 × 2 cách 20px. Khi câu đang chạy không đánh dấu đáp án đúng.
- **Chip sảnh (T-05)**: pill cao 44 nền `muted` viền trong `border`, mặt nhân vật 32px, tên, nút loại tròn 30px có `aria-label`.
- **Công tắc**: 52 × 30, bật nền `c-primary` của vai trò (không dùng `live`, vì PIN đã là vùng live), núm tròn 24.
- **Dialog**: thẻ bo 28 trên lớp phủ `rgba(31,27,58,.5)` (Sân khấu `rgba(0,0,0,.6)`); tiêu đề `h2`; nút chính ở góc phải. Khi hộp hiện cho cả phòng xem (chiếu mã QR), nền phía sau làm mờ `blur(14px)`.
- **EmptyState**: icon 24 trong ô bo 16 nền `role-bg`, chữ `role-ink`.

Component nghiệp vụ (danh mục ở `docs/design/02` §7): `ChibiButton` (variant primary/secondary/ghost/danger; size sm/md/lg/icon), `QuizOptionButton` (A–D, state idle/selected/locked; correct/wrong chỉ sau công bố), `FloatingButton`, StatusBadge, PinDisplay, Timer, ConnectionBanner, LeaderboardRow, EmptyState.

### Nhân vật của người tham gia (BR-GST-05)

Nhân vật là SVG tự vẽ, hệ toạ độ 200 × 200, viền 4px màu `#2B2340` (giữ từ v1.0: nét viền thuộc hình vẽ nhân vật, không phải của giao diện), ba thuộc tính chọn từ danh mục cố định (RB-35): **con vật** (Mèo, Gấu, Cáo, Cánh cụt, Slime), **màu lông** (Cam `#FF9A3D`, Hồng `#FF8FB1`, Bạc hà `#5EE6C0`, Tím `#B58CFF`, Xanh trời `#4DD0F5`, Chanh `#FFE14D`) và **phụ kiện** (Không, Nón phù thủy, Kính râm, Vương miện, Tai nghe, Nơ). Mã nguồn: `Avatar` trong `docs/design/prototypes/chibi-buttons/LobbyJoin.tsx`, bản trong app ở `apps/web/src/ui/Character.tsx`.

- Ba khung vẽ: toàn thân (màn chọn ở G-01), đầu (ô chọn con vật và phụ kiện), mặt (32px cạnh tên ở chip sảnh T-05 và dòng leaderboard T-07, G-05; 88px trên bục ba hạng đầu ở T-07).
- Chỉ hiện ở lúc vào sảnh, sảnh chờ và leaderboard. Không đặt ở màn trả lời câu hỏi, không dùng làm định danh.
- Mỗi lựa chọn có tên chữ (`aria-label` và nhãn giá trị bên phải tiêu đề nhóm). Ô đang chọn nền `role-bg` và viền trong 2px `role-ink`; màu lông đang chọn có vòng trắng và dấu tick. Không chỉ dựa vào màu.
- Hoạt ảnh nhún và chớp mắt chỉ ở màn chọn; tắt khi `prefers-reduced-motion`.

## 4. Khoảng cách, bán kính, vùng chạm

- Thang 4px: `4 8 12 16 24 32 48 64`. Lề trang mobile 16px; Teacher 28–32px; host 36px.
- Bán kính: 12 (ô chữ cái, nút vuông nhỏ), 14 (mục nav), 16 (ô nhập), 20 (thẻ lựa chọn, băng thông báo), 24 (thẻ trong danh sách mobile, khối đáp án host), 28 (thẻ lớn, dialog), 999 (nút, nhãn, chip, tab bar).
- Vùng chạm ≥ 44×44 (desktop nút cao 44, mobile 52). Bốn lựa chọn xếp dọc cách nhau 14–16px (bóng mềm không cần khoảng 20px như bóng cứng của v1.0); trên 360px bốn lựa chọn xếp 1 cột, mỗi ô cao ≥ 64px.
- Nút chính luôn ở **góc dưới phải** (desktop) hoặc **đáy màn hình, trải rộng** (mobile). Nút huỷ/phụ ở bên trái nút chính, kiểu ghost hoặc phụ.

## 5. Bố cục theo bề mặt

- **Teacher workspace (≥1024, Đất sét)**: thanh bên trái 256px (Quiz, Hoạt động, Lớp, Tài khoản; nhóm Tổ chức cho quản trị viên), nội dung một cột rộng tối đa 1120px, căn trái, chữ mặc định 15px. Tiêu đề trang có một dòng mô tả ngắn bên dưới; nút chính ở bên phải tiêu đề.
- **Host khi chiếu (T-05 → T-07, Sân khấu)**: 1280 × 720, nền `bg` phẳng, không thanh bên. Header 76px: tên quiz, nhãn trạng thái phiên, nhãn vai trò, số người ở bên phải. Giữa: PIN và mã QR (sảnh), câu hỏi và 4 khối đáp án (đang chạy), bục ba hạng đầu và bảng hạng còn lại (kết thúc). Footer 92px: hàng điều khiển ở góc phải (Huỷ phiên, Bắt đầu phiên; Kết thúc phiên, Chuyển câu; Về Hoạt động, Xem báo cáo). Mọi chữ đọc được từ cuối lớp: không dưới 20px.
- **Guest live và live lớp (360 và desktop, Sân khấu)**: một cột, header 60px không viền dưới (nhãn vai trò, tiến độ hoặc tên phiên, timer hoặc trạng thái phiên), nội dung, khối trạng thái hoặc nút ở đáy. Không có menu hamburger ở Guest. Bản desktop một cột rộng tối đa 640px.
- **Learner làm bài tự do (360, Đất sét)**: một cột, header 60px (nhãn vai trò, tiến độ, trạng thái lưu), nội dung, khối hành động nổi ở đáy (bo 28, `shadow-card`) chứa Câu trước, Câu tiếp và Nộp bài. Trang chính có tab bar nổi.
- **Learner desktop (từ 1024px, Đất sét)**: thanh bên 256px (nhãn vai trò, Trang chính, Lịch sử, Tài khoản) + thanh tiêu đề 64px + một cột nội dung rộng tối đa 760px căn giữa; nút đầy ngang chuyển thành nút rộng tối thiểu 260px. Cùng nội dung và trạng thái với bản 360. Chuông thông báo (mở N-01) nằm ở thanh tiêu đề của Teacher và Learner; mục Tài khoản dẫn tới C-07.

Sơ đồ G-03 (trả lời câu hỏi, 360, Sân khấu):

```
┌──────────────────────────────┐
│ [Khách] Câu 3/10      00:18  │  header: nhãn vai trò, tiến độ, timer (live, Unbounded)
│ ▬▬ ▬▬ ▬▬ ── ── ── ── ── ── ──│  tiến độ chia đoạn
├──────────────────────────────┤
│ Hàm băm h(k) = k mod 7...    │  h3 21/30, tối đa 4 dòng, cuộn nếu dài
│                              │
│ █ A  Ô số 1                 █│  khối màu đặc, chữ cái trong ô vuông bo 12
│ █ B  Ô số 2            khoá █│  đã chọn: vòng trắng, các ô khác mờ 40%
│ █ C  Ô số 3                 █│  các khối cách nhau 16px
│ █ D  Ô số 5                 █│
├──────────────────────────────┤
│ ✓ Đã nhận câu trả lời        │  khối trạng thái success, kèm "Chờ giáo viên chuyển câu"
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

## 6b. Dạng câu hỏi

Tám dạng câu (BRD RB-02a đến RB-02h) vẽ ở page "Dạng câu hỏi" trên canvas. Quy tắc chung:

- **Trả lời (Sân khấu):** một đáp án, Đúng/Sai và khảo sát chạm một lần là gửi; các dạng còn lại có nút Gửi ở đáy, nhiều đáp án thì nút đếm số đã chọn. Sắp xếp đổi chỗ bằng tay nắm hoặc nút lên xuống 44px; ghép cặp chạm vế trái rồi vế phải, vế đã dùng mờ đi. Khảo sát và trả lời mở có nhãn "không tính điểm" (RB-17a).
- **Host:** đáp án đúng có nhãn Đúng kèm dấu tick, không chỉ dựa vào màu; trả lời mở ẩn được từng câu trước khi chiếu, không hiện tên người viết.
- **Soạn (T-02, Đất sét):** nút dạng cạnh "Câu n / 10" mở hộp chọn 8 dạng; đổi dạng giữ nội dung câu, xoá lựa chọn và đáp án. Giới hạn theo `QUESTION_LIMITS` ở contracts, bộ đếm n/max ở góc nhãn, nút Thêm tắt khi đủ. Điền đáp án có ô "Thử một câu trả lời". Chân thẻ soạn có nhãn Tính điểm hoặc Không tính điểm và In được lên phiếu tô.
- **Kiểm tra (T-03):** lỗi liệt kê theo câu kèm dạng và nút "Sửa câu n"; trong T-02 danh sách câu có chấm đỏ đếm lỗi, ô sai viền đỏ, thông báo ngay dưới ô có biểu tượng.

## 7. Chuyển động

Chỉ phản hồi hành động: hover nhấc 1px (120ms); nhấn lún 1px và bóng màu dưới thu lại (100ms); chọn đáp án ở live → các ô còn lại mờ dần trong 160ms; gửi đáp án → khối "Đã nhận" trượt lên 160ms; chuyển câu mờ dần 200ms; 5 giây cuối timer nhịp nhẹ 1 lần/giây. Không có hiệu ứng khi tải trang, không confetti, không hạt bay. Tôn trọng `prefers-reduced-motion`: tắt nhấc, nhịp timer và hoạt ảnh nhân vật, giữ đổi màu.

## 8. Giọng văn

Tiếng Việt, câu chủ động, sentence case. Nút nói đúng việc và giữ cùng tên suốt luồng: "Xuất bản" → toast "Đã xuất bản"; "Bắt đầu phiên"; "Chuyển câu"; "Kết thúc phiên"; "Nộp bài" → "Đã nộp bài". Lỗi nói rõ chuyện gì và làm gì tiếp: "Chưa lưu được câu 3. Kiểm tra mạng rồi bấm Thử lại." Màn hình rỗng là lời mời: "Chưa có quiz nào. Tạo quiz đầu tiên."

Thuật ngữ cố định: Quiz · Phiên trực tiếp (một lần tổ chức) · Quiz trực tiếp (tên chế độ, đối lập với Giao bài) · Bài được giao · Lớp · Lượt làm · Người tham gia (live) · Người học (tài khoản). Không dùng "người chơi", "học viên", "học sinh". Ngoại lệ có chủ ý: nút vào sảnh ở G-01 ghi "Sẵn sàng chiến!" theo yêu cầu của chủ dự án.

## 9. Nên / không nên

Nên: khi chiếu mã QR hay mã PIN cho cả phòng xem, làm mờ (blur) mọi dữ liệu cá nhân phía sau như tên và email người học; màn chiếu có công tắc ẩn nhân vật (RB-42); một điểm nhấn mỗi màn (nút chính theo màu vai trò, hoặc vùng `live` trên Sân khấu); số lớn có nhãn nhỏ bên dưới; bảng có header dính; mọi thứ bấm được cùng một công thức bóng; focus ring 4px thấy rõ trên cả nền sáng và nền tối; dòng phụ dưới tên quiz ghi mã môn (CSC…).

Không nên: gradient ở bất kỳ đâu (nền, nút, chữ, thanh tiến độ, logo); viền mực dày, bóng cứng, nền chấm bi của v1.0; eyebrow viết hoa tracked-out; icon emoji; Unbounded cho đoạn văn; nhân vật ở màn đang trả lời câu hỏi; meme, confetti; "→" sau chữ nút; dấu "·" nối chuỗi meta trong nội dung người dùng đọc; màu làm cách duy nhất phân biệt A–D hay đúng/sai; chữ trắng trên mặt nút vàng, xanh lá, xanh ngọc; hex cho nền hay chữ trong màn hình (chế độ Tối không đổi theo được).

## 10. Hướng dẫn cho agent

`apps/web` chạy v2.0 từ F35 (SCRUM-173): token ở `apps/web/src/styles/tokens.css` (Đất sét ở `:root`, Sân khấu ở `theme-stage`, vai trò ở `role-*`), thành phần ở `clay.css`, font Lexend và Unbounded. Cuối `tokens.css` còn bí danh cho tên biến v1.0 (`--foreground`, `--muted-foreground`, `--accent`, `--host-*`…) để màn cũ nhận màu mới; màn mới dùng tên token ở §2. `HostShell` và `GuestShell` (khách, người học khi chơi live) đặt `theme-stage`; màn khác không tự đổi nền. Chế độ Tối của khu làm việc do `lib/theme.ts` đặt `data-theme` ở `<html>` (§2, Đất sét tối).

Khi sinh UI cho Aquora (màn hình phát sinh, sửa màn hình có sẵn):

1. Đọc file này, `apps/web/README.md` và `docs/design/06-ai-screen-guide.md` (prompt mẫu, khuôn màn hình, danh sách kiểm tra) trước. Tìm một màn hình tương tự trong `apps/web/src/screens/**`, artboard cùng nhóm, hoặc artboard `V3-…` ở page "Thử nghiệm v3" làm mẫu cho v2.0.
2. Dùng tên token (không hex), thành phần ở `apps/web/src/ui` (Button, Form, Badge, Feedback, Layout, Character, Toast) và khung ở `apps/web/src/shells` (TeacherShell, LearnerShell, GuestShell, HostShell, PublicShell). Màn live (host, khách, live lớp) đặt `theme-stage` ở gốc qua shell, không tự đổi màu nền. Không vẽ lại nút, thẻ, ô nhập; không dùng shadcn/ui làm lớp hình ảnh.
3. Đường dẫn khai báo ở `apps/web/src/routes.ts`; màn hình đặt ở `apps/web/src/screens/<nhóm>/` và gắn vào route bằng một `page.tsx` trong `apps/web/src/app/` (Next.js App Router); trang cần đăng nhập đặt trong nhóm `(app)`, dưới thư mục giao diện (`teacher/`, `learn/`, `org/`). URL viết tiếng Anh (`/teacher/quizzes`, `/learn/history`), chữ hiển thị vẫn tiếng Việt.
4. Mỗi màn hình có dữ liệu máy chủ kèm trạng thái rỗng, đang tải, lỗi (và mất kết nối, đã khoá, không có quyền nếu áp dụng) bằng `EmptyState`, `ErrorState`, `Skel*`.
5. Kiểm tra ở 360px và 1280px (Teacher từ 1024px); thuật ngữ và giọng văn theo §8; không thêm tính năng ngoài BRD §5.1.
6. Thêm mã màn hình, artboard và cập nhật số liệu theo quy trình "Thêm một màn hình mới" ở `docs/design/README.md`.

## 11. Quyết định đã chốt

Chủ sản phẩm xác nhận ngày 17/11/2026 khi chốt v2.0:

- **Hướng hình ảnh:** chọn ghép Đất sét (khu làm việc) và Sân khấu (live, màn chiếu) trong 5 hướng đã so sánh ở trang moodboard "Hướng giao diện Aquora" (Đất sét, Bento, Kính cực quang, Sân khấu, Khối màu). Lý do: bản Chibi v1.0 đại trà và mang cảm giác đồ chơi thiếu nhi, trong khi người dùng chính là giảng viên và sinh viên; Đất sét vẫn vui nhưng trưởng thành và chi phí đổi thấp (chủ yếu đổi token); Sân khấu cho màn live năng lượng và tương phản cao trên máy chiếu.
- **Không gradient:** chủ dự án bỏ hết gradient sau khi xem bản thử (nền, mặt nút, thanh tiến độ, logo đều là màu đặc). Độ nổi chỉ đến từ bóng mềm và lớp sáng, tối bên trong mặt nút.
- **Chữ:** Lexend thay Baloo 2 cho mọi chữ; Unbounded chỉ cho số lớn và tiêu đề ngắn trên Sân khấu.
- **Phạm vi Sân khấu:** cả màn host lẫn màn khách và người học khi chơi live (trước đây chỉ màn host có nền tối).
- **Giữ nguyên từ v1.0:** màu theo vai trò (vàng, xanh lá, xanh ngọc, tím), nhãn A–D bằng chữ cái, nhãn trạng thái bằng chữ, một vùng live mỗi màn, nhân vật tự vẽ và phạm vi xuất hiện của nhân vật, giọng văn và thuật ngữ.
- **Việc còn lại:** dựng lại 228 artboard v1.0 trên canvas theo v2.0; đổi token, component, shell và font ở `apps/web`. Hai chỗ ở bản thử lệch file này, sửa khi dựng lại: công tắc ẩn nhân vật ở V3-T05 còn dùng màu `live`, nhãn Đang chạy ở V3-T06 còn dùng `live` thay vì `info`.

Chủ sản phẩm xác nhận ngày 10/11/2026 khi chốt v1.0, vẫn giữ ở v2.0:

- **Hạn liên kết trong email:** lời mời và liên kết kích hoạt 7 ngày (RB-32), xác minh email 24 giờ, đặt lại mật khẩu 30 phút. Email E-01..E-04 và màn hết hạn ghi đúng các hạn này.
- **Giá và thanh toán Enterprise:** thẻ gói ở A-01 dùng dữ liệu mẫu, có chú thích là dữ liệu mẫu; chưa có bước thanh toán, tạo tổ chức xong dùng ngay.
- **Không có bản tablet cho giáo viên:** giao diện giáo viên dùng máy tính từ 1024px (NFR-05, Q13); người học và khách dùng bản 360px và desktop (§5).
- **Nhân vật trên màn chiếu:** giáo viên có công tắc ẩn nhân vật ở T-05 (RB-42, Q11); nhân vật không xuất hiện ở màn đang trả lời (§9).
- **Ô đáp án ở T-02:** giữ ô một dòng cho MVP; đáp án dài cuộn ngang khi sửa.
