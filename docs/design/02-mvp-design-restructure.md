# Kế hoạch tái cấu trúc design cho MVP

Tài liệu này là "khung xương" cho design v2 của Aquora, xây từ BRD v0.3, cập nhật theo v0.4 (`docs/brd/IAP_BRD_MVP_v0.4.md`). Mục đích: trước khi vẽ lại bất kỳ màn hình nào, nhóm thống nhất kiến trúc thông tin, danh sách màn hình, trạng thái bắt buộc và foundations. Mỗi màn hình đều trỏ về mã yêu cầu (BR/RB/NFR) để truy ngược được, đúng tinh thần BRD §4.3.

Đã đối chiếu với file Figma hiện tại (DEMO) ở tài liệu 03: file cũ là đặc tả lại Wayground, khoảng 14/34 màn hình có bố cục tham khảo được, không có foundations/component dùng lại được, và luồng live vi phạm RB-16/RB-28. Kết luận: dựng file **Aquora · Design v2** theo tài liệu này; bản nháp foundations đã ghi ở `DESIGN.md` gốc repo (§6 dưới đây chỉ còn là tóm tắt).

## 0. Thay đổi mô hình tài khoản (03/11/2026, quyết định của chủ dự án)

Khác với BRD v0.3 (Q04: chọn vai trò khi đăng ký; §5.2: quản trị tổ chức ngoài phạm vi), luồng chốt là:

- Mọi người **đăng ký tài khoản bình thường**, không chọn vai trò. Một tài khoản dùng cho mọi lớp và tổ chức.
- **Admin** là người đại diện trường/tổ chức đăng ký gói **Enterprise** (A-01). Admin mời thành viên vào Organization và gán vai trò (Giảng viên / Người học / Quản trị) khi mời (A-02, A-03).
- **TH1** email đã có tài khoản: nhận email mời hoặc thông báo trong app, chấp nhận hoặc từ chối (I-01).
- **TH2** email chưa có tài khoản: tổ chức tạo tài khoản, người dùng kích hoạt (đặt tên, mật khẩu) rồi chấp nhận hay từ chối lời mời (I-02 → I-01).
- Khách live vẫn vào bằng PIN không cần tài khoản (không đổi).

Hệ quả: C-02 bỏ bước chọn vai trò; thêm lane "08 Tổ chức" với A-01 → A-03 và I-01 → I-02. **Không có ràng buộc tổ chức**: mọi tài khoản đều soạn quiz, tổ chức live, giao bài và làm bài; vai trò trong tổ chức chỉ phân nhóm thành viên. Đã ghi vào BRD v0.4 (§2.4, BR-12, BR-ORG-01..04, RB-31..34, DR-11/12, Q04, Q09).

## 1. Nguyên tắc thiết kế rút từ BRD

| #   | Nguyên tắc                                                                                                              | Căn cứ                       |
| --- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| P1  | Một quiz, hai cách tổ chức. Nội dung tách khỏi lần tổ chức; mọi điểm vào đều hỏi "Live hay Giao bài?".                  | OBJ-01, §6.2                 |
| P2  | Người học và khách dùng điện thoại: mobile-first ở 360px, nút bấm tối thiểu 44px, không cuộn ngang.                     | NFR-05, ASM-03               |
| P3  | Giáo viên dùng máy tính khi soạn và điều hành; màn hình host live phải đọc được từ xa (chiếu lên bảng).                 | BR-TEA-05/06                 |
| P4  | Không bao giờ lộ đáp án đúng hoặc tín hiệu đúng/sai trước công bố; không hiện điểm/hạng khi live đang chạy.             | RB-16, BR-GST-04             |
| P5  | Trạng thái là nội dung: mọi vòng đời (quiz, phiên live, bài giao, lượt làm) phải hiển thị bằng nhãn chữ, không chỉ màu. | NFR-05, RB-05/12/30          |
| P6  | Luôn cho biết dữ liệu đã được máy chủ nhận hay chưa (lưu/gửi/nộp); mất mạng không được im lặng.                         | BR-LRN-04, BR-GST-02, NFR-04 |
| P7  | Timer do máy chủ quyết định; UI đếm ngược chỉ là hiển thị, hết giờ thì khóa chứ không tự chuyển câu.                    | RB-25/26, NFR-09             |
| P8  | Leaderboard: top 10 + hạng của mình, đồng hạng 1,1,3, không email, phân biệt tên trùng.                                 | RB-28/29                     |
| P9  | Lỗi nói rõ chuyện gì và làm gì tiếp; màn hình rỗng là lời mời hành động (quy tắc viết của `frontend-design`).           | KPI-04/05                    |
| P10 | Không sao chép giao diện Wayground/Quiz.com; chỉ tham khảo luồng.                                                       | CON-04                       |

