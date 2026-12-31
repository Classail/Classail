# Danh mục component

Mọi component của `@classail/ui` (`libs/shared/ui`), dùng cho cả `apps/web` và `apps/admin`. Tệp này trả lời **dùng cái nào**; hình dáng, màu và kích thước ở [`DESIGN.md`](../../DESIGN.md) §3b. Đối chiếu với code ngày 30/12/2026.

```tsx
import { Button, Dialog, EmptyState } from '@classail/ui';
```

## Chọn nhanh

| Muốn                               | Dùng                             | Không dùng                        |
| ---------------------------------- | -------------------------------- | --------------------------------- |
| Hành động chính của màn            | `Button` (mặc định `primary`)    | Hai nút `primary` trong một màn   |
| Chuyển trang mà trông như nút      | `Button to={P.xxx}`              | `onClick` gọi điều hướng          |
| Hỏi lại trước khi xoá              | `Dialog` có nút `danger`         | `confirm()` của trình duyệt       |
| Báo đã làm xong                    | `toast`                          | `Dialog`                          |
| Báo điều cần biết khi đang ở trang | `Notice`                         | `toast`, vì tự biến mất           |
| Chuyển giữa các phần nội dung      | `Tabs`                           | `Segmented`                       |
| Chọn một giá trị cho phần bên cạnh | `Segmented`                      | `Tabs`                            |
| Lọc danh sách                      | `Chip`                           | `Tabs`                            |
| Danh sách hành động của một dòng   | `Menu` với `isNonModal`          | Dãy nút nhỏ                       |
| Bảng nổi có nội dung riêng         | `PopoverPanel`                   | `Menu`, vì chỉ dành cho hành động |
| Giải thích một cài đặt             | `InfoTip`                        | Dòng chữ nhỏ dưới mỗi cài đặt     |
| Danh sách trống                    | `EmptyState` với hình `Ill*`     | Chữ "Không có dữ liệu"            |
| Đang tải                           | `SkelCards`, `SkelTable`, `Skel` | Vòng xoay cả trang                |
| Tải lỗi                            | `ErrorState`, hoặc `Gate` ở web  | `toast` lỗi rồi để trang trống    |

## Hành động

### Button

| Thuộc tính | Giá trị                                                                                                              |
| ---------- | -------------------------------------------------------------------------------------------------------------------- |
| `variant`  | `primary` (mặc định), `deep`, `danger` là nút nổi. `secondary`, `soft`, `danger-flat`, `quiet`, `ghost` là nút phẳng |
| `size`     | `sm`, `md` (mặc định), `lg`                                                                                          |
| `icon`     | Icon Lucide đứng trước chữ                                                                                           |
| `iconOnly` | Nút chỉ có icon, bắt buộc có `aria-label`                                                                            |
| `full`     | Trải hết bề ngang                                                                                                    |
| `to`       | Biến nút thành liên kết trong app                                                                                    |

- `danger` chỉ là nút xác nhận trong hộp thoại phá huỷ. Nút trên trang để mở hộp thoại đó là `danger-flat`.
- `soft` có `aria-pressed` khi là công tắc.
- `success` chỉ còn dùng ở màn chơi trò chơi. `dark`, `purple`, `info` là tên cũ, không dùng nữa.
- Cần class nút cho phần tử khác thì dùng `btnClass()`.

### Menu, MenuButton, MenuItem, MenuSeparator, SubMenu

`Menu` nhận `trigger` là một `MenuButton`. `MenuItem` nhận `onAction` hoặc `href`; mục xoá đặt `tone="danger"`. `SubMenu` để chọn một trong vài giá trị (ngôn ngữ, chủ đề).

## Nhập liệu

| Component     | Dùng cho                                  | Lưu ý                                                                |
| ------------- | ----------------------------------------- | -------------------------------------------------------------------- |
| `TextField`   | Một dòng: tên, email, mã, ngày giờ        | Luôn có `label`; `hint` là gợi ý, `error` là câu lỗi, thay chỗ gợi ý |
| `TextArea`    | Nhiều dòng                                | `counter` hiện số ký tự                                              |
| `SelectField` | Chọn một trong danh sách dài              | Từ 2 đến 4 lựa chọn ngắn thì dùng `Radio` hoặc `Segmented`           |
| `Radio`       | Chọn một, mỗi lựa chọn cần câu giải thích | `sub` là dòng giải thích; các nút cùng nhóm dùng chung `name`        |
| `Switch`      | Bật tắt có hiệu lực ngay                  | Chưa có hiệu lực tới khi bấm Lưu thì đừng dùng công tắc              |

Lỗi luôn có chữ và icon, không chỉ đổi màu viền. Lỗi theo trường từ API lấy bằng `fieldErrors()` của `@classail/web-core/api`.

## Khung chứa

