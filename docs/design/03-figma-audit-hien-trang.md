# Đối chiếu file Figma hiện tại với MVP

Ngày đối chiếu: 03/11/2026. File Figma: **DEMO** (3 trang), đọc qua bridge `figma-ui-mcp` (plugin v2.1.0) trong phiên Claude Code trên máy. Mục đích: trả lời ba câu hỏi trước khi vẽ lại: file cũ đang có gì, cái gì giữ được, cái gì phải bỏ.

## 1. Kết luận

File hiện tại là **bản đặc tả lại sản phẩm Wayground (Quizizz)**, không phải design cho Aquora theo BRD v0.3:

- Mọi khung ghi chú đều mang tiêu đề "ĐẶC TẢ WAYGROUND …"; trang Foundations có hẳn mục "Kiến trúc Wayground · Tokens, Accessibility (25+ Accommodations) & Storybook 1:1".
- 4/8 lane (AI duyệt & Kiểm duyệt, Flashcard, Nhóm & Tournament, Quản trị tổ chức) nằm hoàn toàn **ngoài phạm vi** BRD §5.2. 4 lane còn lại trộn lẫn tính năng Wayground (Qbits avatar, power-up, streak, Mastery Peak, Teleport 30M+ học liệu, LMS sync, Lockdown mode, tổ chức/trường/khoa).
- Luồng live hiện vẽ **phản hồi Đúng/Sai + điểm + hạng + chuỗi ngay sau mỗi câu** (frame 4a/4b). Điều này vi phạm trực tiếp RB-16 (không lộ đúng/sai trước công bố), RB-28 (leaderboard chỉ ở cuối live) và RB-08/27 (không có điểm tốc độ/streak).
- Foundations không dùng được: variable là rác do import HTML (`html.to.design`), không có token ngữ nghĩa; paint style đặt tên theo màu ("Amethyst Smoke", "Azalea", `probe0..3`); text style trùng lặp 6 bản "Semantic/Heading 1" và tồn tại ba hệ đặt tên song song.
- Component không có variant: 46 component rời (Button/Primary, Button/Secondary… là 7 component riêng; `Table/Row` lặp 4 lần cùng tên).
- Thiếu toàn bộ luồng **bài tự làm của người học** (S-03 → S-08), thiếu kiểm tra/xuất bản (T-03), chọn chế độ tổ chức (T-04), theo dõi hoàn thành (T-08), và **không có bất kỳ trạng thái rỗng/đang tải/lỗi/mất kết nối** nào.

Quyết định đề xuất: **dựng file mới "Aquora · Design v2"** theo tài liệu 02; file DEMO giữ làm tham chiếu ở trang `99 Archive`. Những thứ giữ lại được liệt kê ở §5.

## 2. Cấu trúc file DEMO

| Trang                           | Nội dung                                                                                                                                                                                                                                                                                |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `01 · Foundations & Components` | Section Buttons, Badges & Chips, Nav & Avatar, Colors, Typography, Inputs/Tabs/Progress, Cards/Toast/Modal/Answer, Radius/Spacing/Shadow, Table, Modals & Dialogs, Sidebars & Navigation, "Wayground Architecture & Accessibility", và một frame `🎨 Design Library` do bridge tự sinh. |
| `02 · Icons`                    | ~70 icon 24px kiểu Lucide, chia nhóm Navigation / Status / Answer (4 hình) / Actions / Content.                                                                                                                                                                                         |
| `03 · Product Flows & Handoff`  | Ma trận 8 lane × 3 cột (IDEA / PROCESS / RESULT). Mỗi ô có các frame màn hình (desktop 1440×810, mobile 390×844) và một khung "Doc · … · ĐẶC TẢ WAYGROUND" ghi mục tiêu, vai trò, quy tắc, câu hỏi mở.                                                                                  |

Tám lane: 1 Tài khoản & Onboarding · 2 Thư viện & Soạn nội dung · 3 AI duyệt & Kiểm duyệt · 4 Lớp học · 5 Quiz trực tiếp (Live) · 6 Flashcard · 7 Nhóm & Tournament · 8 Quản trị tổ chức.

