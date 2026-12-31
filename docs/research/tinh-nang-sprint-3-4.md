# Nghiên cứu cho Sprint 3 và 4

Thu thập ngày 30/12/2026 để dựng [kế hoạch hai sprint](../plan/README.md). Mỗi mục trả lời ba câu: đã chốt gì, tìm được gì, nên làm gì. Phần "nên làm" là đề xuất, chủ dự án quyết định.

**Đọc nguồn thế nào.** Giá và giới hạn dịch vụ lấy ở trang chính thức trong ngày thu thập, có thể đổi. Chỗ ghi _(trích đoạn)_ là chỉ thấy qua kết quả tìm kiếm, cần mở trang gốc trước khi dẫn chính thức. Chỗ ghi _(code)_ là đọc trong repo.

## Tóm tắt

| Chủ đề                | Kết luận                                                                                       | Dùng ở   |
| --------------------- | ---------------------------------------------------------------------------------------------- | -------- |
| Hạn nộp tự động       | Vòng quét mỗi phút trong API, theo mẫu tự luận đang có. Không thêm thư viện hay hàng đợi       | Sprint 3 |
| Ảnh trong câu hỏi     | Tải lên qua API như ảnh bìa. Phải nới hạn URL ký trước khi viết code                           | Sprint 3 |
| Nhóm                  | Luật đã chốt gần với các nền tảng lớn. Bốn trường hợp biên đã vào BRD ngày 31/12               | Sprint 3 |
| Sao lưu               | Gói Free không có sao lưu. Tự xuất mỗi đêm, mã hoá, cất ngoài Supabase; phải thử khôi phục     | Sprint 3 |
| Tải 1000 người        | Trên máy đạt; chưa có số trên hạ tầng thật. Đo trên một máy chủ lớn hơn trước khi chạy hai bản | Sprint 3 |
| Dữ liệu cá nhân       | Có luật mới từ 01/01/2026. Chính sách của Classail thiếu vài mục                               | Sprint 3 |
| AI kiểm duyệt quiz    | Đo một mô hình rẻ bằng bộ 100 quiz mẫu trước khi bật                                           | Sprint 4 |
| Quét tự luận trên web | Sửa độ phân giải khi cắt ảnh ở API trước, rồi mới dựng màn                                     | Sprint 4 |
| Trò chơi và giải đấu  | Công thức điểm đoán từ khoá cần sửa trước khi bật trò chơi                                     | Sprint 4 |
| Đối thủ               | Báo cáo chung cho bài giấy và bài online, nộp muộn có nhãn là hai thứ đáng học                 | Sprint 4 |

## 1. Hạn nộp tự động

**Đã chốt:** RB-153, RB-154 và [khung API](../backend/due-date-and-question-images.md). Giao diện đã có trong `main`.

**Tìm được**

