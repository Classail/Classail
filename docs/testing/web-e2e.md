# Kiểm thử giao diện web (Playwright)

Bộ `apps/web-e2e` mở web thật trên Chromium, gọi API thật trên Postgres tạm, kiểm các luồng người dùng chính và khả năng truy cập. Bổ sung cho bộ e2e của API ([e2e.md](e2e.md)): bộ API kiểm quy tắc nghiệp vụ và phân quyền, bộ này kiểm màn hình nối đúng với API, realtime cập nhật giao diện, trang không vỡ.

## 1. Cách hoạt động

- Web chạy với `NEXT_PUBLIC_AUTH_DEV_BYPASS=true`, API với `AUTH_DEV_BYPASS=true`. Test đăng nhập bằng cách đặt id tài khoản seed vào `localStorage` (`aq-dev-account`) trước khi trang tải, như khung "Đăng nhập nhanh". Không cần Supabase.
- Dữ liệu là seed HCMUS (`apps/api/prisma/seed.ts`): tài khoản Hà (Giảng viên), một Người học, quiz C++ của Hà. Test tự tạo dữ liệu mình cần qua API (phiên live, bài giao qua link, quiz nháp) rồi kết thúc hay xoá ở cuối, nên chạy lại bao nhiêu lần cũng được.
- Chỉ Chromium, chạy lần lượt (`workers: 1`). Trên CI thử lại một lần; lỗi thì lưu ảnh chụp, trace và báo cáo HTML vào artifact `playwright-report` của job `web-e2e`.
- Không chạy lên Supabase dev dùng chung hay staging: test tạo phiên live, bài giao, quiz.

| Tệp                         | Kiểm tra gì                                                                                                                                                                                                                                                                                                                                                          | Đối chiếu                      |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `smoke.spec.ts`             | Trang công khai mở được, không lỗi JavaScript; chưa đăng nhập vào trang làm việc thì về trang đăng nhập; chủ đề Tối lưu vào tài khoản, giữ khi tải lại                                                                                                                                                                                                               | RB-97                          |
| `live.spec.ts`              | Khách vào bằng PIN, giáo viên thấy người vào không cần tải lại (Socket.IO), bắt đầu phiên, khách thấy câu và đồng hồ, trả lời, giáo viên thấy 1/1; PIN sai báo lỗi                                                                                                                                                                                                   | BR-GST-01, AC-02, AC-13        |
| `live-sound.spec.ts`        | Âm thanh live: màn chiếu mặc định bật, có thanh âm lượng, tắt thì giữ sau khi tải lại; máy người học mặc định tắt, bật ở trang vào phòng thì vẫn bật trong phòng; máy không có thiết bị âm thanh chạy trọn phiên không lỗi JavaScript                                                                                                                                | SCRUM-344                      |
| `live-theme.spec.ts`        | Chủ phòng đổi chủ đề ở sảnh, màn người tham gia đổi theo không cần tải lại, giữ nguyên khi bắt đầu; lớp icon nền không chặn chọn đáp án                                                                                                                                                                                                                              |
| `live-long-content.spec.ts` | Câu hỏi 367 ký tự và đáp án tới 163 ký tự: màn chiếu 1280×720 co chữ cho vừa (không dưới 20px), đầu trang một hàng; máy người chơi 375 không cắt chữ, cuộn tới cuối vẫn thấy đồng hồ và nút Gửi đáp án; chủ phiên trên điện thoại 375: hai nút chân trang không chồng, không tràn, không cuộn ngang sau khi huỷ hộp chuyển câu, mở cột Người tham gia thấy danh sách | `DESIGN.md` §5                 |
| `assignment.spec.ts`        | Người học mở bài giao qua link, bắt đầu, chọn đáp án, tải lại vẫn còn, nộp bài                                                                                                                                                                                                                                                                                       | AC-04, AC-05, RB-13            |
| `quiz-editor.spec.ts`       | Giảng viên tạo quiz, soạn một câu, lưu tự động, tải lại vẫn còn nội dung; chọn nền mẫu thì gửi PNG 1600×900 làm ảnh bìa                                                                                                                                                                                                                                              | BR-TEA-02                      |
| `photo-upload.spec.ts`      | Chọn ảnh HEIC của iPhone làm ảnh bìa quiz và ảnh đại diện: Chromium giải mã, web gửi JPEG đúng cỡ, đúng màu                                                                                                                                                                                                                                                          | RB-101, RB-151                 |
| `learner-nav.spec.ts`       | Trang bên trong (Điểm của tôi, Kết quả bài, Môn học…) có đầu trang năm tab, đánh dấu mục cha, không thanh bên, không mục chuyển giao diện; điện thoại nút ☰ mở drawer, bẫy focus, Esc, lớp phủ, nút Đóng trả focus về ☰, mở được Cài đặt; địa chỉ Lịch sử cũ mở mục Tôi tham gia; thanh bên của quản trị tổ chức                                                   | RB-149, SCRUM-346, `DESIGN.md` |
| `public-nav.spec.ts`        | Đầu trang chung: khách có Trang chủ, Cộng đồng; đã đăng nhập có đủ năm tab, mỗi tab mở đúng trang; Trang chủ có bài cần làm, việc đang quản lý, nhóm; địa chỉ danh sách lớp cũ chuyển về Nhóm; tạo nhóm; tab Thư viện của Quiz; máy tính các phần tử cùng hàng thẳng nhau, có tên người dùng, thanh không bị đè từ 768px; điện thoại dùng ☰                         | RB-127, RB-149, `DESIGN.md`    |
| `a11y.spec.ts`              | Quét axe-core theo WCAG 2.1 A, AA trên Trang chủ (khách và đã đăng nhập), đăng nhập, vào phòng, Cộng đồng, Nhóm, Tạo nhóm, hai tab của Quiz, hai tab của Hoạt động, Môn học, Điểm của tôi, Thành viên tổ chức, Cài đặt mục Gói và Tích hợp LMS, Bài được giao, cả lúc menu tài khoản, menu dòng và drawer ☰ đang mở; đỏ khi có vi phạm serious hoặc critical mới    | NFR, `DESIGN.md`               |