## 3. Đối chiếu từng lane với bản đồ màn hình (tài liệu 02 §4)

Ký hiệu: **Giữ** = dùng lại bố cục sau khi đổi token/copy; **Sửa** = giữ ý tưởng, vẽ lại theo quy tắc BRD; **Bỏ** = ngoài phạm vi hoặc sai nghiệp vụ.

### 3.1 Lane 1 · Tài khoản & Onboarding

| Frame cũ                                | Quyết định | Ánh xạ / lý do                                                                                                                |
| --------------------------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Onboarding 1 · Đăng nhập / Đăng ký      | Sửa        | → C-02, C-04. Bỏ đăng nhập Google/Microsoft/Clever (BRD chỉ có email + mật khẩu, Q04). Thêm chọn vai trò Giáo viên/Người học. |
| Onboarding 2 · Chọn cách bắt đầu        | Bỏ         | Không có bước này trong BRD; vai trò chọn lúc đăng ký.                                                                        |
| Onboarding 3 · Tạo tổ chức mới          | Bỏ         | Tổ chức/trường/khoa ngoài phạm vi.                                                                                            |
| Onboarding 4 · Tham gia lớp bằng mã mời | Sửa        | → S-02. Giữ ý "ô mã + xem trước lớp"; bỏ thông tin trường/khoa.                                                               |
| Dashboard · Sinh viên                   | Sửa        | → S-01. Giữ "bài được giao sắp đến" và "ô PIN". Bỏ streak 12 ngày, tournament, mastery, tự luyện.                             |
| Dashboard · Giảng viên                  | Sửa        | → T-01/T-10 gộp. Bỏ "Tổ chức Live/Lockdown", "AI", mastery.                                                                   |
| Báo cáo 3 · Hồ sơ cá nhân sinh viên     | Bỏ         | Heatmap ngày học, huy hiệu, tournament: ngoài phạm vi. Lịch sử cá nhân là S-09 (danh sách đơn giản).                          |
| Thiếu                                   | –          | C-01 Trang vào (PIN nổi bật), C-03 Xác minh email, C-05 Quên mật khẩu, C-06 Không có quyền/404.                               |

### 3.2 Lane 2 · Thư viện & Soạn nội dung

| Frame cũ                                    | Quyết định | Ánh xạ / lý do                                                                                                                      |
| ------------------------------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Thư viện · Khám phá Public                  | Sửa        | → T-01. Chỉ còn quiz của mình, nhãn DRAFT/PUBLISHED, nút Tổ chức. Bỏ "30M+ học liệu", lọc theo môn/khối, Teleport.                  |
| Chi tiết đề Public                          | Bỏ         | Thư viện cộng đồng ngoài phạm vi (BRD §5.2).                                                                                        |
| Trình soạn Quiz                             | Sửa        | → T-02. Giữ bố cục 3 cột (danh sách câu – nội dung – thuộc tính). Bỏ 12+ dạng câu, media, AI; chỉ trắc nghiệm 4 lựa chọn, 1 đáp án. |
| [POPUP] Tạo câu hỏi bằng AI                 | Bỏ         | Ngoài phạm vi.                                                                                                                      |
| Flashcard 1 · Tạo học phần                  | Bỏ         | Ngoài phạm vi.                                                                                                                      |
| [POPUP] Chia sẻ đề (Giảng viên / Sinh viên) | Bỏ         | Quyền xem Khoa/Trường/Public, bật "bản in": ngoài phạm vi. Nhu cầu thật là T-04 "Tổ chức: Live hay Giao bài".                       |
| Thiếu                                       | –          | T-03 Kiểm tra & xuất bản (danh sách lỗi theo câu), T-04 Tổ chức (chọn chế độ, thời lượng 10–300s, đối tượng).                       |

### 3.3 Lane 4 · Lớp học

