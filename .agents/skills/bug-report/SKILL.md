---
name: bug-report
description: Ghi một lỗi của Classail thành Bug trên Jira (dự án SCRUM) đúng mẫu của nhóm. Dùng khi người dùng muốn báo lỗi, ghi bug, log bug, "tạo Bug", gặp lỗi khi kiểm thử staging, hoặc muốn chuyển một issue GitHub, ghi chú buổi thử người dùng sang Jira. Hỏi đủ thông tin, tìm Bug trùng, chọn mức độ, nhãn, epic, người nhận, cho người dùng duyệt bản nháp rồi mới tạo qua MCP Atlassian của chính người dùng.
---

# Báo lỗi lên Jira

Quy trình gốc: `docs/bug-workflow.md` (mục 3: mẫu và mức độ, mục 4: epic và người nhận). Skill này là cách làm mục 3 bằng agent. Khi tài liệu và skill lệch nhau, theo tài liệu và báo người dùng.

Jira là nơi duy nhất ghi lỗi. Không mở issue trên GitHub. Người dùng đưa issue GitHub sẵn có thì chuyển nội dung sang Bug Jira (mục "Chuyển từ issue GitHub").

## 0. Kiểm tra công cụ

- Cần MCP Atlassian (Jira) đăng nhập bằng **tài khoản Jira của chính người dùng**, để người báo trên Jira là họ. Repo không cấu hình sẵn MCP này (`docs/agents.md` mục 2): mỗi người tự thêm connector Atlassian trong công cụ của mình.
- Site: `project-datn.atlassian.net`, cloudId `76a24634-b9ce-4bfe-b775-99d817a35a4d`, dự án `SCRUM`, loại `Bug`.
- Không có MCP Jira: vẫn làm bước 1 đến 4, rồi đưa người dùng tiêu đề, các trường và mô tả hoàn chỉnh để họ tự tạo bằng **Create** trên Jira. Không mở issue GitHub thay thế.
- Không bao giờ hỏi, nhận hay dùng token Jira, mật khẩu của người dùng.

## 1. Thu thập thông tin

Mỗi Bug là một lỗi. Người dùng kể nhiều lỗi thì tách ra, làm lần lượt từng Bug.

Lấy từ lời người dùng, ảnh họ gửi hoặc issue gốc. Thiếu mục nào thì hỏi gộp một lần, chỉ hỏi phần thiếu:

| Mục                   | Cần có                                                                                                                               |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Nơi chạy              | local, Docker, staging (`https://staging.classail.live`) hay pilot                                                                   |
| Thiết bị, trình duyệt | ví dụ MacBook Chrome 142, iPhone Safari 26; màn hẹp hay rộng                                                                         |
| Tài khoản, vai trò    | email mẫu `@hcmus.edu.vn` (`docs/backend/supabase.md`) và vai trò: Giảng viên, Người học, Quản trị tổ chức, Quản trị nền tảng, Khách |
| Bước tái hiện         | các bước đánh số, đủ để người khác làm lại; tần suất (luôn luôn, thỉnh thoảng x/10, một lần)                                         |
| Mong đợi              | điều đúng phải xảy ra; dẫn mã BR, RB, AC của BRD (`docs/brd/IAP_BRD_MVP_v1.0.md`) nếu tìm được                                       |
| Thực tế               | điều đã xảy ra, chữ báo lỗi nguyên văn                                                                                               |
| Bằng chứng            | ảnh, video; request, mã lỗi (`status`, `code`, `detail`) nếu có                                                                      |

Commit đang chạy trên staging: lần chạy gần nhất của workflow `deploy-staging` (`gh run list --workflow deploy-staging -L 1`), nếu có `gh`. Không lấy được thì ghi "Không rõ".

## 2. Bỏ qua phần không phải lỗi

Nói lý do với người dùng và **không tạo Bug** khi lỗi thuộc:

- **Ngoài phạm vi v1.0 (25/12/2026):** AI kiểm duyệt quiz và AI gợi ý điểm (quiz bật Công khai vào "Chờ duyệt" cho quản trị nền tảng duyệt tay là đúng), bài kiểm tra giấy (trắc nghiệm, tự luận), Trò chơi, Phòng thi, app di động. Các phần này ẩn sau cờ trong `apps/web/src/lib/features.ts`.
- **Chưa cấu hình trên staging:** email không tới hộp thư (SMTP mặc định chỉ gửi tới thành viên tổ chức Supabase), không có CAPTCHA, không có Sentry. Xem mục "Hiện trạng" của `docs/staging.md`.

