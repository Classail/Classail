# Chính sách dữ liệu

**Trạng thái: bản nháp v0.2 (21/11/2026), chờ chủ sản phẩm duyệt.** Áp dụng cho pilot và bản phát hành v1.0 (25/12/2026). Bản v0.2 cập nhật theo BRD v0.9: MSSV trong danh sách lớp, ảnh phiếu kiểm tra giấy, chấm tự luận có AI gợi ý, điều khoản có phiên bản, xoá tài khoản và tải dữ liệu của tôi, nhật ký thao tác. BRD yêu cầu chốt chính sách lưu giữ, xoá và truy cập hỗ trợ trước khi dùng dữ liệu thật (NFR-06, NFR-07, NFR-12, AC-10). Các mục đánh dấu **[Cần chốt]** là đề xuất của nhóm, chủ sản phẩm quyết định trước khi duyệt.

## 1. Phạm vi

- Áp dụng cho pilot và bản phát hành v1.0 của Classail tại Trường Đại học Khoa học Tự nhiên, ĐHQG TP.HCM (HCMUS): giáo viên, người học được mời vào tổ chức HCMUS, và khách tham gia live bằng PIN.
- Thời gian pilot: **[Cần chốt]** ngày bắt đầu, ngày kết thúc.
- Không áp dụng cho môi trường phát triển và staging trước pilot: các môi trường đó chỉ chứa dữ liệu mẫu HCMUS do nhóm tạo, không có dữ liệu người dùng thật.

## 2. Dữ liệu thu thập

| Loại                | Gồm                                                                                                                                                                | Của ai                                   | Để làm gì                                                              |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------- | ---------------------------------------------------------------------- |
| Tài khoản           | Email, tên hiển thị, mật khẩu (Supabase Auth chỉ lưu bản băm)                                                                                                      | Giáo viên, người học                     | Đăng nhập, hiện tên trong lớp và báo cáo                               |
| Tổ chức             | Vai trò trong tổ chức, lời mời (người mời, thời điểm, trạng thái)                                                                                                  | Thành viên HCMUS                         | Phân quyền (RB-31 đến RB-34)                                           |
| Nội dung            | Quiz, câu hỏi, đáp án đúng                                                                                                                                         | Giáo viên                                | Tổ chức hoạt động                                                      |
| Lớp                 | Danh sách lớp, thời điểm vào và bị loại                                                                                                                            | Người học                                | Giao bài, live lớp                                                     |
| Kết quả             | Lượt làm, đáp án đã chọn, thời điểm lưu và nộp, điểm                                                                                                               | Người học                                | Chấm điểm, báo cáo cho giáo viên                                       |
| Live                | Tên do người tham gia tự đặt, nhân vật, đáp án, thời điểm trả lời                                                                                                  | Khách và người học                       | Chấm điểm, bảng xếp hạng, báo cáo phiên                                |
| Quiz công khai      | Quiz nào tài khoản đã tự chơi xong và thời điểm (không có điểm, câu trả lời); số sao đánh giá                                                                      | Tài khoản đã đăng nhập                   | Điều kiện và số liệu đánh giá sao (RB-102)                             |
| Thông báo           | Nội dung thông báo trong ứng dụng, trạng thái đã đọc                                                                                                               | Giáo viên, người học                     | Báo lời mời, kết quả                                                   |
| Log kỹ thuật        | Thời điểm, đường dẫn API, mã lỗi; có thể có email trong thông báo lỗi                                                                                              | Mọi người dùng                           | Điều tra lỗi, sự cố                                                    |
| MSSV                | Mã số sinh viên trong danh sách lớp do giảng viên nhập (RB-56)                                                                                                     | Người học                                | Gắn kết quả live lớp, phiếu kiểm tra giấy, bảng điểm                   |
| Form live lớp       | Mã định danh (thường là MSSV) và các trường giảng viên đặt (RB-58)                                                                                                 | Người tham gia live lớp                  | Gắn kết quả vào sinh viên                                              |
| Ảnh phiếu           | Ảnh phiếu trắc nghiệm và trang tự luận đã làm: có MSSV, họ tên in sẵn, chữ viết tay                                                                                | Người học                                | Nhận dạng, chấm điểm, giảng viên xem lại (RB-53)                       |
| Gợi ý của AI        | Chữ AI chép từ vùng trả lời tự luận, điểm gợi ý, độ tin cậy, nhận xét; điểm và nhận xét giảng viên chốt                                                            | Người học                                | Giảng viên duyệt điểm (RB-78, RB-82)                                   |
| Nhật ký gọi AI      | Bài, câu, mô hình, số token, chi phí ước tính, kết quả; không có ảnh, chữ hay danh tính                                                                            | Không gắn người                          | Chứng minh RB-80, RB-81, hạn mức chi phí                               |
| Điều khoản          | Phiên bản điều khoản đã đồng ý và thời điểm (RB-62)                                                                                                                | Mọi tài khoản                            | Bằng chứng đồng ý                                                      |
| Ảnh đại diện        | Ảnh Google hoặc Microsoft, ảnh có sẵn đã chọn, ảnh tự tải lên; đã bỏ vị trí và thông tin máy chụp (RB-151)                                                         | Mọi tài khoản, không bắt buộc            | Nhận ra nhau ở danh sách thành viên, bảng điểm; tác giả quiz công khai |
| Nhật ký thao tác    | Chủ thể, hành động, đối tượng, tổ chức, thời điểm; không có email, tên, đáp án (RB-69)                                                                             | Giáo viên, quản trị tổ chức              | Điều tra sự cố, vận hành                                               |
| Báo cáo lỗi của app | Loại lỗi, phiên bản app, hệ điều hành; đã lọc email, MSSV, mã, token (NFR-11)                                                                                      | Giảng viên dùng app                      | Sửa lỗi app                                                            |
| Tích hợp LMS        | Mã người dùng trên LMS (`sub`) ghép với tài khoản; hoạt động LMS gắn với bài giao; mã trả về lần gửi điểm cuối. Không lưu tên, vai trò, khoá học từ LMS (ADR-0013) | Giảng viên, người học mở Classail từ LMS | Mở bài không cần đăng nhập lại, gửi điểm về sổ điểm LMS                |

