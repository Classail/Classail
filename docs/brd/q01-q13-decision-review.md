# Chốt quyết định BRD Q01–Q13

Tài liệu cho buổi chốt các lựa chọn ở BRD v0.5 mục 11.2 ("Các lựa chọn chi tiết cần review") với chủ sản phẩm. Kết quả buổi họp đưa vào BRD phiên bản mới trong `docs/brd/`.

- Nguồn: [IAP_BRD_MVP_v0.5.md](IAP_BRD_MVP_v0.5.md) mục 1, 11.2, 13.2 (bản trước khi chốt).
- **Kết quả (10/11/2026):** chủ sản phẩm Đinh Hoàng Nam chốt giữ toàn bộ mặc định đề xuất của Q01–Q13 (bảng mục 2). Không có quy tắc nào đổi, nên không phải sửa code hay task Jira. Kết quả đã đưa vào [BRD v0.6](IAP_BRD_MVP_v0.6.md) (mục 1, 2.4, 11.2).
- Hiện trạng trước buổi chốt (08/11/2026): Q04 và Q09 đã chốt 03/11, Q10 đến Q13 đã chốt 04/11; cần chốt Q01, Q02, Q03, Q05, Q06, Q07, Q08.
- Code đã dựng theo các mặc định đề xuất. Cột "Code đang làm theo" cho biết sửa một mục thì phải đổi ở đâu.

## 1. Trước buổi họp

1. Gửi trước cho chủ sản phẩm link tài liệu này và BRD mục 11.2.
2. Chuẩn bị bản demo `apps/web` (dữ liệu mẫu) để minh hoạ Q01, Q03, Q06, Q08 bằng màn hình thật.
3. Thời lượng dự kiến 45 phút: 30 phút cho bảy mục cần chốt, 10 phút cho mục 3, 5 phút đọc lại biên bản.

## 2. Bảng quyết định

Cột "Quyết định" ghi **Giữ** hoặc **Sửa: …** (nội dung mới). Mục đã chốt chỉ cần xác nhận lại.

