# ADR-0012: Hai kho tệp: Cloudflare R2 cho ảnh bìa quiz, Supabase Storage cho tệp nhỏ ít đọc

- Ngày: 10/12/2026
- Trạng thái: **đề xuất** (chờ chủ dự án duyệt cùng PR SCRUM-343)
- Căn cứ: BRD v1.0 BR-22 (ảnh bìa quiz), RB-101 (tệp riêng tư, URL ký có hạn), NFR-06 (sao lưu); ADR-0002 (Adapter cho dịch vụ ngoài), ADR-0008 (dịch vụ ngoài chỉ là lớp bổ trợ, dữ liệu gốc ở Postgres)
- Mã nguồn: `apps/api/src/infrastructure/r2/r2-storage.service.ts` (`R2StorageService`, cùng cổng `StorageBucket` với `SupabaseAdminService.bucket`), `apps/api/src/modules/quizzes/quiz-cover.image-store.ts` (`BucketQuizCoverImageStore` chọn kho), `apps/api/src/config/env.validation.ts` (biến `R2_*`)
- Task Jira: SCRUM-343 (F88)

## Bối cảnh

Ảnh bìa quiz (BR-22) hiện ở mọi thẻ quiz: thư viện của giảng viên, danh sách quiz công khai, đầu trang tự chơi. Một ảnh được **tải nhiều lần bởi nhiều người**, khác với ảnh phiếu kiểm tra giấy (`paper-sheets`), mỗi tờ chỉ giảng viên chấm xem vài lần. Supabase Storage tính phí theo băng thông tải xuống (egress) ngoài hạn mức của gói; với danh sách quiz công khai mở cho mọi người, băng thông ảnh bìa là khoản khó lường nhất trong chi phí vận hành. Cloudflare R2 không tính phí egress, chỉ tính dung lượng và số thao tác.

Ràng buộc:

- RB-101: tệp riêng tư, web chỉ nhận URL ký có hạn; không bucket công khai, không tên miền công khai.
- Ảnh phiếu kiểm tra giấy có MSSV, phải ở lại Supabase (vùng Singapore) theo [data-policy.md](../operations/data-policy.md); không chuyển sang nhà cung cấp thứ hai chỉ để tiết kiệm băng thông nhỏ.
- Máy dev, CI và e2e không có khoá R2; kho ảnh phải chạy được bằng Supabase Storage như trước.
- Ảnh bìa đã lưu ở Supabase Storage của staging phải dùng tiếp sau khi đổi kho.

## Quyết định

1. **Hai kho tệp, một cổng.** `R2StorageService.bucket(prefix)` trả về cùng kiểu `StorageBucket` với `SupabaseAdminService.bucket(name)` (upload, ký URL, chép, xoá, tải). Kho ảnh (`QuizCoverImageStore`) và service nghiệp vụ không biết tệp nằm ở đâu; mỗi loại tệp chọn kho ở một chỗ.
2. **Chọn kho bằng biến môi trường `R2_*`.** Đặt đủ bốn biến `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` thì ảnh bìa quiz lưu ở R2; bỏ trống cả bốn thì dùng bucket riêng tư `quiz-covers` của Supabase Storage (máy dev, CI, e2e). Đặt thiếu thì API từ chối khởi động (`env.validation.ts`), `R2_ACCOUNT_ID` phải là 32 ký tự hex để bắt lỗi dán nhầm sớm.
3. **R2 cho tệp được tải nhiều lần, Supabase Storage cho phần còn lại.** Hiện ảnh bìa quiz, ảnh đại diện (bổ sung 27/12/2026, bên dưới) và ảnh câu hỏi (bổ sung 30/12/2026, bên dưới) ở R2. Ảnh phiếu `paper-sheets` và tệp nhỏ, ít đọc sau này ở Supabase Storage. Loại tệp mới muốn sang R2 thì bổ sung ADR này.
4. **Một bucket R2 riêng tư cho mỗi môi trường** (`classail-staging`, `classail-prod`), mỗi loại tệp một tiền tố trùng tên bucket Supabase cũ (`quiz-covers/<quizId>/<uuid>.webp`). Database (`quizzes.cover_image_path`) giữ nguyên đường dẫn, nên chép tệp giữa hai kho không cần sửa dữ liệu.
5. **Không bucket công khai; URL ký ổn định theo khung giờ.** Mốc ký làm tròn xuống đầu giờ, hạn ký hai giờ (`stableSigning`): trong một giờ, mọi lần web gọi danh sách đều nhận cùng một URL cho một ảnh, trình duyệt dùng lại ảnh đã tải; URL luôn còn hiệu lực ít nhất một giờ kể từ lúc trả về. Giờ lấy từ `ClockService` như mọi chỗ khác (NFR-09).
6. **Client S3 có thời hạn**: nối tối đa 5 giây, cả yêu cầu tối đa 15 giây, để kho tệp treo không giữ request của người dùng; đóng kết nối khi API tắt.

## Bổ sung 27/12/2026: ảnh đại diện tài khoản (SCRUM-442)

Ảnh đại diện (BR-50, RB-151) hiện cạnh tên ở danh sách thành viên, bảng điểm và thẻ quiz công khai nên cũng được tải nhiều lần bởi nhiều người, đúng tiêu chí của quyết định 3.