| Frame cũ                           | Quyết định | Ánh xạ / lý do                                                                                                    |
| ---------------------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------- |
| Lớp học phần · Giảng viên          | Sửa        | → T-12. Giữ mã tham gia nổi bật + roster + hoạt động. Bỏ Google Classroom/Canvas/Schoology, bảng tin.             |
| Lớp học phần · Sinh viên (bài tập) | Sửa        | → S-01 (phần "Lớp của tôi"). Bỏ hạn nộp tự động (chưa có trong MVP, RB-12).                                       |
| [POPUP] Giao bài tập               | Sửa        | → T-04 nhánh "Giao bài". Bỏ hạn nộp, giao cá nhân hoá, tuỳ chọn thử lại.                                          |
| Báo cáo 2 · Lớp theo thời gian     | Bỏ         | Xếp hạng dài hạn/tiến bộ theo buổi ngoài phạm vi. Cần thay bằng T-08 Theo dõi hoàn thành.                         |
| Thiếu                              | –          | T-11 Danh sách lớp, T-08 Theo dõi hoàn thành (NOT_STARTED / IN_PROGRESS / SUBMITTED / AUTO_CLOSED), nút Đóng bài. |

### 3.4 Lane 5 · Quiz trực tiếp (Live)

| Frame cũ                                       | Quyết định | Ánh xạ / lý do                                                                                                                                                                             |
| ---------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1 · Host · Phòng chờ (màn chiếu)               | Giữ        | → T-05. PIN cực lớn + link + QR + danh sách người vào: đúng hướng. Bỏ avatar Qbits, nút "Kick" có thể giữ ở bước sau MVP.                                                                  |
| 2a · Người chơi · Nhập PIN                     | Giữ        | → G-01 (bước 1).                                                                                                                                                                           |
| 2b · Người chơi · Tên & avatar                 | Sửa        | → G-01 (bước 2). Bỏ chọn avatar; chỉ tên hiển thị bắt buộc.                                                                                                                                |
| 2c/2d · Sảnh chờ (mobile/web)                  | Sửa        | → G-02. Bỏ tuỳ chỉnh nhân vật, power-up.                                                                                                                                                   |
| 3 · Người chơi · Trả lời (mobile/desktop)      | Sửa        | → G-03. Giữ 4 nút lớn + timer. Thay nhãn màu/hình bằng **A/B/C/D + hình**; thêm trạng thái "Đã nhận" và khoá sau khi bấm.                                                                  |
| 4a/4b · Phản hồi Đúng/Sai (+điểm, hạng, chuỗi) | **Bỏ**     | Vi phạm RB-16, RB-28, RB-08/27. Thay bằng G-04 "Đã trả lời, chờ câu tiếp" / "Hết giờ" không có tín hiệu đúng/sai.                                                                          |
| 5 · Host · Phân bố đáp án                      | Sửa        | Phân bố đáp án và đánh dấu đáp án đúng sau khi khoá câu là hợp lệ trên màn host (RB-16 chỉ cấm với người học). Cần tách rõ: T-06 Điều khiển (timer + x/y đã trả lời) và màn "Đã khoá câu". |
| 6 · Host · Bảng xếp hạng cuối                  | Sửa        | → T-07. Giữ bục top 3 + bảng. Bỏ "số câu đúng chuỗi", avatar. Áp dụng đồng hạng 1,1,3; phân biệt tên trùng; không email.                                                                   |
| Báo cáo 1 · Một buổi quiz                      | Sửa        | → T-09. Giữ ma trận sinh viên × câu và "top câu khó". Bỏ thời gian trả lời TB, điểm tốc độ. Mẫu số = lượt đã chốt (RB-18/30).                                                              |
| Thiếu                                          | –          | T-06 Điều khiển câu (host) đúng nghĩa; G-05 Leaderboard phía người chơi (top 10 + hạng mình); G-06 Nối lại; G-07 Phòng không nhận/đã kết thúc; banner mất kết nối.                         |