## 2. Ba bề mặt sản phẩm

| Bề mặt                | Người dùng             | Thiết bị ưu tiên                           | Đăng nhập | Đặc điểm UI                                                                |
| --------------------- | ---------------------- | ------------------------------------------ | --------- | -------------------------------------------------------------------------- |
| **Teacher workspace** | Giáo viên, giảng viên  | Desktop (≥1024px), responsive xuống tablet | Có        | Điều hướng trái/trên, bảng, editor, màn hình host live kiểu "trình chiếu". |
| **Learner app**       | Người học có tài khoản | Mobile 360px trước, desktop sau            | Có        | Một cột, thanh trạng thái lưu, điều hướng câu hỏi, nộp bài có xác nhận.    |
| **Guest live**        | Khách vào bằng PIN     | Mobile 360px                               | Không     | Tối giản: PIN → tên → sảnh → trả lời → leaderboard. Không có menu.         |

Ba bề mặt dùng chung một design system (§6, §7) nhưng khác mật độ: Teacher dày thông tin, Learner/Guest thoáng và nút to.

## 3. Kiến trúc thông tin

```
Public
├── Trang vào (nhập PIN nổi bật + nút Đăng nhập/Đăng ký)        BR-GST-01
├── Đăng nhập / Đăng ký (chọn vai trò) / Xác minh email / Quên mật khẩu   BR-TEA-01, BR-LRN-01, Q04
└── /join/:pin  (khách)                                           BR-GST-01..04

Teacher
├── Thư viện quiz                                                 BR-TEA-02
│   └── Quiz: Soạn (editor) · Xuất bản · Tổ chức                  BR-TEA-03/04, RB-01..04
├── Hoạt động (danh sách live + bài giao đang mở / đã kết thúc)   BR-TEA-07/08
│   ├── Live: Sảnh → Điều khiển → Kết thúc → Leaderboard → Báo cáo BR-TEA-05/06, BR-LIV-01/02
│   └── Bài giao: Theo dõi hoàn thành → Đóng → Báo cáo            BR-TEA-07, BR-CLS-04
├── Lớp học                                                       BR-CLS-01..03
│   └── Lớp: Roster · Mã tham gia · Hoạt động của lớp · Lưu trữ
└── Tài khoản

Learner
├── Trang chính: Bài được giao (mở / đã nộp / đã chốt) + Lớp của tôi   BR-LRN-02/06, BR-CLS-05
├── Tham gia lớp bằng mã                                          BR-CLS-02
├── Làm bài: /a/:assignmentId                                     BR-LRN-03..05
├── Live lớp: /live/:sessionId (dùng lại UI khách, có tài khoản)  §7.3
├── Kết quả: /a/:assignmentId/result, /live/:sessionId/result     BR-LRN-07, BR-GST-04
└── Lịch sử
```

Quy ước điều hướng: link/PIN chỉ để tìm hoạt động, không cấp quyền (RB-19). Mọi màn hình bị từ chối quyền phải có trang "Không có quyền" rõ ràng, không redirect im lặng.

## 4. Bản đồ màn hình