Không thu thập: số điện thoại, ngày sinh, vị trí (ảnh phiếu bị bỏ EXIF và GPS trước khi lưu). Khách live không cần email hay tài khoản; tên khách có thể là biệt danh và không dùng để xác minh danh tính (RISK-05). Nhân vật live không lưu vào tài khoản (RB-36).

## 3. Ai thấy gì

Quyền xem trong ứng dụng theo BRD mục 7 và RB-19: giáo viên chỉ thấy quiz, lớp, bài giao, phiên live và báo cáo của mình; người học chỉ thấy lớp, bài được giao và kết quả của mình sau khi công bố; bảng xếp hạng và trang quiz công khai không hiện email (RB-28, RB-45). Ảnh đại diện hiện cho người thấy được tên ở danh sách thành viên và bảng điểm; ảnh của tác giả quiz công khai ai cũng thấy, kể cả khách (RB-150). Bộ e2e kiểm tra các quy tắc này trên mỗi thay đổi ([testing/e2e.md](../testing/e2e.md)).

## 4. Lưu ở đâu

| Nhà cung cấp           | Dữ liệu                                                                                                                                                                                                                     | Vị trí                                                                                                                                                                                                                    |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Supabase               | Database và Auth (toàn bộ dữ liệu ở mục 2)                                                                                                                                                                                  | Singapore (ap-southeast-1)                                                                                                                                                                                                |
| Render                 | API; log kỹ thuật                                                                                                                                                                                                           | Singapore                                                                                                                                                                                                                 |
| Vercel                 | Giao diện web; không lưu dữ liệu người dùng                                                                                                                                                                                 | Mạng phân phối toàn cầu                                                                                                                                                                                                   |
| GitHub                 | Mã nguồn, image API; không có dữ liệu người dùng                                                                                                                                                                            | Hoa Kỳ                                                                                                                                                                                                                    |
| Supabase Storage       | Ảnh phiếu kiểm tra giấy và tự luận, bucket riêng tư `paper-sheets`; ảnh bìa quiz và ảnh đại diện khi API chưa cấu hình R2, bucket riêng tư `quiz-covers` và `avatars`                                                       | Singapore (ap-southeast-1)                                                                                                                                                                                                |
| Google (Gemini API)    | Chỉ ảnh vùng trả lời từng câu tự luận, nội dung câu, đáp án mẫu, rubric; không có họ tên, MSSV hay ảnh cả trang (RB-80). Tắt được cho từng bài                                                                              | Chỉ dùng gói Paid Services: Google không dùng để cải thiện sản phẩm, log trong thời gian giới hạn để chống lạm dụng, lưu tạm ở nơi Google có cơ sở. 22/11/2026 chưa bật thanh toán: không dùng AI với bài thật (ADR-0007) |
| Expo (EAS)             | Bản build và bản cập nhật của app giảng viên; không có dữ liệu người dùng                                                                                                                                                   | Hoa Kỳ                                                                                                                                                                                                                    |
| Sentry                 | Báo cáo lỗi đã làm sạch của API, web và app giảng viên: không có email, tên, đáp án, token, body request hay query (runbook mục 8.3)                                                                                        | **[Cần chốt]** vùng dữ liệu (chọn khi tạo tổ chức Sentry)                                                                                                                                                                 |
| Cloudflare R2          | Ảnh bìa quiz (không có dữ liệu cá nhân) và ảnh đại diện (dữ liệu cá nhân), đều đã bỏ metadata, bucket riêng tư mỗi môi trường; web chỉ nhận URL ký có hạn 1 giờ (F88)                                                       | Châu Á Thái Bình Dương (gợi ý vị trí khi tạo bucket)                                                                                                                                                                      |
| Cloudflare (proxy API) | Lưu lượng tới API đi qua proxy: Cloudflare giải mã TLS ở biên để áp quy tắc chặn, nên thấy nội dung request; ghi IP và đường dẫn của request bị chặn vào Security Events (ADR-0014). Web, trang quản trị không đi qua proxy | Mạng toàn cầu của Cloudflare                                                                                                                                                                                              |
| Cloudflare Turnstile   | Kiểm tra chống máy tự động ở đăng nhập, đăng ký, quên mật khẩu (tín hiệu trình duyệt, không có email hay mật khẩu)                                                                                                          | Mạng toàn cầu của Cloudflare                                                                                                                                                                                              |