### 3.5 Lane 3, 6, 7, 8

Bỏ toàn bộ (AI duyệt & kiểm duyệt, Flashcard, Nhóm & Tournament, Quản trị tổ chức). Không chuyển sang file v2; nếu cần tham chiếu sau MVP thì xem ở `99 Archive`.

### 3.6 Tổng hợp độ phủ

| Bề mặt                 | Màn hình cần (tài liệu 02) | Có khung tương đương trong DEMO              | Thiếu hẳn                           |
| ---------------------- | -------------------------- | -------------------------------------------- | ----------------------------------- |
| Dùng chung C-\*        | 6                          | 2 (C-02, C-04)                               | C-01, C-03, C-05, C-06              |
| Giáo viên T-\*         | 12                         | 7 (T-01, T-02, T-05, T-07, T-09, T-10, T-12) | T-03, T-04, T-06, T-08, T-11        |
| Người học S-\*         | 9                          | 2 (S-01, S-02)                               | S-03 → S-09 (toàn bộ luồng làm bài) |
| Khách live G-\*        | 7                          | 3 (G-01, G-02, G-03)                         | G-04, G-05, G-06, G-07              |
| Trạng thái R/L/E/O/K/D | mọi màn hình               | 0                                            | tất cả                              |

Khoảng 14/34 màn hình có bố cục tham khảo được, nhưng không màn nào dùng ngay được vì copy, token và quy tắc nghiệp vụ đều phải đổi.

## 4. Đối chiếu Foundations và Components

### 4.1 Variables (token)

- Collection `Variable collection`: 1 biến string `KIEU_CHU = "Iceberg"`.
- Collection `html.to.design`: hàng trăm biến primitive sinh tự động từ import HTML: `item spacing/47`, `item spacing/240_95`, `stroke weight/1_83`, `width/571_55`, `color/grey/95 2`, `color/grey/95 3`… Không có scope, không có code syntax, không có tầng semantic. **Không dùng lại.**
- Bảng màu trang Foundations (ocean/50–900, yellow, orange, neutral, success/warning/error/info bg-solid-text, answer/red-blue-yellow-green) chỉ là **hình vẽ**, chưa là variable.

### 4.2 Styles

- Paint style: ~80 style đặt tên theo tên màu ("Amethyst Smoke", "Azalea", "Cerise", "Revolver 55%"…) và 5 style `probe0..probe-sb`; có cặp trùng tên khác hex ("Amethyst Smoke" ×2, "Royal Blue" ×2). Không dùng lại.
- Text style: ba hệ song song: `Semantic/*` (trùng lặp: 6 bản "Semantic/Heading 1", 13 bản "Semantic/Heading 2"), `Be Vietnam Pro/<Weight>` (hơn 60 bản), và `text/*` (display-num, display, h1–h3, body-lg/body/body-sm, label, button, caption, title-sm, number-lg). Chỉ bộ `text/*` có thể làm điểm xuất phát, nhưng nên tạo lại từ đầu để gắn variable.

### 4.3 Typography

Be Vietnam Pro (hỗ trợ tiếng Việt đầy đủ, miễn phí) với thang 64/48/32/24/20/18/16/14/13/12. Nặng về ExtraBold ở mọi heading; Caption 12px viết hoa. Giữ họ chữ; giảm số cấp và cân lại trọng lượng theo tài liệu 02 §6.

### 4.4 Components

- 46 component rời, **không có component set/variant**: Button có 7 component (Primary, Secondary, Accent, Danger, Ghost, Disabled, Primary-lg); Input 4 (Default/Focus/Error/Disabled); Badge 5; `Table/Row` 4 bản trùng tên; Answer/Red–Blue–Yellow–Green (đặt tên theo màu, không có A–D).
- Component lớn gắn với tính năng ngoài phạm vi: Modal/Quiz/AIGenerator, Modal/Library/ShareTeacher, Modal/Library/ShareStudent, Modal/Class/AssignAssignment, Navigation/Sidebar/Admin.
- Thiếu các component cốt lõi cho MVP: Timer, PinDisplay/PinInput, StatusBadge theo vòng đời (DRAFT/PUBLISHED, WAITING/RUNNING/ENDED, OPEN/CLOSED, NOT_STARTED/IN_PROGRESS/SUBMITTED/AUTO_CLOSED), SaveIndicator, ConnectionBanner, LeaderboardRow, QuestionNavigator, ValidationSummary, EmptyState/ErrorState.

