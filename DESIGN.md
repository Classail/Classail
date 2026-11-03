# DESIGN.md — Aquora (IAP)

Trạng thái: **bản nháp v0, chưa chốt** (03/11/2026). Đã dựng thành 34 màn hình + trạng thái trên Figma theo file này (xem `docs/design/04`). Đây là nguồn sự thật dùng chung cho Figma, code và mọi agent AI sinh UI trong repo. Mọi thay đổi design đi theo thứ tự: sửa ở Figma → cập nhật file này → sửa code. Căn cứ: BRD v0.4 (`docs/brd`), kế hoạch tái cấu trúc (`docs/design/02`), đối chiếu file cũ (`docs/design/03`).

## 1. Sản phẩm và không khí

Aquora là nền tảng quiz cho lớp học Việt Nam: giáo viên soạn một quiz trắc nghiệm rồi tổ chức **trực tiếp** (PIN, timer, leaderboard cuối phiên) hoặc **giao bài** cho lớp làm tự do. Ba bề mặt: Teacher workspace (desktop), Learner app (mobile 360 trước), Guest live (mobile, không đăng nhập).

Không khí: **phòng học sáng, yên, rõ ràng**. Không phải "game show". Thứ duy nhất được phép lớn tiếng là _thời gian_ và _con số đang chạy_ (PIN, timer, số người đã trả lời). Mọi thứ khác lùi lại để nhường chỗ cho câu hỏi.

Một ý để nhớ: giao diện giống **bảng lớp được kẻ sẵn**: nền sáng, một đường kẻ mảnh phân vùng, chữ đậm chỉ ở tiêu đề câu hỏi và số, hành động chính luôn ở cùng một góc.

Không sao chép Wayground / Quiz.com / Kahoot (CON-04): không avatar nhân vật, không meme phản hồi, không nút đáp án đặt tên theo màu, không confetti.

## 2. Màu theo vai trò

Chỉ dùng tên vai trò trong Figma và code; hex ở đây là giá trị primitive mode sáng. Mode tối để sau MVP.

| Vai trò (token)  | Hex       | Dùng cho                                                                     |
| ---------------- | --------- | ---------------------------------------------------------------------------- |
| `bg`             | `#EEF2F1` | Nền trang (Teacher, Learner).                                                |
| `surface`        | `#FFFFFF` | Thẻ, bảng, ô nhập.                                                           |
| `surface-raised` | `#F7F9F8` | Hàng đang chọn, header bảng.                                                 |
| `border`         | `#D5DDDA` | Đường kẻ, viền ô nhập.                                                       |
| `text`           | `#15262B` | Chữ chính (tương phản 13:1 trên `surface`).                                  |
| `text-muted`     | `#56696E` | Chữ phụ, nhãn (tương phản ≥ 5:1).                                            |
| `primary`        | `#0B6E73` | Hành động chính (Xuất bản, Bắt đầu phiên, Nộp bài), link, focus ring.        |
| `primary-hover`  | `#085A5E` |                                                                              |
| `on-primary`     | `#FFFFFF` |                                                                              |
| `live`           | `#E4572E` | Chỉ cho timer, PIN, "đang chạy". Không dùng làm nút thường.                  |
| `live-bg`        | `#FDEDE7` | Nền nhạt cho banner live/đếm ngược.                                          |
| `host-bg`        | `#10262B` | Nền màn hình host khi chiếu (T-05, T-06, T-07). Chữ trên nền này: `#F2F7F6`. |
| `success`        | `#1F7A3E` | Đã lưu, đã nộp, đã nhận.                                                     |
| `warning`        | `#9A6A00` | Chưa lưu được, câu còn trống.                                                |
| `danger`         | `#B3261E` | Lỗi, kết thúc sớm, loại thành viên.                                          |
| `info`           | `#2C5F9E` | Thông báo trung tính.                                                        |
| `choice-a`       | `#2C5F9E` | Lựa chọn A (kèm chữ **A** và hình tròn).                                     |
| `choice-b`       | `#9A3F57` | Lựa chọn B (chữ **B** + hình vuông).                                         |
| `choice-c`       | `#8A6A00` | Lựa chọn C (chữ **C** + hình tam giác).                                      |
| `choice-d`       | `#2E7D5B` | Lựa chọn D (chữ **D** + hình thoi).                                          |

Quy tắc:

- Trạng thái/lỗi không bao giờ chỉ thể hiện bằng màu: luôn có chữ và icon (NFR-05).
- Lựa chọn A–D phân biệt được khi in đen trắng: chữ cái và hình là bắt buộc, màu là phụ.
- Mỗi màn hình chỉ có **một** vùng dùng `live`. Nếu đã có timer thì PIN không dùng `live` nữa.
- Không gradient trang trí, không bóng đổ mềm đồng loạt. Độ nổi thể hiện bằng `border` và `surface-raised`.

## 3. Chữ

Một họ chữ: **Be Vietnam Pro** (Google Fonts, đủ dấu tiếng Việt). Số lớn (PIN, timer, điểm) dùng cùng họ, weight 700–800, bật `font-variant-numeric: tabular-nums` để số không nhảy khi đếm.