Kết nối dùng HTTPS. Khoá secret của Supabase chỉ nằm ở API trên Render, không có trong frontend hay repo. Data API của Supabase tắt cho schema `public`; mọi truy cập dữ liệu đi qua API NestJS có kiểm tra quyền.

## 5. Truy cập hỗ trợ

- Người được vào database, log và dashboard của môi trường pilot: chỉ người trực, là chủ dự án (chốt 24/12/2026: không có người dự phòng).
- Chỉ mở dữ liệu người dùng khi điều tra một sự cố hay yêu cầu hỗ trợ cụ thể (ví dụ giáo viên báo sai điểm), xem đúng phần cần thiết, ưu tiên truy vấn chỉ đọc.
- Mỗi lần truy cập dữ liệu người dùng ghi một dòng vào bảng dưới (lưu ngoài repo, trong tài liệu nội bộ của nhóm): ngày, người truy cập, lý do (mã Bug hay yêu cầu), dữ liệu đã xem.
- Không xuất dữ liệu người dùng ra máy cá nhân, trừ bản sao lưu theo SCRUM-56 lưu ở nơi đã thống nhất.
- Thêm hay bớt người có quyền phải được chủ dự án đồng ý và ghi vào mục này; khi không còn cần thì thu hồi.

| Ngày | Người truy cập | Lý do | Dữ liệu đã xem |
| ---- | -------------- | ----- | -------------- |

## 6. Lưu giữ và xoá

| Dữ liệu                                                  | Giữ trong bao lâu                                                                                                                                        |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tài khoản, lớp, quiz, kết quả                            | Suốt pilot; **[Cần chốt]** xoá hết sau 30 ngày kể từ ngày kết thúc pilot. Trước khi xoá, giáo viên tải báo cáo CSV của mình                              |
| Log kỹ thuật                                             | Theo thời hạn mặc định của Render và Supabase; không xuất log ra nơi khác                                                                                |
| Bản sao lưu                                              | **[Cần chốt]** giữ 7 ngày gần nhất, xoá cùng lúc với dữ liệu sau pilot                                                                                   |
| Dữ liệu dùng cho báo cáo đồ án                           | Chỉ số tổng hợp (số người, tỷ lệ hoàn thành, thời gian), không có tên hay email                                                                          |
| Ảnh phiếu trắc nghiệm, ảnh trang và vùng trả lời tự luận | Xoá 30 ngày sau khi bài công bố, giữ điểm và nhận xét (RB-53, đã chốt). Tự động cho cả phiếu trắc nghiệm và tự luận                                      |
| Ảnh chờ gửi trên điện thoại giảng viên                   | Xoá ngay khi gửi xong; chưa gửi được thì xoá sau 7 ngày (RB-73)                                                                                          |
| Nhật ký thao tác                                         | **[Cần chốt]** 12 tháng (RB-69); chỉ người trực vận hành xem                                                                                             |
| Nhật ký gọi AI                                           | Giữ cả khi bài bị xoá (`exam_id` thành null) để tính chi phí tháng; không chứa ảnh, chữ hay danh tính sinh viên                                          |
| Lượt tự chơi theo tài khoản, đánh giá sao                | Theo quiz (xoá khi xoá quiz); xoá khi tài khoản bị xoá (RB-102). Không ai xem được ai đã chơi hay chấm bao nhiêu sao                                     |
| Lịch sử điểm tự luận                                     | Theo bài làm; xoá khi xoá bài (RB-82)                                                                                                                    |
| Ảnh đại diện                                             | Tới khi người dùng thay, gỡ ảnh tự tải lên, hoặc xoá tài khoản thì xoá khỏi kho. Bản chép ảnh Google, Microsoft giữ tới khi được thay hoặc xoá tài khoản |
| Ghép tài khoản LMS, người đã mở hoạt động LMS            | Xoá khi tài khoản bị xoá hoặc khi quản trị nền tảng xoá LMS đó; state, vé đăng nhập từ LMS tự hết hạn sau tối đa 30 phút                                 |