Ký hiệu trạng thái bắt buộc: **R** rỗng, **L** đang tải, **E** lỗi, **O** mất kết nối/đang đồng bộ, **K** đã khóa (hết giờ/đã đóng/đã nộp), **D** bị từ chối quyền.

### 4.1 Dùng chung

| ID   | Màn hình              | Nội dung chính                                                   | Trạng thái | Căn cứ           |
| ---- | --------------------- | ---------------------------------------------------------------- | ---------- | ---------------- |
| C-01 | Trang vào             | Ô PIN 6 số rất lớn, nút "Vào phòng"; phụ: Đăng nhập, Đăng ký.    | E          | RB-06, BR-GST-01 |
| C-02 | Đăng ký               | Email, mật khẩu, tên hiển thị. Không chọn vai trò (xem §0).      | E          | §0               |
| C-03 | Xác minh email        | Trạng thái chờ xác minh, gửi lại.                                | E          | BR-TEA-01        |
| C-04 | Đăng nhập             | Email/mật khẩu; quay về đúng đường dẫn sau đăng nhập (returnTo). | E          | BR-LRN-02        |
| C-05 | Quên/đặt lại mật khẩu |                                                                  | E          | BR-TEA-01        |
| C-06 | Không có quyền / 404  | Giải thích và lối ra (về trang chính, nhập PIN khác).            | –          | RB-19, NFR-02    |

### 4.2 Giáo viên

| ID   | Màn hình                      | Nội dung chính                                                                                                                                          | Trạng thái | Căn cứ                   |
| ---- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------------------ |
| T-01 | Thư viện quiz                 | Danh sách quiz của mình, nhãn DRAFT/PUBLISHED, số câu, nút "Tạo quiz", hành động Tổ chức ngay trên thẻ.                                                 | R L E      | BR-TEA-02, QUIZ_STATUSES |
| T-02 | Soạn quiz (editor)            | Tên, mô tả; danh sách câu kéo thả; mỗi câu: nội dung + 4 lựa chọn + chọn đúng 1 đáp án; lưu nháp tự động.                                               | R L E O    | BR-TEA-03, RB-01/02      |
| T-03 | Kiểm tra & xuất bản           | Danh sách lỗi theo câu (thiếu nội dung, thiếu lựa chọn, chưa chọn đáp án), chặn xuất bản khi còn lỗi.                                                   | E          | AC-01, RB-01..03         |
| T-04 | Tổ chức (chọn chế độ)         | Hai lựa chọn ngang hàng: "Quiz trực tiếp" / "Giao bài". Live: đối tượng (mở/lớp), thời lượng 10–300s mặc định 30s. Giao bài: một lớp hoặc link mở.      | E          | BR-TEA-05/07, RB-25, Q06 |
| T-05 | Sảnh chờ (host)               | PIN cực lớn + link, danh sách người đã vào (đếm), nút "Bắt đầu" chỉ bật khi ≥1 người.                                                                   | R L O      | RB-07/08, BR-TEA-06      |
| T-06 | Điều khiển câu hỏi (host)     | Câu hiện tại, 4 lựa chọn (không đánh dấu đáp án đúng cho người chiếu), timer lớn, "x/y đã trả lời", nút Chuyển câu (xác nhận khi chuyển sớm), Kết thúc. | O K        | BR-TEA-06, RB-26/27      |
| T-07 | Kết thúc live → Leaderboard   | Bảng toàn bộ người tham gia, đồng hạng 1,1,3, phân biệt tên trùng; nút sang Báo cáo.                                                                    | L          | BR-LIV-02, RB-28/29      |
| T-08 | Giao bài: theo dõi hoàn thành | Roster đã chốt với trạng thái NOT_STARTED / IN_PROGRESS / SUBMITTED / AUTO_CLOSED, tỷ lệ hoàn tất, nút "Đóng bài" có xác nhận.                          | R L E      | BR-CLS-04, RB-15/30      |
| T-09 | Báo cáo hoạt động             | Tổng quan (điểm, độ chính xác), tab Theo người tham gia / Theo câu (tỷ lệ đúng, mẫu số = lượt đã chốt), mở từng lượt.                                   | R L E      | BR-TEA-08, RB-17/18      |
| T-10 | Danh sách hoạt động           | Live và bài giao của mình, lọc theo trạng thái WAITING/RUNNING/ENDED, OPEN/CLOSED.                                                                      | R L E      | BR-TEA-07/08             |
| T-11 | Danh sách lớp                 | Lớp đang hoạt động/lưu trữ, nút "Tạo lớp".                                                                                                              | R L E      | BR-CLS-01                |
| T-12 | Chi tiết lớp                  | Mã tham gia (đổi mã), roster (loại thành viên), hoạt động của lớp, lưu trữ lớp.                                                                         | R L E      | BR-CLS-02, RB-21/24      |