| Mã  | Mặc định đề xuất (tóm tắt)                                                                                                             | Hiện trạng      | Code đang làm theo                                                                                                     | Quyết định | Người quyết định | Ngày |
| --- | -------------------------------------------------------------------------------------------------------------------------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------- | ---------------- | ---- |
| Q01 | Live mặc định do giáo viên chuyển câu; 4 lựa chọn, 1 đáp án đúng; đúng +100 điểm, không điểm tốc độ.                                     | Cần chốt        | `POINTS_PER_CORRECT = 100` ở `@classail/contracts`; chế độ mặc định `TEACHER` (RB-37); mỗi câu đúng 4 lựa chọn, 1 đáp án đúng (RB-02).       | Giữ | Đinh Hoàng Nam | 10/11/2026 |
| Q02 | Một lượt mỗi tài khoản mỗi bài được giao; sửa được trước khi nộp; tiếp tục trên nhiều thiết bị.                                        | Cần chốt        | Unique `attempts(assignment_id, account_id)`; lưu đáp án từng câu, idempotent.                                          | Giữ | Đinh Hoàng Nam | 10/11/2026 |
| Q03 | Bài tự làm đóng thủ công; kết quả chỉ công bố khi đóng; đóng thì chốt cả lượt chưa nộp.                                                 | Cần chốt        | Mã lỗi `ASSIGNMENT_CLOSED`, `RESULT_NOT_PUBLISHED`; sự kiện `assignment.closed` gửi thông báo kết quả.                  | Giữ | Đinh Hoàng Nam | 10/11/2026 |
| Q04 | Email và mật khẩu, có xác minh; không chọn vai trò khi đăng ký; vai trò do quản trị viên cấp; quản trị là tài khoản riêng; chưa có SSO. | Đã chốt 03/11   | Supabase Auth ở frontend; vai trò theo `org_members`; RB-43, RB-44.                                                     | Giữ (xác nhận lại) | Đinh Hoàng Nam | 10/11/2026 |
| Q05 | Tải pilot một lớp (BRD mục 10); chính sách dữ liệu và lịch pilot chốt riêng.                                                            | Cần chốt        | Đo tải 1 giảng viên và 30 khách (NFR-01, ADR-0003 mục 7).                                                               | Giữ; lớp, lịch và dữ liệu pilot chốt ở chính sách dữ liệu | Đinh Hoàng Nam | 10/11/2026 |
| Q06 | Timer live chung cho mọi câu: mặc định 30 giây, từ 10 đến 300 giây; hết giờ khoá nhận; bài tự làm chưa có timer.                       | Cần chốt        | Cột `question_duration` mặc định 30 (RB-25); hạn tính theo mốc máy chủ (RB-26, NFR-09).                                  | Giữ | Đinh Hoàng Nam | 10/11/2026 |
| Q07 | Một giáo viên mỗi lớp; vào lớp bằng mã; giao cho một lớp và chốt danh sách lúc mở; đổi thành viên chỉ ảnh hưởng hoạt động mới.          | Cần chốt        | `classes.owner_id`, mã lớp unique; `assignment_recipients` chụp danh sách lúc giao (RB-21, RB-22, RB-23).                      | Giữ | Đinh Hoàng Nam | 10/11/2026 |
| Q08 | Leaderboard cuối live: top 10 và hạng của mình, đồng hạng theo điểm; chưa có bảng xếp hạng cho bài tự làm, giữa câu hay dài hạn.        | Cần chốt        | Mô-đun `reports` (leaderboard), RB-29.                                                                                  | Giữ | Đinh Hoàng Nam | 10/11/2026 |
| Q09 | Tổ chức gói Enterprise tự đăng ký; lời mời hạn 7 ngày; vai trò Quản trị, Giảng viên, Người học; lớp và giao bài chỉ trong tổ chức.        | Đã chốt 03/11   | Mô-đun `organizations`; RB-32, RB-45, RB-46.                                                                            | Giữ (xác nhận lại) | Đinh Hoàng Nam | 10/11/2026 |
| Q10 | Hướng hình ảnh Chibi / Playful 3D-Tactile; sửa CON-04; giữ tuỳ biến nhân vật.                                                           | Đã chốt 04/11   | `DESIGN.md`, canvas Design v2, `apps/web/src/ui`.                                                                       | Giữ (xác nhận lại) | Đinh Hoàng Nam | 10/11/2026 |
| Q11 | Nhân vật chỉ trong phiên live, không lưu theo tài khoản; 5 con vật × 6 màu × 6 phụ kiện; công tắc ẩn nhân vật trên màn chiếu.           | Đã chốt 04/11   | `live_participants.avatar`; RB-35, RB-36, RB-42.                                                                        | Giữ (xác nhận lại) | Đinh Hoàng Nam | 10/11/2026 |
| Q12 | Chế độ tự động chuyển câu cho cả live mở và live lớp: timer riêng từng người, tự kết thúc khi mọi người xong.                            | Đã chốt 04/11   | `advance_mode = AUTO`; RB-38, RB-39.                                                                                    | Giữ (xác nhận lại) | Đinh Hoàng Nam | 10/11/2026 |
| Q13 | Ưu tiên BR-LIV-03 Cao (Core), BR-GST-05 Trung bình; không lọc tên tự động, giáo viên tự loại người; giáo viên dùng máy tính từ 1024px.  | Đã chốt 04/11   | RB-40, RB-41; giao diện giáo viên từ 1024px (NFR-05).                                                                   | Giữ (xác nhận lại) | Đinh Hoàng Nam | 10/11/2026 |

## 3. Câu hỏi cho các mục cần chốt

