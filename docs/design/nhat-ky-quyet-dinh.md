# Nhật ký quyết định design

Ghi lý do và lịch sử của các quyết định giao diện. **Quy tắc hiện hành nằm ở [`DESIGN.md`](../../DESIGN.md)**; khi hai tệp lệch nhau thì `DESIGN.md` đúng. Các mục giữ nguyên lời lúc chốt, nên có chỗ nói về thứ đã bị thay; chỗ đó ghi rõ thay bằng gì. Ký hiệu § trỏ tới mục của `DESIGN.md`.

Thêm quyết định mới: viết ở đầu mục "Theo ngày", gồm ngày, điều chốt, lý do, và quyết định cũ bị thay (nếu có).

## Các phiên bản

| Bản                       | Ngày chốt      | Hướng                                                                          |
| ------------------------- | -------------- | ------------------------------------------------------------------------------ |
| v0.1                      | bản nháp       | Kiểu shadcn/ui trung tính                                                      |
| v1.0                      | 10/11/2026     | Chibi, Playful 3D-Tactile                                                      |
| v2.0 "Đất sét + Sân khấu" | 17/11/2026     | Bề mặt đất sét cho khu làm việc, nền tối cho Phòng Live                        |
| **v3.0 "Biển"**           | **30/11/2026** | Tên sản phẩm gắn với biển, màu chính xanh dương; theme cát trắng từ 01/12/2026 |

## Theo ngày

### 28/12/2026: thông báo và điều khoản

Chủ dự án chốt ngày 28/12/2026 (canvas bản `1798429460-4234`):

- **Bấm chuông xổ danh sách tại chỗ**, chỉ "Xem tất cả thông báo" mới chuyển sang trang Thông báo; trang này không có thanh bên (§3b).
- **Màn đồng ý điều khoản có sẵn toàn văn** (artboard `C09-web`, `C09-web-end`, `C09-mobile`, `C09-mobile-end`): Điều khoản rồi Chính sách trong một khung cuộn, không phải mở trang khác rồi quay lại. Nút "Tôi đã đọc và đồng ý" luôn thấy ở đáy nhưng bị khoá tới khi cuộn hết văn bản, câu bên cạnh nói rõ vì sao. Đầu trang có Đăng xuất cho người chưa muốn đồng ý.

### 25/12/2026: Nhóm và một giao diện

Chủ dự án xác nhận ngày 25/12/2026 khi duyệt 27 màn Nhóm:

- **Một giao diện cho mọi vai trò:** bỏ hai khu Giảng viên và Người học; tab và nút của trang nhóm hiện theo vai trò trong nhóm đó (§3b, mục Nhóm).
- **Ảnh nhóm là cờ hiệu do hệ thống chọn, không tải ảnh lên**, nên không phải kiểm duyệt ảnh.
- **Live không có tab riêng trong nhóm**; thành viên thường không thấy danh sách thành viên, chỉ thấy người quản lý.

### 14/12/2026: chuẩn kích thước điện thoại

Chủ dự án chốt ngày 14/12/2026 (đồng bộ mobile; duyệt canvas 16/12, ghi chú "Chốt 14/12: đồng bộ mobile" ở trang Mobile · Chung):

- **Một chuẩn kích thước cho mọi màn dưới 768px:** nút 52 chữ 16, nút nhỏ 44, nút lớn 56, ô nhập 52 chữ 16 (iPhone không tự phóng to), chữ thường 16/24, mọi thứ chạm được tối thiểu 44×44 (§4, §5). Trước đó chuẩn này chỉ có ở khung mang lớp `.m`, còn nút Đóng hộp thoại 32, Thử kết nối lại 30, ô lọc 40 trên canvas.
- **Đầu trang mobile không còn ô tròn vai trò, kể cả khách Phòng Live:** khách còn logo, tên quiz, nhãn trạng thái; giảng viên, desktop không đổi. (Từ 24/12/2026 màn chủ phòng cũng bỏ ô vai trò và nhãn trạng thái, §5.)
- **Hộp thoại trên điện thoại mở từ đáy màn** (bottom sheet, §3b): gần ngón cái, nút trải ngang dễ bấm; desktop giữ hộp ở giữa.
- **Tiêu đề màn trạng thái Phòng Live 26px**, tiêu đề câu hỏi 22px; chân trang pháp lý mobile chữ 14, liên kết cao 44.

### 12/12/2026: đăng nhập, đăng ký

Chủ dự án chốt ngày 12/12/2026 (canvas bản 159, C-02 và C-04 web):

