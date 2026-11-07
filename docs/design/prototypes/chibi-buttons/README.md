# Prototype: Chibi Buttons (Playful 3D-Tactile)

Bộ nút phong cách chibi / casual game (bo góc lớn, viền cartoon 3px, bóng cứng, lún khi bấm) dựng theo yêu cầu ngày 04/11/2026. Chủ dự án đã chọn hướng này cho toàn bộ sản phẩm (04/11/2026): `DESIGN.md` v0.2 và canvas Design v2 (228 artboard) đã theo phong cách chibi. File TSX ở đây là nguồn gốc của bộ component web; CON-04 đã sửa ở BRD v0.5.

- Mã nguồn: `ChibiButton.tsx` (React 18 + TypeScript + Tailwind 3 + `lucide-react`). Một file, gồm token, `ChibiButton`, `QuizOptionButton`, `FloatingButton` và màn showcase.
- Demo chạy trực tiếp: https://claude.ai/artifact/H16VDfoUvDxVnaoHjvVhAQ (artifact riêng tư; trong demo `lucide-react` được thay bằng shim cùng SVG vì bản UMD không chạy trong sandbox).

## Design tokens

| Variant  | face (mặt nút) | shade (bóng đáy) | chữ       |
| -------- | -------------- | ---------------- | --------- |
| primary  | `#FFC53D`      | `#D98E00`        | `#2B2340` |
| success  | `#58CC02`      | `#3E9A00`        | `#2B2340` |
| danger   | `#FF5C8A`      | `#C92A5C`        | `#2B2340` |
| info     | `#1CC8EE`      | `#0E8FB0`        | `#2B2340` |
| purple   | `#A66CFF`      | `#6E3BCC`        | `#2B2340` |
| neutral  | `#FFFFFF`      | `#CFCBE0`        | `#2B2340` |
| disabled | `#E6E3F0`      | `#B9B4CC`        | `#9A95B0` |

- Viền cartoon: `3px solid #2B2340` (ink). Đáp án A–D: A info, B purple, C primary, D success.
- Bóng cứng (hai lớp, không blur): `0 {depth} 0 0 {shade}, 0 {depth} 0 3px #2B2340`. `depth` theo size: sm 4px · md 6px · lg 8px · icon 5px.
- Hover: `translateY(-2px)`, sáng 105%. Active: `translateY(+depth)` và bóng về 0 (`0 0 0 0 shade, 0 0 0 3px ink`). Disabled: giữ bóng xám, không transform.
- Nảy sau khi thả: keyframe `squish` 260ms (`translateY(depth) scale(1.04,.92)` → `translateY(-3px) scale(.97,1.05)` → `none`), easing `cubic-bezier(.34,1.56,.64,1)`.
- Bán kính: sm `rounded-xl` (12) · md `rounded-2xl` (16) · lg và card đáp án `rounded-3xl` (24) · nút tròn `rounded-full`.
- Chữ trên mặt nút luôn là mực đậm `#2B2340` (kể cả success, danger, info, purple) để đủ tương phản. Chữ: Baloo 2 (800 cho nút, 600–700 cho tiêu đề và chữ cái A–D), có đủ dấu tiếng Việt. Icon Lucide `strokeWidth 2.75–3`.

## Màn Lobby Join & Character Customizer (`LobbyJoin.tsx`)

Màn khách nhập PIN, biệt danh và tùy biến nhân vật trước khi vào sảnh. Demo: https://claude.ai/artifact/M5EgCTek1ppmSLW4VeEsiM (riêng tư). Import `ChibiButton`, công thức class `BASE` và `chibiVars` từ `ChibiButton.tsx`, nên nút, ô chọn và viên kẹo màu dùng đúng bóng cứng và hiệu ứng lún của bộ nút.

- **Nhân vật** vẽ bằng SVG thuần trong React (không ảnh ngoài): 5 con vật (mèo, gấu, cáo, cánh cụt, slime), 6 màu lông dạng viên kẹo, 6 lựa chọn phụ kiện (không, nón phù thủy, kính râm, vương miện, tai nghe, nơ). State `{ skin, color, accessory }` nằm trong React state; bấm là đổi ngay trên màn chiếu, và các ô chọn hiển thị trước kết quả bằng đầu nhân vật thu nhỏ.
- **Xúc xắc ngẫu nhiên**: `ChibiButton size="icon" variant="purple"` với icon `Dices`, xoay `roll`, luôn ra bộ khác bộ hiện tại.
- **Validation**: PIN đúng 6 số (lọc ký tự không phải số khi gõ), biệt danh 1–16 ký tự. Sai thì ô rung (`shake`), hiện thông báo vui, focus vào ô lỗi. Nút "Thử vào bằng link" trong demo chuyển PIN sang chế độ cố định chỉ đọc như khi vào bằng link.
- **Bottom actions**: công tắc âm thanh chibi (`role="switch"`, nối với `chibiSound.enabled`) và `ChibiButton variant="success"` "SẴN SÀNG CHIẾN!" với icon `Rocket` (dùng icon Lucide thay emoji theo DESIGN.md).
- **Chuyển động**: nhân vật nhún `float` kèm bóng dưới chân, chớp mắt `blink`, sao nền trôi `drift`; mọi animation tắt khi `prefers-reduced-motion`.
- **Sau khi bấm sẵn sàng**: chuyển sang trạng thái "Đã vào sảnh!" có nhân vật, tên và vài bạn khác (dữ liệu mẫu), nút "Sửa nhân vật" quay lại.
- **Truy cập**: ô chọn là `role="radio"` trong `radiogroup`, lỗi có `role="alert"`, mọi icon trang trí `aria-hidden`.

**Phạm vi:** chủ dự án đã giữ tùy biến nhân vật trong MVP (04/11/2026). BRD v0.5 thêm BR-GST-05, RB-35/36 và dữ liệu `skin`, `color`, `accessory` ở DR-04; nhân vật hiện ở vào phòng, sảnh chờ (khách và giáo viên T-05) và leaderboard. Q11 đã chốt 04/11/2026: nhân vật chỉ trong phiên live, giáo viên có công tắc ẩn nhân vật trên màn chiếu (RB-42).