### 4.3 Người học có tài khoản

| ID   | Màn hình                | Nội dung chính                                                                                                  | Trạng thái | Căn cứ                  |
| ---- | ----------------------- | --------------------------------------------------------------------------------------------------------------- | ---------- | ----------------------- |
| S-01 | Trang chính             | Bài được giao đang mở (ưu tiên), đã nộp/chờ công bố, đã chốt; lớp của tôi; nút "Vào lớp bằng mã".               | R L E      | BR-LRN-02/06, BR-CLS-05 |
| S-02 | Vào lớp bằng mã         | Ô mã, kết quả: đã vào / mã không hợp lệ / lớp đã lưu trữ.                                                       | E          | BR-CLS-02, RB-21        |
| S-03 | Trước khi làm           | Tên bài, số câu, trạng thái lượt (Bắt đầu / Tiếp tục), lưu ý "mỗi tài khoản một lượt".                          | L E D      | BR-LRN-03, RB-11        |
| S-04 | Làm bài                 | Một câu/màn (mobile) với thanh điều hướng câu, 4 lựa chọn, chỉ báo "Đã lưu / Đang lưu / Chưa lưu", nút Nộp bài. | L E O K    | BR-LRN-04, RB-13        |
| S-05 | Xác nhận nộp            | Cảnh báo số câu trống; nộp xong khóa sửa; nộp lặp trả cùng trạng thái.                                          | E          | BR-LRN-05, RB-14        |
| S-06 | Chờ công bố             | Trạng thái "Đã nộp, chờ giáo viên đóng bài"; không có điểm, không có tín hiệu đúng/sai.                         | –          | RB-16, BR-LRN-06        |
| S-07 | Kết quả cá nhân         | Điểm, độ chính xác, số đúng/sai/chưa trả lời; xem lại từng câu với đáp án đúng (chỉ sau công bố).               | L E D      | BR-LRN-07, RB-17        |
| S-08 | Xung đột nhiều thiết bị | Thông báo "Bài đã được cập nhật ở thiết bị khác" + tải lại, không ghi đè im lặng.                               | –          | §7.3                    |
| S-09 | Lịch sử                 | Các bài và live lớp đã tham gia.                                                                                | R L        | BR-LRN-07               |

### 4.3b Tổ chức (Enterprise) và lời mời

| ID   | Màn hình                  | Nội dung chính                                                                                                          | Trạng thái | Căn cứ |
| ---- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| A-01 | Đăng ký tổ chức           | Tên trường/tổ chức, tên miền email (tuỳ chọn), email người đại diện (tài khoản đang đăng nhập), gói Enterprise.         | E          | §0     |
| A-02 | Thành viên tổ chức        | Bảng tên, email, vai trò, trạng thái (Đã tham gia / Chờ chấp nhận / Chưa kích hoạt / Đã từ chối), gửi lại, đổi vai trò. | R L E      | §0     |
| A-03 | Mời thành viên            | Dán email, chọn vai trò; xem trước: email đã có tài khoản (TH1) hay chưa (TH2) trước khi gửi.                           | E          | §0     |
| I-01 | Lời mời vào tổ chức (TH1) | Tên tổ chức, người mời, vai trò, hạn; Chấp nhận / Từ chối; trạng thái đã chấp nhận.                                     | E K        | §0     |
| I-02 | Kích hoạt tài khoản (TH2) | Email cố định, đặt tên hiển thị và mật khẩu; sau đó sang I-01. Trạng thái liên kết hết hạn.                             | E          | §0     |

