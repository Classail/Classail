---
name: competitor-research
description: Thu thập góp ý, yêu cầu tính năng và phàn nàn của giáo viên, học sinh trên các nền tảng quiz khác (ưu tiên Wayground Teacher Wishlist, rồi Kahoot, Quizlet, Blooket, Gimkit), đối chiếu với BRD của Classail và cập nhật trang Confluence "Research: góp ý người dùng từ app đối thủ và ứng viên task" để phiên điều phối biến thành task Jira. Dùng khi người dùng muốn research đối thủ, tìm ý tưởng tính năng, chế độ chơi mới, "cập nhật trang research", hoặc khi lịch chạy hàng tuần gọi tới.
---

# Research góp ý người dùng từ app đối thủ

Mục tiêu: dữ liệu thô (góp ý thật, nguyên văn, có link) và ứng viên task đã đối chiếu với BRD. Skill này **không** tạo task Jira; việc đó của phiên điều phối, đọc cùng trang Confluence.

## 0. Nơi lưu và công cụ

- Confluence site `project-datn.atlassian.net`, cloudId `76a24634-b9ce-4bfe-b775-99d817a35a4d`, space `MO` (spaceId `66046`). Cần MCP Atlassian.
- Trang chính (id `15138818`): hướng dẫn cho phiên điều phối, bảng **Ứng viên task** (C01, C02, ...), bảng so sánh đối thủ, giới hạn, lịch sử cập nhật.
- Trang con dữ liệu thô:
  - `15073291` "Dữ liệu thô: Wayground Teacher Wishlist" (mã `WG-`, `WGQ-`).
  - `15073661` "Dữ liệu thô: Kahoot, Quizlet, Blooket, Gimkit và review Wayground" (mã `WR-`, `KH-`, `QZ-`, `BG-`).
  - Các lần chạy sau thêm trang con "Dữ liệu thô: cập nhật DD/MM/YYYY", mỗi lần một trang (bước 4).
- Các trang này nằm ngoài cây "Tài liệu Classail (bản đọc từ repo)" nên được sửa trực tiếp qua MCP. Không sửa các trang trong cây đó (`docs/confluence.md`).
- Không đọc được trang chính (bị xoá, đổi id): tìm theo tiêu đề bằng CQL `space = "MO" AND title ~ "Research: góp ý người dùng"`. Vẫn không thấy thì dừng và báo người dùng, không tự tạo lại.

## 1. Đọc trạng thái hiện tại

1. Đọc trang chính dạng HTML đầy đủ (`getConfluenceContent`, `detail=full`, `content_format=html`). Ghi lại:
   - bảng ứng viên: mã, trạng thái, cột **Jira** (giá trị do phiên điều phối điền, phải giữ nguyên), danh sách mã góp ý thô;
   - mã ứng viên lớn nhất (ví dụ C51).
2. Đọc các trang con dữ liệu thô (markdown là đủ) để có tập link và mã đã có, và số lớn nhất của từng tiền tố (`WR-26`, `KH-40`, `QZ-25`, `BG-54`...). Mã WG/WGQ là số bài trên bảng góp ý nên không cần đếm.
3. Đọc mục 5.2, 5.4, 7 và 8 của BRD hiện hành (`docs/brd/` bản số lớn nhất, hiện là `IAP_BRD_MVP_v1.0.md`) để đối chiếu. BRD có bản mới hơn lần chạy trước thì rà lại cột "So với Classail" của các ứng viên bị ảnh hưởng.

## 2. Kiểm tra mạng

Thử `curl -sS -m 20 -o /dev/null -w "%{http_code}" https://feedback.wayground.com/`.

- **200:** quét trực tiếp. Bảng góp ý là trang JS, nên dùng Playwright (đã cài sẵn, `require('playwright')`, `chromium.launch()`) mở `https://feedback.wayground.com/?limit=120`, rồi lấy tiêu đề, nội dung, **số vote** và **trạng thái** của từng bài. Xem tab Network để tìm API JSON mà trang gọi; dùng API đó thì nhanh và đủ hơn cuộn trang.
- **Bị chặn (403 từ proxy, `ENOTFOUND`):** dùng `WebSearch` chế độ `extended` với `site:feedback.wayground.com <từ khoá>` và `site:feedback.quizizz.com <từ khoá>`. Không có vote và trạng thái; ghi rõ giới hạn này ở mục lịch sử cập nhật. Không xin đổi cấu hình mạng trong lần chạy theo lịch.
- Reddit thường bị chặn với cả WebSearch: bỏ qua, không thử lại nhiều lần.