**Trả lời ngày 10/11/2026: giữ hiện trạng cho cả bảy câu.** MVP không có câu nhiều đáp án đúng, không điểm tốc độ, không làm lại sau khi nộp, không hạn nộp tự động, không đồng giảng, không timer riêng từng câu, không leaderboard giữa câu. Chi tiết pilot của Q05 chốt trong chính sách dữ liệu pilot.

- **Q01:** Có cần câu hỏi nhiều đáp án đúng hoặc ít hơn 4 lựa chọn trong MVP không? Có cần điểm tốc độ không? (Hiện tại: không.)
- **Q02:** Người học có được làm lại sau khi nộp không? Nếu có, tính lượt nào?
- **Q03:** Có cần hạn nộp tự động không? BRD ghi "Hạn nộp tự động chưa được bổ sung": xác nhận để ngoài MVP.
- **Q05:** Lớp nào pilot, bao nhiêu người, vào ngày nào? Dữ liệu pilot lưu bao lâu, ai được xem, xoá khi nào? (Liên quan buổi thử KPI-04 đến KPI-06.)
- **Q06:** Có cần timer riêng cho từng câu không? Giới hạn 10–300 giây có đủ không?
- **Q07:** Một lớp có cần nhiều giáo viên (đồng giảng) không?
- **Q08:** Top 10 có đủ cho lớp 30 người không? Có cần hiện leaderboard giữa các câu không?

## 4. Mục khác cần điền hoặc cập nhật trong BRD

Đã cập nhật ở BRD v0.6 ngày 10/11/2026, trừ "Môn học hoặc đơn vị" (chờ chủ sản phẩm điền) và họ tên đầy đủ của thành viên thlam23.

| Mục BRD                       | Hiện tại                                                         | Cần làm                                             |
| ----------------------------- | ---------------------------------------------------------------- | --------------------------------------------------- |
| 1. Nhóm thực hiện             | `[Điền tên nhóm và danh sách thành viên]`                        | Điền tên nhóm và thành viên                         |
| 1. Môn học hoặc đơn vị        | `[Điền theo đề tài thực tế]`                                     | Điền                                                |
| 1. Giảng viên hướng dẫn       | `[Điền họ tên nếu áp dụng]`                                      | Điền                                                |
| 1. Người duyệt phạm vi        | `[Điền họ tên chủ sản phẩm hoặc người đại diện nhóm]`            | Điền người chốt ở buổi này                          |
| 1. Trạng thái                 | "Chờ review các quy tắc nghiệp vụ chi tiết"                      | Đổi thành "Đã chốt Q01–Q13" và ngày chốt            |
| 11.2 CON-03                   | "Stack và mức kế thừa demo chưa quyết định"                      | Đã chốt ở ADR-0001, ADR-0002, ADR-0003: cập nhật     |
| 11.2 CON-05                   | "Chưa chốt thành viên, lịch và ngân sách"                        | Thành viên và lịch MVP (09–13/11/2026) đã có: cập nhật |

## 5. Sau buổi họp

Đã làm bước 1, 2 và 4 ngày 10/11/2026; bước 3 không áp dụng vì không mục nào sửa.

1. Tạo `docs/brd/IAP_BRD_MVP_v0.6.md` từ v0.5: ghi quyết định vào bảng 11.2 (người quyết định, ngày), điền mục 1, sửa CON-03 và CON-05, thêm mục "Thay đổi so với phiên bản 0.5" ở 2.4.
2. Thêm tiêu đề cho bản mới và đổi v0.5 thành "(lưu trữ)" trong `OVERRIDES` của `apps/docs/scripts/sync-docs.mjs`; đổi các chỗ trỏ tới v0.5 (`AGENTS.md`, `docs/onboarding.md`, `docs/README.md`).
3. Mục nào **Sửa**: ghi task Jira cần đổi theo cột "Code đang làm theo", báo người phụ trách mô-đun.
4. Ghi biên bản ngắn vào bình luận của task Jira chốt BRD (ngày, người dự, quyết định từng mục) rồi chuyển task sang Testing.