### 4.5 Breakpoint và thiết bị

Frame mobile là 390×844; không có 360px (NFR-05). Desktop 1440×810 cho host. Không có tablet.

## 5. Những gì giữ lại

1. **Họ chữ Be Vietnam Pro** (và quy ước số lớn cho PIN/timer).
2. **Trang `02 · Icons`**: ~70 icon 24px, nhất quán, đủ cho MVP; sao chép sang file v2 và đổi tên theo quy ước mới. Bốn icon `Icon/Answer/shape-*` dùng kèm chữ A–D cho lựa chọn.
3. **Bố cục** của 1 · Phòng chờ host, 2a · Nhập PIN, 3 · Trả lời, 6 · Leaderboard cuối, Báo cáo 1 (ma trận người × câu) và Trình soạn Quiz 3 cột: dựng lại bằng component v2.
4. **Cách tổ chức trang flows** (mỗi màn hình có khung ghi chú mục tiêu / quy tắc / câu hỏi mở) là thói quen tốt; trong v2 khung này trỏ về mã BR/RB của BRD thay vì "Đặc tả Wayground".

Không giữ: palette "ocean + yellow/orange" (đang là bản dịch palette Wayground; chọn lại ở `DESIGN.md`), toàn bộ variable/style, component rời, mọi frame ở lane 3/6/7/8, phản hồi đúng/sai tức thì, avatar/power-up/streak/mastery.

## 6. Việc cần làm ngay (theo thứ tự)

Cập nhật 03/11/2026: các bước 2–5 đã thực hiện bằng bridge ngay trong file DEMO (gói Starter không tạo thêm được file/trang); kết quả ở tài liệu 04. Bước 1 (review DESIGN.md) vẫn đang chờ nhóm.

1. Chốt `DESIGN.md` (bản nháp v0 đã có ở gốc repo) trong một buổi review 30 phút của nhóm.
2. Tạo file Figma **Aquora · Design v2** với cấu trúc trang ở tài liệu 02 §8; tạo trang `99 Archive` và dán link file DEMO.
3. Dùng bridge `figma-ui-mcp` (`figma_docs` → `setupDesignTokens`) hoặc skill `figma-generate-library` (plugin chính thức) để tạo variable primitive → semantic đúng tên trong `DESIGN.md`, có code syntax `var(--…)`.
4. Dựng 12 component cốt lõi có variant (tài liệu 02 §7, nhóm Nền tảng + Trạng thái + Live) trước khi vẽ bất kỳ màn hình nào.
5. Bắt đầu lát cắt 5 (Live) và 4 (Giao bài & làm bài) vì đây là hai luồng KPI-01 và là nơi file cũ sai nghiệp vụ nhiều nhất.

## 7. Ghi chú kỹ thuật về cách đọc file

- Bridge `figma-ui-mcp` đọc được mọi trang bằng `nodeId` (ví dụ trang `0:1`), nhưng `screenshot` chỉ chụp được node trên **trang đang mở** trong Figma; muốn chụp Foundations phải chuyển trang trong Figma trước.
- `get_variables` và `get_styles` trả về quá lớn (trên 100 KB) vì rác import; dùng `grep` trên file kết quả thay vì đọc trực tiếp.
- ID node đáng nhớ: trang 03 `1:9`; cell Live IDEA `2108:15232`, PROCESS `2108:15233`, RESULT `2108:15234`; Section Colors `2106:12762`; Typography `2106:12932`; Icons ở trang `02 · Icons`.