## 3. Thu thập (chạy song song)

Chia ba nhóm, mỗi nhóm giao cho một subagent chạy song song (công cụ Agent). Đưa mỗi subagent danh sách link và mã đã có ở bước 1 để bỏ qua, bối cảnh Classail ngắn gọn (nền tảng quiz đại học: live bằng PIN, bài tự làm theo lớp, kiểm tra giấy chấm bằng ảnh, bảng điểm lớp) và yêu cầu dưới đây.

| Nhóm                | Nguồn                                                                                                                      | Gợi ý tìm                                                                                                                                                                                                                                |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Wayground (ưu tiên) | feedback.wayground.com, feedback.quizizz.com; review Wayground trên Capterra, G2, Common Sense                             | theo chủ đề: timer, grading, open ended, report, due date, retake, co-teacher, cheating, question type, import, export, AI, accommodations, game mode, power-up; và theo cụm câu: "Please add", "Ability to", "I wish", "Allow teachers" |
| Blooket, Gimkit     | gimkit.nolt.io (bảng yêu cầu của Gimkit), help.blooket.com, help.gimkit.com, blog.gimkit.com, Common Sense, Trustpilot     | chế độ chơi mới ra trong tuần, phàn nàn về may rủi, cướp điểm, xao nhãng                                                                                                                                                                 |
| Quizlet, Kahoot     | support.kahoot.com/hc/en-us/community (yêu cầu tính năng), kahoot.com/blog, quizlet.com/blog, Trustpilot, G2, báo học sinh | tính năng mới, thay đổi giá, yêu cầu của giáo viên                                                                                                                                                                                       |

Yêu cầu chung cho mọi subagent:

- Chỉ báo điều kết quả tìm kiếm thực sự hiển thị; không bịa bài, vote, trạng thái hay trích dẫn.
- Mỗi góp ý ghi: link, tiêu đề, trích đoạn tiếng Anh giữ nguyên chữ (đánh dấu Nguyên văn, Diễn giải hoặc Chỉ có tiêu đề), loại (Yêu cầu, Phàn nàn, Khen), vote và trạng thái nếu thấy.
- Không ghi tên người đăng.
- Ưu tiên bài mới và bài chưa có trong danh sách đã biết.

Ngoài góp ý, ghi lại **tính năng hoặc chế độ chơi đối thủ mới ra** kể từ lần chạy trước (kèm ngày và link) để cập nhật bảng so sánh.

## 4. Ghi dữ liệu thô mới

- Bỏ mục đã có (so theo link, và theo số bài với WG/WGQ). Bài WG đã có mà nay thấy được vote hoặc trạng thái thì ghi vào trang cập nhật như một dòng "cập nhật vote" với cùng mã, không tạo mã mới.
- Mã mới nối tiếp số lớn nhất của từng tiền tố. Nguồn mới không thuộc tiền tố nào thì dùng `OT-` (khác).
- Có góp ý mới: tạo **một** trang con dưới trang chính, tiêu đề `Dữ liệu thô: cập nhật DD/MM/YYYY`. Bảng cùng cột với trang con cũ: Mã, Sản phẩm, Tiêu đề hoặc Trích dẫn, Kiểu trích, Loại, Vote/Trạng thái, Ứng viên, Link (chữ "mở"). Không sửa hai trang con cũ (chúng lớn, sửa dễ mất dữ liệu).
- Không có gì mới: không tạo trang con.

## 5. Gom thành ứng viên và đối chiếu BRD