- Lưu cùng kho với ảnh bìa, tiền tố hoặc bucket `avatars` (`avatars/<accountId>/<uuid>.webp`): đủ biến `R2_*` thì ở R2, không thì bucket riêng tư `avatars` của Supabase Storage. Mã nguồn: `apps/api/src/modules/accounts/avatar.image-store.ts`.
- Khác ảnh bìa, đây là **dữ liệu cá nhân**. Khác ảnh phiếu, ảnh do chính người dùng chọn để người khác thấy, không có MSSV hay bài làm, đã bỏ vị trí và thông tin máy chụp; vì vậy chấp nhận lưu ở R2, bucket riêng tư, URL ký có hạn như quyết định 5. [data-policy.md](../operations/data-policy.md) ghi nơi lưu này.
- Xoá tài khoản thì API xoá ảnh ngay sau khi ẩn danh; xoá không được thì ghi lỗi kèm đường dẫn để vận hành xoá tay.
- Ảnh không nằm trong bản sao lưu của Supabase khi ở R2. Mất ảnh thì giao diện về chữ cái đầu của tên, người dùng tải lại.

## Bổ sung 30/12/2026: ảnh trong câu hỏi (SCRUM-178)

Ảnh câu hỏi và lựa chọn (BR-52, RB-155 đến RB-157) được cả phòng live tải cùng lúc và xem lại ở bài tự làm, tự chơi, báo cáo, đúng tiêu chí của quyết định 3.

- Lưu cùng kho với ảnh bìa, tiền tố hoặc bucket `question-images` (`question-images/<uuid>.webp`): đủ biến `R2_*` thì ở R2, không thì bucket riêng tư `question-images` của Supabase Storage. Đường dẫn không chứa id quiz vì người làm thấy nó trong URL (RB-157). Mã nguồn: `apps/api/src/modules/question-images/question-images.image-store.ts`.
- Hạn URL dài hơn quyết định 5: còn ít nhất 2 giờ, tối đa 4 giờ, để ảnh không hỏng giữa phiên live. API ký một lần cho mỗi ảnh rồi giữ trong đệm, cả phòng nhận cùng một URL.
- Khác ảnh bìa, tệp **không bị xoá khi thay ảnh hay xoá quiz**: bài đã giao, phiên live và quiz nhân bản còn dùng chung. Chỉ việc dọn mỗi 6 giờ xoá tệp, khi không còn dòng `question_images` nào trỏ tới; xoá không được thì ghi log kèm đường dẫn để vận hành xoá tay.
- Ảnh không nằm trong bản sao lưu của Supabase khi ở R2. Mất ảnh thì câu còn chữ và mô tả ảnh; hoạt động đã mở không thay ảnh được, nên bản sao lưu R2 quan trọng hơn ảnh bìa.

## Hệ quả

Được:

- Băng thông tải ảnh bìa không còn là chi phí theo lượt xem; dung lượng và số thao tác của R2 ở gói miễn phí đủ cho v1.0.
- Đổi kho không đổi logic nghiệp vụ, không đổi hợp đồng API hay database.

Mất và việc phải làm:

- **Tệp ở R2 không nằm trong bản sao lưu của Supabase.** Sao lưu hằng ngày của Supabase chỉ có database (và Storage của chính nó); R2 cũng không tự sao lưu. Biên bản sao lưu và khôi phục ([runbook.md](../operations/runbook.md) mục 6) phải ghi riêng cách sao lưu và khôi phục ảnh bìa (ví dụ `rclone sync` bucket R2 về nơi khác theo lịch, hoặc chấp nhận mất ảnh bìa xoá nhầm và giảng viên tải lại).
- Thêm một nhà cung cấp (tài khoản Cloudflare, phương thức thanh toán) và một bộ khoá API phải giữ ở Render, xoay vòng theo [data-policy.md](../operations/data-policy.md).
- **Chuyển kho phải theo thứ tự**: chép tệp `quiz-covers` từ Supabase Storage sang R2 bằng `rclone copy` (khoá đích `quiz-covers/<đường dẫn cũ>`), rồi mới đặt biến `R2_*` và khởi động lại, rồi mới xoá bucket Supabase. API chỉ đọc, xoá và thay ảnh ở **một** kho (kho đang chọn): tệp còn ở Supabase sau khi đã đổi sang R2 thành tệp mồ côi, không ai xoá. Chi tiết ở [production.md](../production.md) và [staging.md](../staging.md) mục 1.1b.
- Thêm phụ thuộc `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner` ở API.
- Test đơn vị giả `S3Client.send`; e2e và CI không có R2, chạy bằng Supabase Storage.

## Phương án đã cân nhắc

| Phương án                                       | Lý do không chọn                                                                                                                                          |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Giữ mọi tệp ở Supabase Storage                  | Băng thông ảnh bìa theo lượt xem danh sách công khai vượt hạn mức gói sớm; không tách được chi phí tệp khỏi chi phí database                              |
| Chuyển mọi tệp (kể cả `paper-sheets`) sang R2   | Ảnh phiếu có MSSV: thêm nhà cung cấp giữ dữ liệu cá nhân chỉ để tiết kiệm băng thông nhỏ, phải sửa data-policy; ảnh phiếu ít đọc nên egress không đáng kể |
| Bucket R2 công khai sau tên miền Cloudflare     | Trái RB-101: quiz đổi sang riêng tư hay bị ẩn (RB-68) thì ảnh vẫn xem được bằng URL cũ; cache CDN còn giữ ảnh sau khi xoá                                 |
| Ký URL theo từng request (`new Date()` mỗi lần) | Mỗi lần tải danh sách là một URL mới cho cùng ảnh, trình duyệt tải lại ảnh, mất lợi thế cache và tăng số thao tác đọc                                     |
| Cloudflare Images hay CDN có biến đổi ảnh       | API đã thu nhỏ và nén WebP khi tải lên (`sharp`), chỉ cần lưu và phát một kích thước; thêm dịch vụ không thêm giá trị                                     |