- API có thể ngủ khi vắng: Render gói Free ngủ sau 15 phút, thức dậy mất khoảng một phút ([Render](https://render.com/docs/free)). Bộ hẹn giờ trong API không chạy lúc ngủ.
- Các bộ hẹn giờ bên ngoài đều có điểm yếu: lịch của GitHub Actions có thể trễ hoặc bị bỏ lượt ([GitHub](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows)); Render Cron từ 1 USD mỗi tháng ([Render](https://render.com/docs/cronjobs)); Supabase có [pg_cron](https://supabase.com/docs/guides/cron) nhưng đặt quy tắc đóng bài trong SQL thì trái ADR-0002.
- Khoá theo phiên của Postgres không dùng được qua pooler chế độ transaction, cổng 6543 ([Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres)).

**Nên làm**

1. Giữ ba lớp đã thiết kế: quét theo lịch, đóng ngay khi có người chạm tới bài quá hạn, cập nhật có điều kiện để hai bản cùng chạy chỉ một bản thành công.
2. Vòng quét dùng `setInterval` mỗi phút như `essay-exams.grading.ts`. Quét theo trạng thái ("bài đang mở và đã quá hạn"), không theo lịch hẹn, nên API thức dậy là bắt kịp.
3. Nhắc trước 24 giờ: một bản ghi duy nhất cho mỗi người, mỗi bài, mỗi hạn, để không nhắc hai lần.
4. Test phải có: hai bản cùng quét; API ngủ qua hạn; đổi hạn khi có người đang làm; hạn nộp và giới hạn thời gian rơi cùng lúc.

**Trường hợp biên chưa có trong BRD:** người vào nhóm khi bài còn dưới 24 giờ sẽ không được nhắc. Cách rẻ nhất là ghi hạn nộp vào thông báo chào.

## 2. Ảnh trong câu hỏi

**Đã chốt:** RB-155 đến RB-157 và cùng khung API ở mục 1. Giao diện đã có trong `main`.

**Tìm được**

- Cloudflare R2 miễn phí 10 GB và không tính tiền tải xuống ([R2](https://developers.cloudflare.com/r2/pricing/)). Ảnh đã nén nhỏ nên còn lâu mới hết.
- URL tải lên có chữ ký không giới hạn được dung lượng tệp theo cách API đang kiểm ([R2](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)). Tải qua API đơn giản và an toàn hơn ở mức 2 MB.
- Bản `sharp` cài sẵn không đọc được HEIC ([sharp](https://sharp.pixelplumbing.com/install)). Web đã đổi HEIC trong trình duyệt, nên API chỉ nhận JPEG, PNG, WebP.

**Phải chốt trước khi viết code**

ADR-0012 ký URL ảnh bìa theo khung giờ, hạn hai giờ tính từ đầu giờ. URL lấy lúc cuối giờ chỉ còn hơn một giờ, trong khi ảnh câu hỏi cần sống ít nhất hai giờ để không hỏng giữa phòng live. Ảnh câu hỏi nên ký **ba giờ** trở lên, và ADR-0012 cần thêm loại tệp này.

## 3. Nhóm

**Đã chốt:** RB-142 đến RB-149, RB-158, RB-159, [ADR-0017](../adr/0017-nhom-vai-tro-va-pham-vi-hien-thi.md), [khung API](../backend/groups.md).

**Giống các nền tảng khác**

- Người vào sau làm được bài còn mở. Microsoft Teams chỉ giao cho người đang có trong lớp, muốn giao cho người vào sau thì phải bật thêm ([Microsoft](https://support.microsoft.com/en-us/education/assignments/create-an-assignment-in-microsoft-teams)).
- Chỉ một người có quyền cao nhất. Google Classroom cũng chỉ cho giáo viên chính xoá lớp ([Google](https://support.google.com/edu/classroom/answer/7449476?hl=en)).

**Bốn trường hợp biên, chủ dự án chốt ngày 31/12/2026**

| Tình huống                           | Nơi khác làm gì                                                                                                                                                                                                           | Classail trước đó                                      | Đã chốt                                                                  |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------ |
| Nhóm Riêng tư chuyển sang Công khai  | Facebook cho ba ngày để đổi ý, báo mọi thành viên, nội dung cũ chỉ người cũ xem được ([Meta](https://about.fb.com/news/2025/11/facebook-update-group-admins-flexibility-protecting-member-privacy/))                      | Có hộp xác nhận; bảng tin cũ hiện ra ngay với người lạ | Người ngoài chỉ thấy bài đăng từ lúc chuyển; báo cho thành viên (RB-158) |
| Người bị loại vẫn giữ mã nhóm        | Discord có lệnh cấm riêng _(trích đoạn)_                                                                                                                                                                                  | Vào lại ngay bằng mã cũ                                | Người từng bị loại dùng mã hoặc link thì phải chờ duyệt (RB-159)         |
| Chủ nhóm rời đi                      | Facebook mời người khác làm admin ([Facebook](https://www.facebook.com/help/1869148786729750)); Google Classroom bắt người nhận chấp nhận trước ([Google](https://support.google.com/edu/classroom/answer/7449476?hl=en)) | Xoá tài khoản thì nhóm lưu trữ (RB-124)                | Chuyển chủ theo mẫu mời rồi chấp nhận, để sau v1.0 (BRD mục 5.4)         |
| Nhóm lưu trữ khi còn người chờ duyệt | Không tìm thấy tài liệu rõ ràng                                                                                                                                                                                           | BRD chưa nói                                           | Đóng mọi yêu cầu, báo người xin (RB-144)                                 |

## 4. Sao lưu và khôi phục

**Đã chốt:** NFR-06 cần một lần khôi phục thành công có biên bản ([sổ tay vận hành](../operations/runbook.md)).

**Tìm được**

- Supabase Free **không có** sao lưu tự động. Pro 25 USD mỗi tháng, giữ 7 ngày. Khôi phục tới từng thời điểm là phần mua thêm, từ khoảng 100 USD ([sao lưu](https://supabase.com/docs/guides/platform/backups), [giá](https://supabase.com/pricing)).
- Bản sao lưu database **không gồm tệp** trong Storage; ảnh ở R2 cũng nằm ngoài.
- Supabase có hướng dẫn tự xuất database bằng GitHub Actions ([Supabase](https://supabase.com/docs/guides/deployment/ci/backups)).
- Repo này công khai, tệp đính kèm lượt chạy (artifact) người có tài khoản GitHub tải được ([GitHub](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/download-workflow-artifacts)). Vì vậy không được đặt bản sao lưu vào artifact hay commit.

**Nên làm**

1. Workflow mỗi đêm: xuất database, mã hoá bằng khoá công khai ngay trên máy chạy, đẩy lên một bucket R2 riêng bằng token chỉ dùng cho bucket đó. Khoá giải mã giữ ngoài GitHub.
2. Chép ảnh ở R2 sang bucket sao lưu trong cùng lượt.
3. Cảnh báo khi bản mới nhất cũ hơn 26 giờ. GitHub tự tắt workflow theo lịch khi repo công khai không có hoạt động 60 ngày.
4. Khôi phục thử vào một dự án tạm, ghi số phút và số dòng từng bảng.
5. Làm việc này **kể cả khi mua Pro**: bản riêng cứu được khi mất cả tài khoản Supabase.

## 5. Tải 1000 người và gói máy chủ

**Đã chốt:** 1000 người cùng lúc, 120 người mỗi phòng ([ADR-0008](../adr/0008-redis-realtime.md)).

**Tìm được**

- Đo trên máy ngày 26/12: 1008 người, 9 phòng, một bản API, không lỗi ([đo tải](../testing/load-test.md)). **Chưa có số trên staging.**
- Giá một tháng: Render `0.5c-512mb` 7 USD, `1c-2g` 25 USD ([Render](https://render.com/pricing)). Key Value 256 MB cho 250 kết nối 10 USD, không hạ gói được ([Render](https://render.com/docs/key-value)).
- Render tính tiền cả dữ liệu gửi qua WebSocket, gói thấp nhất có 5 GB ([Render](https://render.com/docs/outbound-bandwidth)).
- Chạy hai bản API thì mỗi kết nối WebSocket rơi vào một bản ngẫu nhiên ([Render](https://render.com/docs/websocket)), nên bắt buộc có Redis.
- Supabase gói nhỏ có 60 kết nối trực tiếp, pooler mặc định 15 ([Supabase](https://supabase.com/docs/guides/platform/compute-and-disk)). Mỗi bản API mở tối đa 10, hai bản là vượt.

**Nên làm**

1. Đo trên **một** bản `1c-2g` kèm Key Value 256 MB, theo bậc 120, 300, 600, 1000 người. Dừng ở bậc đầu tiên không đạt và ghi lại nút nghẽn.
2. Đo ở một môi trường riêng. Kịch bản cần `AUTH_DEV_BYPASS=true`, không được bật trên staging công khai.
3. Chỉ chạy hai bản khi số đo cho thấy cần, và chỉnh số kết nối database trước.

API production đang ngủ khi vắng: đo ngày 30/12/2026, lần gọi đầu trả `502`, sau 62 giây mới trả lời, lần sau 0,27 giây. Với một lớp cùng mở trang lúc vào tiết, đây là lý do rõ nhất để dùng gói trả phí.

## 6. Dữ liệu cá nhân

_Phần này gom quy định để nhóm chuẩn bị câu hỏi, không phải tư vấn pháp lý._

**Quy định đang áp dụng.** Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 ([Công báo](https://congbaocdn.chinhphu.vn/CongBaoCP/VanBan/2025/6/45578/57730-1-2025971-97291-2025-qh15.pdf)) và Nghị định 356/2025/NĐ-CP ([Công báo](https://congbaocdn.chinhphu.vn/180507251028987904/2026/1/17/356signed-1768638052103952849513.pdf)) có hiệu lực từ 01/01/2026, thay Nghị định 13/2023.

| Quy định nói gì                                                                                | Căn cứ                 | Chính sách của Classail cần thêm                                        |
| ---------------------------------------------------------------------------------------------- | ---------------------- | ----------------------------------------------------------------------- |
| Đồng ý theo từng mục đích, không chọn sẵn, lưu được bằng chứng                                 | Luật Đ.9; NĐ Đ.6       | Xem lại nút đồng ý chung cho điều khoản và chính sách                   |
| Trả lời yêu cầu trong 2 ngày làm việc; xem, sửa trong 10 ngày; rút đồng ý 15 ngày; xoá 20 ngày | NĐ Đ.5                 | Quy trình nhận yêu cầu, thời hạn, một địa chỉ liên hệ cụ thể            |
| Báo cơ quan chuyên trách trong 72 giờ khi có vi phạm có thể gây hại                            | Luật Đ.23              | Mốc 72 giờ và người chịu trách nhiệm báo                                |
| Lưu trên máy chủ ngoài Việt Nam là chuyển dữ liệu ra nước ngoài, kèm hồ sơ đánh giá tác động   | Luật Đ.20; NĐ Đ.17, 18 | Cần người có chuyên môn xác định trách nhiệm của một đồ án sinh viên    |
| Dữ liệu trẻ em cần người đại diện                                                              | Luật Đ.24              | Độ tuổi tối thiểu khi đăng ký                                           |
| Theo dõi hành vi trên mạng có thể là dữ liệu nhạy cảm                                          | NĐ Đ.4, 21             | Ghi rõ dữ liệu chống gian lận (RB-107, RB-108): lưu gì, bao lâu, ai xem |

[Chính sách dữ liệu](../operations/data-policy.md) còn thiếu dữ liệu của nhóm: lời nhắn khi xin vào, bài trên bảng tin, tên Chủ nhóm và Admin hiện công khai. Mục phạm vi vẫn chỉ nói HCMUS trong khi ai cũng tự đăng ký được.

**Câu hỏi cho người có chuyên môn:** nhóm sinh viên chưa có pháp nhân thì ai là bên kiểm soát dữ liệu; ghi nhận rời trang có phải dữ liệu nhạy cảm không; MSSV và điểm do Classail hay người dạy kiểm soát.

## 7. AI kiểm duyệt quiz

**Đã chốt:** [ADR-0010](../adr/0010-mo-hinh-ai-kiem-duyet-quiz.md) đặt ngưỡng: bắt được ít nhất 95% quiz vi phạm, báo nhầm tối đa 10%, p95 dưới 5 giây. Chưa bật thì quiz vào hàng chờ duyệt tay.

**Tìm được** (giá mỗi 1 triệu token vào / ra, [Google](https://aistudio.google.com/docs/pricing))

| Mô hình                 | Giá                                            | Ghi chú                                                                                  |
| ----------------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `gemini-3.5-flash-lite` | 0,30 / 2,50 USD                                | Đề xuất đo trước, ước khoảng 0,0011 USD mỗi quiz                                         |
| `gemini-3.1-flash-lite` | 0,25 / 1,50 USD                                | Có thể ngừng từ 07/05/2027 ([lịch ngừng](https://aistudio.google.com/docs/deprecations)) |
| `gemini-3.8-flash`      | 0,75 / 3,75 USD, lên 1,50 / 7,50 từ 01/01/2027 | Đắt hơn, chỉ dùng nếu bản lite không đạt ngưỡng                                          |

Gói miễn phí cho Google dùng nội dung để cải thiện sản phẩm, gói trả phí thì không. Điều khoản cũng cấm dùng cho ứng dụng nhắm tới người dưới 18 tuổi ([Google](https://aistudio.google.com/docs/terms)), nên cần chốt đối tượng người dùng trước.

**Nên làm:** dùng khoá trả phí, đo trên 100 quiz mẫu tự soạn, ghi kết quả vào ADR-0010 rồi mới bật.

## 8. Quét bài tự luận trên web

**Đã chốt:** đợt 1 quét phiếu trắc nghiệm trên web đã có trong `main`, chờ thử trên điện thoại thật. Đợt 2 là tự luận.

**Tìm được trong code**

- API thu ảnh về cạnh dài 1600 điểm ảnh để tìm dấu định vị (`paper-exams.recognizer.ts`), rồi cắt vùng trả lời từ chính ảnh đã thu. Hàm cắt nhắm 8 điểm ảnh mỗi milimét nhưng ảnh 1600 cho trang A4 chỉ có khoảng 5,4. Chữ viết tay nhỏ sẽ mờ, và AI đọc trên ảnh mờ.
- Web cũng thu ảnh về 2400 trước khi gửi, nên có sửa API thì vẫn phải nới chỗ này.

**Tìm được bên ngoài**

- Chụp ảnh đủ độ phân giải bằng `takePhoto()` có ở Chrome và Safari 18.4 trở lên ([bảng hỗ trợ](https://github.com/mdn/browser-compat-data/blob/main/api/ImageCapture.json)).
- OpenCV.js nặng khoảng 14,7 MB ([npm](https://www.npmjs.com/package/@techstark/opencv-js)). Nắn phối cảnh đã làm ở API nên không cần đưa vào web.

**Nên làm, theo thứ tự**

1. API tìm dấu trên ảnh 1600 nhưng cắt từ ảnh gốc. Đo bộ nhớ, vì máy chủ nhỏ chỉ có 512 MB.
2. Đo lại độ chính xác trên bài viết tay thật ([cách đo](../testing/do-chinh-xac-nhan-dang.md)).
3. Dựng màn quét nhiều trang bằng khung camera của đợt 1, luôn giữ nút chụp tay.

## 9. Trò chơi và giải đấu

**Đã chốt:** RB-83 đến RB-86, RB-110 đến RB-113. Hướng cho chế độ chơi: không cướp điểm, không phá người khác.

**Công thức điểm đoán từ khoá cần sửa (RB-86).** Mặc định trả lời đúng một hàng được 10 điểm, đoán đúng từ khoá được 10 × số hàng chưa mở + 20. Với 7 hàng, mở hết được 70 điểm, còn đoán ngay từ đầu được 90. Đội đoán liều thắng đội trả lời hết. BRD còn đánh dấu [Cần chốt] các số này, nên sửa bây giờ là rẻ nhất:

- Thưởng đoán từ khoá tối đa bằng nửa tổng điểm các hàng.
- Chỉ được đoán sau khi mở ít nhất hai hàng; đoán sai thì mất lượt.

**Các ý khác**

- Tổng quan 93 nghiên cứu về Kahoot: hiệu quả nhìn chung tích cực, nhưng người học phàn nàn về áp lực thời gian và khó đuổi kịp sau một câu sai ([Wang và Tahir, 2020](https://research.gold.ac.uk/id/eprint/39435)). Điểm tốc độ mặc định tắt là hợp lý.
- Trò chơi qua PIN (v1.2): điểm đội nên là **tỷ lệ đúng trung bình**, để đội đông không có lợi.
- Giải đấu: điểm giải là tổng điểm thô nên vòng 20 câu nặng gấp đôi vòng 10 câu. Nên quy mỗi vòng về thang 100 trước khi bật.

## 10. Đối thủ nửa cuối 2026

| Sản phẩm  | Tính năng mới                                                                                                                                                                                                                                                                                                                          | Ý nghĩa với Classail                                                    |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Wayground | [Quét bài giấy vào chung báo cáo với bài online](https://updates.wayground.com/publications/scan-paper-answers-into-the-same-report-as-your-online-students)                                                                                                                                                                           | Nên có một báo cáo chung, mỗi bài ghi nguồn giấy hay online             |
| Wayground | [Tự đồng bộ danh sách lớp từ Google Classroom](https://updates.wayground.com/publications/your-class-roster-now-updates-automatically-from-google-classroom)                                                                                                                                                                           | Thuộc nghiên cứu LMS, sau v1.0                                          |
| Wayground | [Trò chơi theo đội không cần máy](https://updates.wayground.com/publications/run-a-device-free-team-review-where-students-talk-answers-through); Kahoot cũng ra [bản tương tự](https://kahoot.com/press/2026/09/03/kahoot-launches-new-experiences-to-boost-engagement-and-help-improve-learning-outcomes-this-back-to-school-season/) | Trò chơi trình chiếu (BR-18) đúng hướng, nên bật trước trò chơi qua PIN |
| Wayground | [Nhận bài nộp muộn, có nhãn](https://updates.wayground.com/publications/accept-late-work-without-creating-extra-headaches-1) _(trích đoạn)_                                                                                                                                                                                            | Giữ hạn cứng làm mặc định, thêm nộp muộn có nhãn ở Sprint 4             |

Trang hỗ trợ của Kahoot và Blooket chặn truy cập tự động, nên bảng này có thể thiếu.

**Góp ý của người dùng đối thủ.** 320 góp ý đã gom thành 51 ứng viên (C01 đến C51) trên [Confluence](https://project-datn.atlassian.net/wiki/spaces/MO/pages/15138818). Các ứng viên chưa có, xếp theo số góp ý, dùng để chọn việc cho Sprint 4:

| Ứng viên                                                 | Số góp ý | Còn thiếu                                               |
| -------------------------------------------------------- | -------- | ------------------------------------------------------- |
| C01 Gia hạn, mở lại bài                                  | 18       | Hạn nộp (đang làm ở Sprint 3); gia hạn riêng từng người |
| C03 Cho làm lại riêng từng người                         | 9        | Chưa có quy tắc trong BRD                               |
| C29 Ngân hàng câu hỏi, rút ngẫu nhiên                    | 8        | Chưa có quy tắc trong BRD                               |
| C32 Ảnh, âm thanh, công thức trong câu hỏi               | 8        | Ảnh (Sprint 3); công thức chưa có trong lộ trình        |
| C04 Luyện tới khi đạt ngưỡng                             | 7        | Chưa có quy tắc trong BRD                               |
| C10 Chấm câu trả lời mở trên web                         | 6        | Dùng lại luồng gợi ý điểm của tự luận                   |
| C21 Trộn câu và lựa chọn cho từng người trong bài tự làm | 3        | Nhỏ, hợp với chống gian lận                             |