- Gắn mỗi góp ý mới vào ứng viên có sẵn nếu cùng nhu cầu. Chỉ tạo ứng viên mới (mã tiếp theo) khi nhu cầu thật sự khác.
- Ứng viên mới ghi: tên (tiếng Việt), đối chiếu BRD (mã BR, RB hoặc mục 5.2, 5.4; không thấy thì "Chưa có BR"), trạng thái so với Classail, đề xuất, ưu tiên gợi ý.
- Trạng thái chỉ dùng các giá trị sẵn có, kèm màu: Đã có (green), Một phần (yellow), Mới (blue), Đã lên kế hoạch v1.1 (purple), Ngoài phạm vi v1.0 (red), Ghi nhận (neutral).
- Trước khi ghi "Đã có", tìm trong code (`apps/api/src`, `apps/web/src`) hoặc `docs/backend/rest-api.md` để chắc tính năng có thật, không chỉ dựa vào BRD.
- Live lớp và bài được giao chấm theo độ chính xác, không tính tốc độ (RB-27, RB-28). Góp ý đòi tính điểm tốc độ hay may rủi trong phần có điểm thì ghi là xung đột BRD.
- Chế độ chơi (đã chốt 02/12/2026, mục "Hướng cho chế độ chơi (C51)" trên trang chính): chỉ dành cho tự học và chơi với bạn, không gắn live lớp, không vào bảng điểm lớp. Gắn ý tưởng chế độ chơi mới vào C51 và kiểm theo nguyên tắc của mục đó: không cướp, đổi điểm hay phá người khác, chỉ power-up tự tăng cho mình; may rủi nhẹ được phép nhưng trả lời đúng nhiều hơn phải có lợi thế rõ; phần chơi chạy chủ yếu ở web. Không sửa mục đó trừ khi chủ dự án đổi hướng.
- Giữ nguyên mục "Làm ngay trên web" trên trang chính. Ứng viên mới chỉ cần sửa `apps/web` (không đổi schema, không thêm endpoint, không đổi quy tắc nghiệp vụ ở NestJS) thì thêm một dòng vào bảng của mục đó, sau khi đã kiểm code web.

## 6. Cập nhật trang chính

Trang chính là trang thường (classic page): đọc bản nháp đầy đủ (`getConfluenceContent`, `draft=true`, `detail=full`, HTML) để lấy `snapshotToken` và `data-local-id` của từng khối. Ưu tiên sửa bằng `edits` của `updateConfluenceContent` (`replaceNode`, `insertNodeBefore`, `insertNodeAfter` theo `data-local-id`, kèm token) thay vì gửi lại toàn bộ body; trang lớn nên gửi lại toàn bộ dễ lỗi và tốn. Trước khi viết HTML, đọc hướng dẫn định dạng (`getContentFormatGuide`, `toolName=updateConfluencePage`).

Thay đổi:

1. Khung giới thiệu: tổng số góp ý thô và số ứng viên.
2. Bảng ứng viên: cập nhật "Số góp ý" và "Mã góp ý thô", thêm dòng ứng viên mới (không cần sắp lại thứ tự). **Giữ nguyên** cột Jira và mọi chữ do người hoặc phiên điều phối thêm vào. Ứng viên đã có key Jira mà nay có thêm góp ý thì vẫn cập nhật số, không đổi trạng thái.
3. Giữ nguyên mục "Làm ngay trên web" (chỉ thêm dòng theo bước 5) và mục "Hướng cho chế độ chơi (C51)".
4. Bảng so sánh và danh sách chế độ chơi: thêm tính năng mới của đối thủ (kèm link).
5. Mục **Lịch sử cập nhật** (tạo ở cuối trang nếu chưa có): thêm một dòng ngày, số góp ý mới theo nguồn, ứng viên mới, link trang con mới, cách thu thập (quét trực tiếp hay qua tìm kiếm) và giới hạn.

Sau khi cập nhật, đọc lại outline trang để chắc trang không bị hỏng.

## 7. Báo kết quả

Cuối phiên, trả lời ngắn bằng tiếng Việt:

- link trang chính và trang con mới (nếu có);
- số góp ý mới theo nguồn;
- ứng viên mới và ứng viên tăng nhiều góp ý nhất;
- tính năng mới đáng chú ý của đối thủ;
- giới hạn của lần chạy (mạng bị chặn, không có vote...).

## Không làm

- Không tạo, sửa hay chuyển trạng thái issue Jira.
- Không sửa code, BRD hay tài liệu trong repo; không commit, push hay mở PR.
- Không sửa các trang Confluence do workflow đồng bộ từ repo.
- Không ghi tên người đăng góp ý; không đưa dữ liệu của người dùng Classail vào truy vấn tìm kiếm.