Vi phạm a11y đã biết, chờ sửa ở web, ghi trong `KNOWN` của `a11y.spec.ts` kèm lý do. Hiện có `label-content-name-mismatch` (WCAG 2.5.3) ở logo, nút nhập PIN ở thanh bên của quản trị tổ chức và nút tài khoản: `aria-label` không chứa chữ hiện trên màn. Sửa xong thì xoá dòng tương ứng. Báo cáo đầy đủ mỗi trang (cả vi phạm nhẹ) đính kèm vào kết quả test (`axe.json`).

## 2. Chạy trên máy

Cần database tạm đã migrate và seed như [e2e.md](e2e.md) mục 2. Lần đầu cài trình duyệt:

```bash
pnpm exec playwright install chromium
```

Mỗi terminal đặt biến môi trường trỏ vào database tạm, rồi chạy:

```bash
export DATABASE_URL=postgresql://postgres@localhost:55432/classail_e2e DIRECT_URL=postgresql://postgres@localhost:55432/classail_e2e AUTH_DEV_BYPASS=true
```

```bash
pnpm nx e2e web-e2e
```

Playwright tự bật `nx serve api` (cổng 3333) và `next dev` (cổng 3000) với các biến dev bypass, hoặc dùng lại server đang chạy ở hai cổng đó. Server web đang chạy thì phải được bật với `NEXT_PUBLIC_AUTH_DEV_BYPASS=true`, nếu không test đăng nhập sẽ không qua. Lần đầu `next dev` biên dịch từng trang nên chậm hơn lần sau.

Chạy một tệp, xem trình duyệt, mở báo cáo:

```bash
pnpm --dir apps/web-e2e exec playwright test src/live.spec.ts --headed
```

```bash
pnpm --dir apps/web-e2e exec playwright show-report test-output/playwright/report
```

Giống CI (bản build, `next start`): build web với hai biến `NEXT_PUBLIC_AUTH_DEV_BYPASS=true`, `NEXT_PUBLIC_API_URL=http://localhost:3333/api/v1` bằng `pnpm --dir apps/web exec next build`, build API (`pnpm nx run api:build`), tắt server đang chạy ở cổng 3000, 3333, rồi chạy `CI=true pnpm nx e2e web-e2e`.

## 3. Viết thêm test

- Mỗi luồng một tệp trong `apps/web-e2e/src`. Đăng nhập bằng `loginAs(context, 'ha')` hay `pageAs(browser, 'ha')` (trang riêng cho người thứ hai, ví dụ giáo viên và khách cùng lúc); chuẩn bị dữ liệu bằng `apiAs('ha')` trong `src/support/fixtures.ts`.
- Tìm phần tử theo vai trò và tên đọc được (`getByRole`, `getByLabel`), không theo class hay cấu trúc DOM. Không tìm được bằng vai trò thường là dấu hiệu màn hình thiếu nhãn cho trình đọc màn hình: sửa web.
- Không chờ cố định (`waitForTimeout`) hay `networkidle`: dùng `expect(...).toBeVisible()`, tự chờ tới 15 giây.
- Test tạo dữ liệu thì dọn ở `finally` (kết thúc phiên, đóng bài, xoá quiz). Quiz đã mở phiên live thì API không cho xoá (`QUIZ_HAS_ACTIVITIES`): test cần quiz riêng thì dùng lại quiz theo một tên cố định, chưa có mới tạo (`live-long-content.spec.ts`). Tài khoản seed đổi cài đặt (giao diện, ngôn ngữ) thì trả lại giá trị cũ.
- Chữ trên màn lấy từ bản tiếng Việt (`locale: 'vi-VN'`). Đổi chữ ở `apps/web/src/lib/i18n` thì sửa test theo.
- Chỉ dùng dữ liệu HCMUS (`@hcmus.edu.vn`, mã môn `CSC…`).