### 4.4 Khách tham gia live (dùng chung cho live lớp sau đăng nhập)

| ID   | Màn hình                     | Nội dung chính                                                                                         | Trạng thái | Căn cứ              |
| ---- | ---------------------------- | ------------------------------------------------------------------------------------------------------ | ---------- | ------------------- |
| G-01 | Nhập PIN + tên               | PIN đã điền sẵn nếu vào bằng link; tên hiển thị bắt buộc không trống.                                  | E          | BR-GST-01, RB-06    |
| G-02 | Sảnh chờ                     | "Đã vào phòng, chờ giáo viên bắt đầu", tên mình, số người trong phòng.                                 | O          | RB-07               |
| G-03 | Trả lời câu hỏi              | Nội dung câu, 4 nút lựa chọn lớn, timer; sau khi bấm: "Đã nhận" và khóa (không đổi lựa chọn).          | O K        | BR-GST-02, RB-09/10 |
| G-04 | Hết giờ / chờ câu tiếp       | "Hết giờ" hoặc "Đã trả lời, chờ câu tiếp"; không hiện đúng/sai, không hiện điểm.                       | O          | RB-16/26            |
| G-05 | Kết thúc → Leaderboard       | Top 10 + hạng mình; kết quả cá nhân (điểm, độ chính xác).                                              | L          | BR-GST-04, RB-28/29 |
| G-06 | Nối lại                      | Sau refresh: khôi phục đúng danh tính và trạng thái câu hiện tại; nếu hết hạn truy cập thì giải thích. | O E        | BR-GST-03, NFR-04   |
| G-07 | Phòng đã kết thúc/không nhận | PIN không tồn tại, phòng đã chạy (không nhận người mới) hoặc đã kết thúc.                              | E          | RB-06/07            |

Tổng: 6 + 12 + 9 + 7 = 34 màn hình, mỗi màn hình có 1–5 trạng thái. Đây là phạm vi tối thiểu để KPI-01 (hoàn tất hai chế độ) có thể nghiệm thu.

## 5. Ma trận trạng thái bắt buộc

Mọi màn hình có dữ liệu từ máy chủ phải thiết kế ít nhất: rỗng, đang tải, lỗi. Bổ sung theo loại:

| Loại màn hình                    | Thêm trạng thái                                                   | Ví dụ copy (sentence case, nói rõ việc tiếp theo)                     |
| -------------------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------- |
| Có lưu dữ liệu (editor, làm bài) | Đã lưu / Đang lưu / Chưa lưu được (có nút thử lại)                | "Chưa lưu được câu 3. Kiểm tra mạng rồi bấm Thử lại."                 |
| Realtime (live)                  | Đang kết nối lại; đã đồng bộ; phiên đã kết thúc khi đang mất mạng | "Mất kết nối. Đang kết nối lại… Câu trả lời đã gửi vẫn được giữ."     |
| Có hạn/khóa                      | Hết giờ; đã đóng; đã nộp                                          | "Hết giờ cho câu này. Chờ giáo viên chuyển câu."                      |
| Có quyền                         | Không có quyền; không trong danh sách được giao                   | "Bài này được giao cho lớp khác. Hỏi giáo viên để được thêm vào lớp." |

## 6. Foundations đề xuất (cần chốt ở bước 1 của quy trình)

Bản nháp đầy đủ (hex theo vai trò, thang chữ, bố cục từng bề mặt, nhãn trạng thái, giọng văn) nằm ở `DESIGN.md` gốc repo, trạng thái v0 chưa chốt. Các gạch đầu dòng dưới đây là tóm tắt nguyên tắc; khi hai nơi lệch nhau thì `DESIGN.md` thắng.

