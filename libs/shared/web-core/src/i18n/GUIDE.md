# Dịch giao diện web (F54, RB-96)

Hướng dẫn cho người và agent khi đưa chữ của một màn hình vào i18n. Khung ở `libs/shared/web-core/src/i18n/` (import từ `@classail/web-core/i18n`); chữ của màn web ở `apps/web/src/lib/i18n/messages/`.

## Cách dùng

- Chữ của mỗi nhóm màn hình nằm ở `lib/i18n/messages/<nhóm>.ts`, khai báo bằng `defineMessages(vi, en)`. TypeScript bắt bản `en` phải có đủ và đúng khoá của bản `vi` (thiếu hay thừa khoá đều lỗi).
- Trong component: `const t = useT(nhóm);` rồi `t('login.title')`, `t('greeting', { name })` (chỗ chèn viết `{name}`).
- Ngoài component (toast trong hàm async, câu tạo lúc gọi hàm): `tr(nhóm, 'khoá', vars)`. Không gọi `tr` ở cấp module (lúc đó chưa biết ngôn ngữ); hằng số ở cấp module giữ **khoá**, dịch lúc vẽ.
- Chữ chung (Lưu, Huỷ, Thử lại, Đang tải…) có ở `common` (`lib/i18n/messages/common.ts`); dùng lại thay vì khai báo trùng.
- Ngày giờ, số: thay `'vi-VN'` bằng `localeTag()` (ngoài component) hoặc `useLocaleTag()` (trong component).
- Lỗi API: `errorMessage(e, t('...'))`; câu dự phòng phải dịch. Tiếng Anh tự lấy câu theo mã lỗi ở `lib/i18n/errors.ts`.
- Nhãn lấy từ `@classail/contracts` (ví dụ lý do báo cáo, loại ô ghế, loại trò chơi, `DELETED_ACCOUNT_NAME`): không sửa contracts; thêm khoá theo giá trị enum trong tệp chữ của màn và dùng khoá đó.
- Không dịch nội dung do người dùng hay máy chủ cung cấp: tên quiz, câu hỏi, tên người, câu trả lời, `detail` lỗi máy chủ.
- Dịch cả `aria-label`, `title`, `placeholder`, `alt`, tiêu đề hộp thoại, chữ trong toast.
- Câu có link hay chữ đậm ở giữa: tách thành nhiều khoá (`before`, `link`, `after`), giữ cấu trúc JSX; không ghép mảnh câu đã dịch theo trật tự tiếng Việt.
- Số nhiều tiếng Anh: câu có số đứng trước danh từ đếm được viết theo cú pháp ICU rút gọn, ví dụ `'{count, plural, one {# learner} other {# learners}}'` (`#` là giá trị; `=0 {…}` khớp đúng số; dạng chọn theo `Intl.PluralRules`). Biến truyền vào là số. Bản tiếng Việt viết thường (`'{count} người học'`). Cặp khoá cũ (`questionOne`, `questionMany`) vẫn chạy, không cần thêm cặp mới; cách viết không phụ thuộc số (`Questions: {count}`) cũng được.
- Chuỗi cố ý giữ tiếng Việt (tên ngôn ngữ "Tiếng Việt", dữ liệu mẫu gửi lên máy chủ): ghi chú thích `i18n-ignore` trên cùng dòng hoặc dòng ngay trên.
- Chú thích code giữ tiếng Việt; tên biến, khoá viết tiếng Anh (camelCase).

Mẫu: `components/ThemeSwitch.tsx`, `components/LanguageSwitch.tsx`, `lib/i18n/messages/preferences.ts`.

## Kiểm tra

- `node apps/web/scripts/check-i18n.mjs --list`: liệt kê chuỗi tiếng Việt còn viết cứng (đọc AST, bỏ qua chú thích).
- `pnpm nx run @classail/web:typecheck`.

## Bảng thuật ngữ tiếng Anh

Giọng văn theo `DESIGN.md` §8: ngắn, rõ, không cảm thán; nút và tiêu đề viết hoa chữ đầu câu ("Create quiz", không "Create Quiz").

| Tiếng Việt                         | English                              |
| ---------------------------------- | ------------------------------------ |
| Quiz                               | Quiz                                 |
| Giáo viên, Giảng viên              | Teacher                              |
| Người học                          | Learner                              |
| Sinh viên                          | Student                              |
| Khách                              | Guest                                |
| Quản trị tổ chức                   | Organization admin                   |
| Quản trị nền tảng                  | Platform admin                       |
| Tổ chức                            | Organization                         |
| Lớp                                | Class                                |
| Môn học                            | Course                               |
| Hoạt động                          | Activity                             |
| Bài tự làm, giao bài               | Assignment, assign                   |
| Live, phòng live                   | Live, live room                      |
| Mã PIN                             | PIN                                  |
| Mã tham gia (lớp)                  | Join code                            |
| Bảng xếp hạng                      | Leaderboard                          |
| Nhân vật                           | Character                            |
| Xuất bản, bản nháp, bản sửa        | Publish, draft, revision             |
| Công khai, riêng tư                | Public, private                      |
| Chờ duyệt                          | Pending review                       |
| Kiểm tra giấy                      | Paper test                           |
| Phiếu trả lời                      | Answer sheet                         |
| Mã đề                              | Test version                         |
| Tự luận, bài làm tự luận           | Essay, essay script                  |
| Phòng thi, buổi thi                | Exam room, exam session              |
| Sơ đồ chỗ ngồi, ghế                | Seating plan, seat                   |
| Trò chơi; Ô chữ từ khoá; Lật tranh | Game; Keyword puzzle; Picture reveal |
| Bảng điểm                          | Gradebook                            |
| Thông báo                          | Notifications                        |
| Tài khoản                          | Account                              |
| Trang chủ                          | Home                                 |
| Đăng nhập, đăng ký, đăng xuất      | Sign in, sign up, sign out           |
| Sân khấu (giao diện live)          | Stage                                |