Phạm vi có thể đã đổi: đọc lại mục "Phạm vi v1.0" trong `docs/onboarding.md` trước khi kết luận.

## 3. Tìm Bug trùng

Tìm bằng JQL với hai, ba từ khoá chính của hiện tượng (tiếng Việt có dấu):

```
project = SCRUM AND type = Bug AND statusCategory != Done AND text ~ "<từ khoá>" ORDER BY created DESC
```

Có Bug trùng thì đưa key và tiêu đề cho người dùng. Họ đồng ý thì thêm comment vào Bug cũ (môi trường, bước tái hiện mới, bằng chứng) thay vì tạo Bug mới.

## 4. Điền các trường

| Trường   | Cách điền                                                                                                                                                |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tiêu đề  | `[mô-đun] hiện tượng`, tiếng Việt, ngắn. Ví dụ `[live] Refresh sau mốc hết giờ vẫn gửi được đáp án`, `[web] Chủ đề Sáng/Tối không giữ sau khi đăng nhập` |
| Priority | Theo mức độ: S1 Highest, S2 High, S3 Medium, S4 Low (bảng ở `docs/bug-workflow.md` mục 3). Không chắc thì chọn mức thấp hơn và ghi lý do                 |
| Labels   | `bug` và nguồn: `staging`, `qa`, `pilot` hoặc `ci-main`. Góp ý giao diện, trải nghiệm (không sai nhưng khó dùng) thêm `ux` và để priority Low            |
| Parent   | Epic của mô-đun, theo bảng `docs/bug-workflow.md` mục 4                                                                                                  |
| Assignee | Người nhận theo cùng bảng. Không rõ mô-đun thì NamDinh                                                                                                   |
| Sprint   | S1, S2: sprint đang chạy. S3, S4: để backlog                                                                                                             |
| Mô tả    | Mẫu bên dưới, đủ các mục; mục không có ghi "Không có"                                                                                                    |

Mẫu mô tả (giống `docs/bug-workflow.md` mục 3):

```markdown
## Môi trường

- Nơi chạy: …
- Commit: …
- Thiết bị, trình duyệt: …
- Tài khoản: …

## Bước tái hiện

1. …
2. …

Tần suất: …

## Mong đợi

…

## Thực tế

…

## Bằng chứng

- Ảnh hoặc video: …
- Request: …
- Phản hồi lỗi: …
- Log máy chủ, thời điểm: …

## Mức độ

S… : lý do ngắn

## Liên quan

- Task kiểm thử hoặc task tính năng: SCRUM-…
- Nguồn: lời người dùng / issue GitHub #… / buổi thử ngày …
```

## 5. Duyệt rồi mới tạo

1. Đưa người dùng bản nháp: tiêu đề, priority, labels, parent, assignee, sprint, mô tả. Hỏi một câu xác nhận.
2. Người dùng đồng ý mới tạo Bug qua MCP. Sửa theo góp ý nếu có.
3. Có task kiểm thử hay task tính năng liên quan thì đặt liên kết **Relates**. Công cụ MCP không đặt được liên kết thì để dòng "Liên quan" trong mô tả và nhắc người dùng bấm **Link work item** trên Jira.
4. Báo lại key và link `https://project-datn.atlassian.net/browse/SCRUM-…`. Nhắc người dùng kéo ảnh, video vào Bug trên Jira nếu agent không tải tệp lên được.

Không chuyển trạng thái Bug: Bug mới nằm ở **Idea** để chủ dự án phân loại mỗi sáng (`docs/bug-workflow.md` mục 4). Không gán Bug cho mình hay bắt đầu sửa trong cùng lượt, trừ khi người dùng yêu cầu.

## Chuyển từ issue GitHub

1. Đọc issue (`gh issue view <số> --repo Classail/Classail`), lấy nội dung và ảnh.
2. Làm bước 1 đến 5, mục "Nguồn" ghi `issue GitHub #<số>`.
3. Tạo xong, hỏi người dùng có muốn đóng issue GitHub kèm comment dẫn sang Bug Jira không. Chỉ đóng và comment khi họ đồng ý: hành động này hiện dưới tên họ trên GitHub.

## Quy tắc dữ liệu

- Không dán token, mật khẩu, khoá Supabase, header `Authorization` hay `X-Participant-Token` vào Bug.
- Dữ liệu minh hoạ chỉ dùng dữ liệu mẫu HCMUS. Ảnh có email hay tên người thật thì nhắc người dùng che trước khi đính kèm.
- Viết tiếng Việt; giữ nguyên tên biến, đường dẫn, mã lỗi.