- **Màu theo vai trò, không theo hex.** Token semantic tối thiểu: `bg/surface/surface-raised`, `text/text-muted`, `border`, `primary` (hành động chính), `accent` (live/timer), `success/warning/danger/info` (trạng thái), `choice-a/b/c/d` (4 lựa chọn; phải phân biệt được bằng ký tự A–D và hình, không chỉ màu). Tương phản chữ ≥ 4.5:1. Chuẩn bị mode sáng; mode tối để sau MVP.
- **Chữ:** một họ sans cho UI (hỗ trợ tiếng Việt đầy đủ, ví dụ Be Vietnam Pro, Inter, hoặc Source Sans 3) và tùy chọn một họ display cho PIN/timer/số điểm. Thang: 12/14/16/18/20/24/32/48/72 (PIN và timer dùng 48–72). Body 16px, line-height 1.5, dòng < 80 ký tự.
- **Khoảng cách:** thang 4px (4, 8, 12, 16, 24, 32, 48). Vùng chạm ≥ 44×44, khoảng cách giữa các nút lựa chọn ≥ 8px.
- **Bán kính:** hai mức (nhỏ cho input/badge, lớn cho thẻ/nút lựa chọn), tránh một bán kính cho mọi thứ.
- **Chuyển động:** chỉ cho phản hồi hành động (đã nhận câu trả lời, chuyển câu, đếm ngược 5 giây cuối); tôn trọng `prefers-reduced-motion`.
- **Giọng văn:** tiếng Việt, câu chủ động, nút nói đúng việc ("Xuất bản", "Bắt đầu phiên", "Nộp bài"), một tên gọi xuyên suốt (Quiz, Phiên trực tiếp, Bài được giao, Lớp, Lượt làm) đúng §2.3 BRD.

Kết quả chốt ghi vào `DESIGN.md` ở gốc repo và vào Figma variables với code syntax `var(--...)` trùng tên.

## 7. Danh mục component

| Nhóm        | Component                                                                                                                            | Variant/props chính                                                                     |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| Nền tảng    | Button, IconButton, TextInput, Textarea, Select, Checkbox/Radio, Toggle, Toast, Dialog (xác nhận), Tabs, Table, Pagination, Skeleton | size, variant (primary/secondary/danger/ghost), state, loading                          |
| Trạng thái  | StatusBadge                                                                                                                          | QuizStatus, LiveSessionStatus, AssignmentStatus, CompletionStatus (`@aquora/contracts`) |
| Quiz        | QuestionEditorCard, ChoiceInput (4 lựa chọn + chọn đáp án), QuestionListItem (kéo thả), ValidationSummary                            | error, selected                                                                         |
| Live        | PinDisplay, PinInput, Timer (vòng/thanh + số), ChoiceButton (A–D, có icon hình), AnsweredCounter, ParticipantChip, ConnectionBanner  | answered/locked/disabled, timeLeft, sync state                                          |
| Leaderboard | LeaderboardRow (hạng, tên, điểm; nổi bật "bạn"), LeaderboardList (top 10 + hạng mình)                                                | tie, isMe                                                                               |
| Bài giao    | SaveIndicator, QuestionNavigator, SubmitDialog (số câu trống), CompletionRow (roster + trạng thái), CompletionStat                   | status                                                                                  |
| Báo cáo     | ScoreSummary, PerQuestionBar (tỷ lệ đúng, có số và nhãn), AttemptRow                                                                 | noData                                                                                  |
| Lớp         | ClassCard, JoinCodeCard (đổi mã), RosterRow (loại thành viên)                                                                        | archived                                                                                |
| Trống/Lỗi   | EmptyState (icon + tiêu đề + hành động), ErrorState (chuyện gì + làm gì), ForbiddenState                                             | action                                                                                  |