Supabase Pro giữ các backup database hằng ngày trong 7 ngày; thời hạn này khớp với đề xuất ở bảng trên. Chính sách vẫn là bản nháp và thời hạn lưu giữ cần được chủ sản phẩm duyệt. Backup database không bao gồm object trong Supabase Storage.

**Xoá tài khoản (RB-63 đến RB-65):** chính người dùng tự xoá trong trang tài khoản, xác nhận bằng email; không ai xoá hộ. Hệ thống ẩn danh: xoá họ tên, email, ảnh đại diện và thông tin đăng nhập, kết quả và điểm giữ dưới tên "Tài khoản đã xoá" (`DELETED_ACCOUNT_NAME`) để báo cáo của giảng viên không đổi; MSSV trong danh sách lớp là dữ liệu của tổ chức, **[Cần chốt]** mặc định giữ. Bị chặn khi đang chủ trì live, có bài giao hay bài kiểm tra giấy đang mở, hoặc là quản trị tổ chức còn thành viên. Đang làm (SCRUM-174).

**Tải dữ liệu của tôi (RB-66):** một tệp JSON gồm hồ sơ kèm ảnh đại diện, tổ chức và vai trò, lớp, lượt làm và điểm đã công bố, live gắn với tài khoản, điểm kiểm tra giấy và tự luận đã công bố, quiz mình sở hữu; không có dữ liệu người khác, độ tin cậy hay chữ AI chép.

**Rời lớp hay tổ chức** không xoá dữ liệu: bị loại khỏi lớp vẫn giữ lịch sử (RB-23), bị loại khỏi tổ chức vẫn giữ quiz, lớp, kết quả (RB-34). Hiện loại khỏi tổ chức đang xoá luôn MSSV của người đó; sửa trong SCRUM-186.

## 7. Sự cố lộ dữ liệu

1. Người trực ghi lại phạm vi: dữ liệu nào, của những ai, ai đã xem được, trong bao lâu.
2. Chặn ngay nguyên nhân: quay bản API ổn định, thu hồi khoá bị lộ, tắt tính năng liên quan.
3. Báo chủ sản phẩm trong ngày; chủ sản phẩm quyết định việc thông báo cho người bị ảnh hưởng và cho nhà trường.
4. Ghi Bug mức cao nhất, thêm test tái hiện trước khi bật lại tính năng ([runbook.md](runbook.md) mục 5.1).

## 8. Trước khi duyệt

- [ ] Chủ sản phẩm chốt các mục **[Cần chốt]**.
- [ ] Đối chiếu với quy định hiện hành về bảo vệ dữ liệu cá nhân và quy định của HCMUS về dữ liệu sinh viên (giảng viên hướng dẫn hoặc phòng ban phụ trách xác nhận).
- [ ] Có nội dung thông báo ngắn cho người tham gia pilot: dữ liệu nào được thu thập, dùng làm gì, giữ bao lâu, liên hệ ai để xoá.
- [x] Ghi điều khoản Gemini API đã kiểm (gói, ngày kiểm) ở mục 4 và ADR-0007 (22/11/2026, SCRUM-189).
- [ ] Dự án Google Cloud của `GEMINI_API_KEY` đã bật Cloud Billing (Paid Services) trước buổi chấm tự luận thật; chưa bật thì để trống `GEMINI_API_KEY` ở môi trường dùng thật.

| Phiên bản | Ngày       | Người duyệt | Ghi chú                                                                                                      |
| --------- | ---------- | ----------- | ------------------------------------------------------------------------------------------------------------ |
| v0.1      | 09/11/2026 |             | Bản nháp đầu                                                                                                 |
| v0.2      | 21/11/2026 |             | Theo BRD v0.9: MSSV, ảnh phiếu, AI gợi ý điểm, điều khoản, xoá tài khoản, nhật ký thao tác, nhà cung cấp mới |