- **Đăng nhập, đăng ký chia đôi toàn màn trên desktop:** minh hoạ trái 50%, form phải 50%, thay bố cục tấm minh hoạ và thẻ 440px lọt giữa trang (màn rộng để trống nhiều). Không có thanh đầu trang; logo ở đầu form thay chỗ đó (§5).
- **Nền bốn mùa** (canvas bản 163, 164): nền trắng một màu trông đơn điệu, nên thêm icon chìm đổi theo mùa: 12 icon đặt sẵn quanh form đăng nhập, đăng ký trên desktop, và ô hoạ tiết lặp ở mọi trang nền trắng khác ("chỉ những trang có nền trắng, không bao gồm email") (§5).
- **Vào trang đăng nhập, đăng ký cả khung trượt xuống một khối** (canvas bản 162, thay bản 161 có rèm khối xanh và từng dòng form hiện dần): chủ dự án muốn nguyên khung cửa sổ trượt xuống chứ không tải từ từ (§7).

### 09/12/2026: đợt soát "AI-slop"

Chủ dự án chốt ngày 09/12/2026 sau đợt soát "AI-slop" (canvas bản 116, artboard `Buttons-0912` ở page Thương hiệu):

- **Nút nổi chỉ cho nút chính:** mỗi màn và mỗi hộp thoại có nhiều nhất một nút nổi (Sóng, Khơi hoặc San hô); Bọt, Trời, Lặng và nút mở hộp phá huỷ là nút phẳng (§3b). Nút nổi ở mọi chỗ làm mọi nút to như nhau, người dùng không thấy ngay đâu là bước chính; giữ nút nổi cho đúng một hành động vẫn giữ bản sắc Classail.
- **Đóng bài dùng nút Sóng:** Đóng bài là bước bình thường (RB-15, RB-16) và mở lại được (RB-12, RB-105), nên không dùng San hô; San hô chỉ cho thao tác phá huỷ.
- **Một họ chữ cho màn làm việc** (SCRUM-330, artboard `Brand-Type-0912`, hướng 3 trong ba hướng chữ): mọi tiêu đề dùng Be Vietnam Pro (`h1` 28 / 36 đậm 700 chữ khít −2%, `h2` 20 / 28 đậm 600 −1%); Bricolage chỉ cho số lớn (PIN, timer, điểm, số người, hạng) và chữ cái A–D (§3). Hai họ chữ cạnh nhau ở mọi màn là một dấu hiệu AI-slop trong báo cáo soát 08/12; dồn cá tính Bricolage vào thứ phải đọc từ xa trên màn chiếu.
- **PIN ở sảnh chữ kem (`ink`)**, không dùng `live`: máy chiếu lớp học làm nhạt và ám màu, chữ kem cho tương phản cao nhất.

### 09/12/2026: điều hướng trên điện thoại

Chủ dự án chốt ngày 09/12/2026 (SCRUM-346, canvas bản 147, thay quyết định thanh tab 3 mục cùng ngày):

- **Mobile không có thanh tab dưới, mọi mục vào drawer ☰:** bỏ thanh nổi 5 mục; drawer dùng lại thanh bên Web của người học, không làm bản riêng (§3b, §5). Thay ngày 28/12/2026: drawer theo năm mục của đầu trang.
- **Thanh bên người học thêm Lớp của tôi**, icon Điểm của tôi là `award`; nhãn nút nhập mã là "Nhập mã PIN tham gia" ở cả drawer và Trang chính. Thay ngày 28/12/2026: người học không còn thanh bên (§3b).
- **Đầu trang mobile của người học không có ô vai trò** (chốt 12/12/2026): chỉ còn ☰, tiêu đề (logo ở Trang chính) và chuông, ở mọi màn người học kể cả màn không có ☰; vai trò chỉ hiện ở huy hiệu ảnh đại diện trong drawer (§3b).

### 09/12/2026: âm thanh Phòng Live

Bổ sung ngày 09/12/2026 (SCRUM-344):

- **Âm thanh cho quiz live:** màn chiếu mặc định bật, máy người học mặc định tắt; nút bật tắt ở header host và khách, thanh âm lượng của trình duyệt trên Sân khấu; `prefers-reduced-motion` tắt cả âm thanh mặc định; tiếng tự tổng hợp, không chép của app khác (§3e).

### 30/11/2026: chốt v3.0 "Biển"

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

### Giữ từ các bản trước v3.0

Vẫn giữ từ các bản trước:

- **Hạn liên kết trong email:** lời mời và liên kết kích hoạt 7 ngày (RB-32), xác minh email 24 giờ, đặt lại mật khẩu 30 phút.
- **Giá và thanh toán Enterprise:** thẻ gói ở A-01 dùng dữ liệu mẫu, chưa có bước thanh toán.
- **Không có bản tablet cho giảng viên:** giao diện giảng viên dùng máy tính từ 1024px (NFR-05, Q13).
- **Nhân vật trên màn chiếu:** giảng viên có công tắc ẩn nhân vật ở T-05 (RB-42, Q11); nhân vật không xuất hiện ở màn đang trả lời.
- Nhãn A–D bằng chữ cái, nhãn trạng thái bằng chữ, một vùng live mỗi màn, nhân vật tự vẽ, giọng văn và thuật ngữ.