## 8. Cấu trúc file Figma v2 (đề xuất trang)

1. `00 Cover` – tên, phiên bản, link BRD, trạng thái review.
2. `01 Foundations` – variables (primitive/semantic), text styles, effect styles, lưới và breakpoint (360 / 768 / 1024 / 1440).
3. `02 Components` – một section mỗi nhóm ở §7, mỗi component có bảng variant.
4. `03 Flow · Chuẩn bị quiz` – T-01 → T-04 (desktop), kèm trạng thái.
5. `04 Flow · Live` – T-05 → T-07 (desktop host) và G-01 → G-07 (mobile 360), đặt cạnh nhau theo thời gian để thấy đồng bộ.
6. `05 Flow · Bài tự làm` – T-08 (desktop) và S-03 → S-08 (mobile 360).
7. `06 Flow · Lớp & Báo cáo` – T-09 → T-12, S-01, S-02, S-09.
8. `07 Auth & Lỗi` – C-01 → C-06.
9. `08 Prototype` – luồng click cho buổi thử KPI-04/05.
10. `99 Archive` – link tới file DEMO và các frame được đánh dấu "Giữ/Sửa" ở tài liệu 03 §3, dán lại để tham chiếu.

Quy ước đặt tên frame: `<ID> <Tên> / <trạng thái> / <breakpoint>`, ví dụ `G-03 Trả lời / locked / 360`.

## 9. Definition of done cho design

Một màn hình được coi là xong khi:

- Có đủ trạng thái theo §4–§5 và breakpoint theo bề mặt (§2).
- Chỉ dùng variable/style của Foundations; không có hex rải rác (kiểm tra bằng `use_figma` inventory).
- Mọi điều khiển chính có nhãn chữ; thứ tự focus bàn phím được ghi chú; lỗi có chữ và icon, không chỉ màu (NFR-05).
- Không hiển thị đáp án đúng, điểm, hạng ở bất kỳ frame nào trước thời điểm công bố (RB-16); leaderboard không có email (RB-29).
- Copy tiếng Việt đã review theo §6 (giọng văn) và thuật ngữ §2.3 BRD.
- Có link từ frame về mã BR/RB trong mô tả frame.

## 10. Phân công đề xuất

Chia theo lát cắt để mỗi người sở hữu trọn một luồng từ Figma đến code; thứ tự khớp BRD §13.2.

| Lát cắt                     | Màn hình                 | Owner | Reviewer | Phụ thuộc      |
| --------------------------- | ------------------------ | ----- | -------- | -------------- |
| 0. Foundations + Components | §6, §7, trang 01–02      |       |          | DESIGN.md chốt |
| 1. Auth                     | C-01 → C-06              |       |          | 0              |
| 2. Quiz                     | T-01 → T-04              |       |          | 0              |
| 3. Lớp & roster             | T-11, T-12, S-01, S-02   |       |          | 0, 1           |
| 4. Giao bài & làm bài       | T-08, S-03 → S-09        |       |          | 2, 3           |
| 5. Live, timer, leaderboard | T-05 → T-07, G-01 → G-07 |       |          | 2              |
| 6. Báo cáo                  | T-09, T-10, S-07         |       |          | 4, 5           |
| 7. Prototype buổi thử       | trang 08                 |       |          | 1–6            |

Mỗi lát cắt: 1 PR design (link Figma + ảnh 360px/desktop) → review theo §9 → 1 PR code dùng `figma-design-to-code` → audit bằng `web-design-guidelines`.

## 11. Ngoài phạm vi design MVP

Theo BRD §5.2: AI tạo câu hỏi, nhập PDF/DOCX, tự luận, media trong câu hỏi, thư viện cộng đồng, nhập roster CSV, lịch mở/hạn nộp tự động, timer bài tự làm, điểm tốc độ, leaderboard giữa câu/dài hạn, thanh toán, app native, chống gian lận, mode tối. Không vẽ các màn hình này để tránh kéo dài lịch (RISK-01).
