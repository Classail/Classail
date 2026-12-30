# Thiết kế giao diện

Điểm vào của mọi tài liệu design. Cần gì thì mở tệp đó:

| Cần                                                    | Đọc                                                     |
| ------------------------------------------------------ | ------------------------------------------------------- |
| Quy tắc: màu, chữ, khoảng cách, bố cục, giọng văn      | [`DESIGN.md`](../../DESIGN.md) ở gốc repo               |
| Chọn component nào, thuộc tính gì                      | [Danh mục component](components.md)                     |
| Dựng một màn hình bằng AI: ngữ cảnh, prompt, khuôn mẫu | [Hướng dẫn cho AI sinh màn hình](06-ai-screen-guide.md) |
| Vì sao chốt như vậy, bản nào đã bị thay                | [Nhật ký quyết định](nhat-ky-quyet-dinh.md)             |
| Xem các màn đã vẽ                                      | https://design.classail.live/ (chỉ đọc)                 |
| Giá trị token trong code                               | `libs/shared/ui/src/styles/tokens.css`                  |

Ba tệp còn lại là lịch sử của Design v2, không cập nhật nữa: [02](02-mvp-design-restructure.md) (bản đồ màn hình MVP, còn dùng để tra mã màn cũ), [05](05-claude-design-v2.md) (canvas bản đầu), [07](07-design-v2-review.md) (biên bản chốt).

## Bốn lớp của design system

Đi từ dưới lên. Màn hình chỉ dùng lớp trên cùng còn thiếu mới xuống lớp dưới.

| Lớp          | Ở đâu                                            | Ví dụ                              |
| ------------ | ------------------------------------------------ | ---------------------------------- |
| 1. Token     | `libs/shared/ui/src/styles/tokens.css`           | `--ink`, `--c-primary`, `--border` |
| 2. Component | `libs/shared/ui/src/*.tsx`, class ở `clay.css`   | `Button`, `Dialog`, `EmptyState`   |
| 3. Khung     | `apps/web/src/shells`, bố cục ở `app.css`        | `PageShell`, `HostShell`           |
| 4. Màn hình  | `apps/web/src/screens`, `apps/admin/src/screens` | `screens/groups/Groups.tsx`        |

Phần dùng cho nhiều màn nhưng gắn với nghiệp vụ của web (cờ nhóm, ảnh câu hỏi, nhãn Pro) nằm ở `apps/web/src/components`, không đưa vào `@classail/ui`.

## Thêm một màn hình

Mọi thay đổi hình ảnh đi theo thứ tự **canvas → `DESIGN.md` → code**.

1. **Kiểm phạm vi.** Tính năng phải có trong BRD (mã BR, RB). Chưa có thì hỏi chủ dự án trước.
2. **Đặt mã màn hình:** tiền tố của khu và số tiếp theo.

   | Tiền tố | Khu                                              |
   | ------- | ------------------------------------------------ |
   | `NH`    | Nhóm, Trang chủ, Cộng đồng, Hoạt động (từ 25/12) |
   | `AV`    | Ảnh đại diện                                     |
   | `C`     | Dùng chung: vào, đăng nhập, điều khoản, lỗi      |
   | `N`     | Thông báo                                        |
   | `T`     | Soạn quiz, giao bài, dẫn live                    |
   | `S`     | Làm bài, xem kết quả                             |
   | `G`     | Khách tham gia live                              |
   | `A`     | Quản trị tổ chức                                 |
   | `I`     | Lời mời, kích hoạt tài khoản                     |
   | `X`     | Quản trị nền tảng (`apps/admin`)                 |
   | `E`     | Email hệ thống                                   |

3. **Vẽ trên canvas**, mỗi trạng thái một artboard: có dữ liệu, rỗng, đang tải, lỗi, và mất kết nối, đã khoá, không có quyền nếu có. Vẽ cả Web và Mobile. Canvas chỉ chứa được 512 tệp và đang gần đầy, nên gộp các trạng thái của một màn vào một tệp.
4. **Chủ dự án duyệt hình** rồi mới viết code. Có quy tắc mới thì ghi vào `DESIGN.md` và nhật ký quyết định.
5. **Dựng màn** theo [hướng dẫn](06-ai-screen-guide.md), dùng component có sẵn.
6. **Tự kiểm** theo danh sách ở `06` mục 7: 360px và 1280px, Sáng và Tối, bàn phím.
7. **Mở PR** gắn nhãn `needs-owner-review`, kèm ảnh chụp hai cỡ. Chủ dự án duyệt và merge (`docs/git-workflow.md` mục 7).

Cần endpoint mới thì chốt hợp đồng (`libs/shared/contracts`, tài liệu ở `docs/backend/`) trước khi nối. API chưa có mà nút đã vẽ thì giữ nút, bấm hiện "Tính năng đang được phát triển".

## Thêm hay đổi một component

- Chỉ đưa vào `@classail/ui` khi có ít nhất hai màn dùng, hoặc web và trang quản trị cùng dùng.
- Component có bàn phím, focus hay bảng nổi thì dựng trên `react-aria-components` ([ADR-0011](../adr/0011-lop-hanh-vi-react-aria.md)); màn hình không import thẳng thư viện.
- Màu lấy từ token, chữ lấy từ `@classail/web-core/i18n/messages/a-ui`, kèm test ở `libs/shared/ui`.
- Cập nhật [danh mục component](components.md) và `DESIGN.md` §3b trong cùng PR.

## Còn nợ

| Việc                                                                                                        | Vì sao đáng làm                                        |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Bỏ bí danh token cũ ở cuối `tokens.css` (`--foreground`, `--card`, `--host-*`…)                             | Hai tên cho một màu, người mới không biết dùng tên nào |
| Bỏ biến thể nút `dark`, `purple`, `info`: không còn màn nào dùng                                            | Danh sách biến thể dài hơn thực tế                     |
| Chuyển `SelectField`, `Dialog` và bảng sang React Aria theo ADR-0011                                        | Bàn phím và trình đọc màn hình đồng nhất với menu, tab |
| Khoảng 80 dòng còn mã màu viết thẳng trong màn hình, phần lớn là cờ nhóm, ảnh bìa, logo Google và Microsoft | Phần không phải tài sản hình ảnh nên đổi sang token    |
| Kiểm tự động bảng màu ở `DESIGN.md` §2 với `tokens.css`                                                     | Hiện đối chiếu bằng tay                                |