| Token         | Cỡ / dòng | Weight | Dùng cho                                                               |
| ------------- | --------- | ------ | ---------------------------------------------------------------------- |
| `display-pin` | 72 / 80   | 800    | PIN trên màn host; timer host.                                         |
| `display`     | 48 / 56   | 700    | Timer trên điện thoại, điểm tổng ở kết quả.                            |
| `h1`          | 32 / 40   | 700    | Tiêu đề trang Teacher.                                                 |
| `h2`          | 24 / 32   | 700    | Tiêu đề khối, nội dung câu hỏi trên host.                              |
| `h3`          | 20 / 28   | 600    | Tiêu đề thẻ, nội dung câu hỏi trên điện thoại.                         |
| `body`        | 16 / 24   | 400    | Mặc định. Lựa chọn A–D dùng `body` weight 500.                         |
| `body-sm`     | 14 / 20   | 400    | Bảng dày, chú thích trong Teacher.                                     |
| `label`       | 13 / 16   | 600    | Nhãn ô nhập, nhãn trạng thái. **Không viết hoa toàn bộ.**              |
| `caption`     | 12 / 16   | 400    | Chỉ cho thời gian, mã, ghi chú rất phụ; không dùng cho nội dung chính. |

Dòng chữ ≤ 72 ký tự. Trên 360px, nội dung câu hỏi tối thiểu `h3`; lựa chọn tối thiểu `body`.

## 4. Khoảng cách, bán kính, vùng chạm

- Thang 4px: `4 8 12 16 24 32 48 64`. Lề trang mobile 16px; Teacher 24–32px.
- Hai mức bán kính: `radius-sm = 6` (ô nhập, badge, nút phụ) và `radius-lg = 12` (thẻ, nút lựa chọn, dialog). Không có mức thứ ba.
- Vùng chạm ≥ 44×44; khoảng cách giữa 4 nút lựa chọn ≥ 8px; trên 360px bốn nút xếp 1 cột, mỗi nút cao ≥ 56px.
- Nút chính luôn ở **góc dưới phải** (desktop) hoặc **đáy màn hình, trải rộng** (mobile). Nút huỷ/phụ ở bên trái nút chính, kiểu ghost.

## 5. Bố cục theo bề mặt

- **Teacher workspace (≥1024)**: thanh điều hướng trái 240px (Quiz · Hoạt động · Lớp · Tài khoản), nội dung một cột rộng tối đa 1120px, căn trái. Bảng dùng `body-sm`, hàng cao 48px.
- **Host khi chiếu (T-05 → T-07)**: nền `host-bg`, toàn màn, không sidebar. Trên cùng: tên quiz + trạng thái phiên (chữ) + số người. Giữa: PIN hoặc câu hỏi. Dưới: hàng điều khiển (Chuyển câu, Kết thúc) ở góc phải. Mọi chữ đọc được từ cuối lớp: không dưới `h2`.
- **Learner / Guest (360)**: một cột, header mỏng 48px (tên bài · trạng thái lưu/kết nối), nội dung, thanh hành động cố định ở đáy. Không có menu hamburger ở Guest.

Sơ đồ G-03 (trả lời câu hỏi, 360):

```
┌──────────────────────────────┐
│ Câu 3/10          ⏱ 00:18    │  header: tiến độ + timer (live)
├──────────────────────────────┤
│ Hàm băm h(k) = k mod 7...    │  h3, tối đa 4 dòng, cuộn nếu dài
│                              │
│ ┌ A ● ──────────────────────┐│  choice-a, chữ A + hình, body 500
│ ├ B ■ ──────────────────────┤│
│ ├ C ▲ ──────────────────────┤│
│ └ D ◆ ──────────────────────┘│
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

Chỉ phản hồi hành động: nút lựa chọn nhấn xuống (80ms), banner "Đã nhận" trượt lên (160ms), chuyển câu mờ dần (200ms), 5 giây cuối timer đổi sang `live` và nhịp nhẹ 1 lần/giây. Không có hiệu ứng khi tải trang, không hover-lift cho thẻ. Tôn trọng `prefers-reduced-motion`: tắt nhịp timer, giữ đổi màu.

## 8. Giọng văn

Tiếng Việt, câu chủ động, sentence case. Nút nói đúng việc và giữ cùng tên suốt luồng: "Xuất bản" → toast "Đã xuất bản"; "Bắt đầu phiên"; "Chuyển câu"; "Kết thúc phiên"; "Nộp bài" → "Đã nộp bài". Lỗi nói rõ chuyện gì và làm gì tiếp: "Chưa lưu được câu 3. Kiểm tra mạng rồi bấm Thử lại." Màn hình rỗng là lời mời: "Chưa có quiz nào. Tạo quiz đầu tiên."

Thuật ngữ cố định: Quiz · Phiên trực tiếp · Bài được giao · Lớp · Lượt làm · Người tham gia (live) · Người học (tài khoản).

## 9. Nên / không nên

Nên: một điểm nhấn mỗi màn; số lớn có nhãn nhỏ bên dưới; bảng có header dính; focus ring 2px `primary` thấy rõ trên mọi nền.

Không nên: eyebrow viết hoa tracked-out; thẻ bo tròn đồng loạt với bóng xám; gradient nền; icon emoji; "→" sau chữ nút; dấu "·" nối chuỗi meta trong nội dung người dùng đọc; màu làm cách duy nhất phân biệt A–D hay đúng/sai.

## 10. Hướng dẫn cho agent

Khi sinh UI cho Aquora: đọc file này trước; dùng tên token (không hex); dùng component ở `docs/design/02` §7 thay vì vẽ lại; mọi màn hình kèm trạng thái rỗng/tải/lỗi; kiểm tra ở 360px và 1280px; không thêm tính năng ngoài BRD §5.1.