| Component      | Dùng cho                                            | Lưu ý                                                                                                                                    |
| -------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `Card`         | Một khối nội dung độc lập                           | Danh sách dài dùng hàng (`.rows`, `.row`), không bọc mỗi dòng một thẻ                                                                    |
| `Stat`         | Một con số và nhãn                                  | Số lớn tự dùng Bricolage                                                                                                                 |
| `Tabs`         | Vài phần nội dung của một trang                     | Bắt buộc có `label` và nội dung ở `children`; `variant="line"` là kiểu gạch chân ở trang nhóm                                            |
| `Segmented`    | Chọn một trong 2 đến 4 giá trị                      | Là nhóm nút chọn một, không phải tab                                                                                                     |
| `Dialog`       | Xác nhận, form ngắn                                 | Dưới 768px tự mở từ đáy màn. Nút chính là nút cuối trong `actions`. `closeOnBackdrop` chỉ bật cho hộp chỉ để đọc. Form dài thêm `pinned` |
| `Drawer`       | Menu ☰ trên điện thoại                             | Đã gắn sẵn trong đầu trang                                                                                                               |
| `PopoverPanel` | Bảng nổi có nội dung riêng, như danh sách thông báo | Nội dung là hàm nhận `close`                                                                                                             |
| `InfoTip`      | Giải thích ngắn cạnh nhãn                           | Lỗi và điều bắt buộc phải biết thì hiện thẳng, không giấu ở đây                                                                          |

## Trạng thái và phản hồi

| Component         | Dùng cho                                               | Lưu ý                                                                                                |
| ----------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `StatusBadge`     | Vòng đời của quiz, phiên live, bài giao, lượt làm, lớp | Chọn theo `kind`; chữ và màu đã gắn sẵn, không tự viết chữ trạng thái                                |
| `Badge`           | Nhãn khác không thuộc vòng đời                         | Chọn `tone`                                                                                          |
| `Notice`          | Thông báo nằm trong trang                              | Cần `tone` và `title`                                                                                |
| `toast`           | Kết quả của thao tác vừa làm                           | Cùng động từ với nút: "Xuất bản" thành "Đã xuất bản"                                                 |
| `EmptyState`      | Danh sách trống                                        | Có hình, tiêu đề, một câu mời và một nút                                                             |
| `ErrorState`      | Không tải được                                         | Nói chuyện gì, làm gì tiếp; có `onRetry`. Không tìm thấy thì truyền `illustration={<IllNotFound />}` |
| `Skel*`           | Đang tải                                               | Hình khung gần giống nội dung sắp hiện                                                               |
| `OfflineBanner`   | Mất kết nối khi đang làm bài hay trong phòng live      | Đi kèm khoá nút gửi                                                                                  |
| `SaveIndicator`   | Tự lưu                                                 | Ba trạng thái: đã lưu, đang lưu, chưa lưu được                                                       |
| `ProgressBar`     | Tiến độ có số                                          | Có `label` cho trình đọc màn hình                                                                    |
| `SystemNoticeBar` | Thông báo của đội vận hành                             | Đã gắn sẵn trong khung trang                                                                         |

## Quiz và Phòng Live

| Component              | Dùng cho                                                   |
| ---------------------- | ---------------------------------------------------------- |
| `Choice`               | Một lựa chọn khi trả lời                                   |
| `HostChoice`           | Một lựa chọn trên màn chiếu                                |
| `Key`                  | Ô chữ cái A–D đứng riêng                                   |
| `QrCard`               | Mã QR vào phòng hay vào nhóm                               |
| `RankMark`             | Hạng, ba hạng đầu có màu vàng                              |
| `Avatar`, `AvatarFace` | Nhân vật của người tham gia live, không phải ảnh tài khoản |

Ảnh đại diện của tài khoản là `AccountAvatar` ở `apps/web/src/components`.

## Thương hiệu, hình và cài đặt

- `BrandLockup`, `BoatMark`, `Wordmark`: logo. `PaperBoat`: thuyền gấp trên dải sóng.
- `WaveBand`: dải sóng, chỉ dùng ở Trang chủ (`DESIGN.md` §2b).
- `Ill*`: 34 hình minh hoạ, hình nào cho trạng thái nào ở `DESIGN.md` §3d.
- `Ic`: bọc icon Lucide, mặc định ẩn với trình đọc màn hình. Icon đứng một mình thì nhãn đặt ở nút chứa nó.
- `RoleBadge`, `RoleDot`, `RoleAvatar`: vai trò trong tổ chức và khách live. Vai trò trong nhóm dùng `RoleChip` ở `apps/web/src/screens/groups`.
- `LanguageSwitch`, `ThemeSwitch`: chọn ngôn ngữ, chủ đề Sáng và Tối.
- `@classail/ui/turnstile`: CAPTCHA cho đăng nhập, đăng ký (`useCaptcha`).
- `AriaProvider`, `Toaster`: gắn một lần trong `Providers` của app.

## Khung trang của web

Ở `apps/web/src/shells`. Mỗi màn chọn đúng một khung.

| Khung          | Dùng cho                                                                 |
| -------------- | ------------------------------------------------------------------------ |
| `PageShell`    | Mọi trang của tài khoản thường: tiêu đề, trang cha, nút, chân trang dính |
| `PublicShell`  | Trang chung và trang lỗi                                                 |
| `LearnerShell` | Làm bài, lời mời, kích hoạt: không có điều hướng                         |
| `GuestShell`   | Người tham gia Phòng Live (Sân khấu)                                     |
| `HostShell`    | Màn chiếu (Sân khấu)                                                     |
| `OrgShell`     | Quản trị tổ chức, có thanh bên                                           |

Tải dữ liệu bằng `useApiQuery` (`@classail/web-core/query`), bọc nội dung bằng `Gate` (`apps/web/src/screens/teacher/Gate.tsx`): `Gate` tự hiện khung tải, lỗi kèm nút thử lại, hoặc nội dung.
