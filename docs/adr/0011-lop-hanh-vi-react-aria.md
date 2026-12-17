# ADR-0011: Lớp hành vi component bằng react-aria-components

- Ngày: 09/12/2026
- Trạng thái: **chấp nhận** (chủ dự án chốt 09/12/2026 sau báo cáo soát AI-slop)
- Căn cứ: BRD v1.0 NFR-05 (điều khiển chính có nhãn, dùng được bằng bàn phím), NFR-16 (màn trình chiếu điều khiển hoàn toàn bằng bàn phím), RB-96 (giao diện tiếng Việt và tiếng Anh); `DESIGN.md` §3b, §11 (không dùng shadcn/ui làm lớp hình ảnh)
- Mã nguồn: `libs/shared/ui/src/Menu.tsx`, `libs/shared/ui/src/Layout.tsx` (`Tabs`, `Segmented`), `libs/shared/ui/src/AriaProvider.tsx`, `libs/shared/web-core/src/i18n/messages/a-aria.ts`
- Task Jira: SCRUM-328

## Bối cảnh

`@classail/ui` tự viết hành vi cho từng component:

- Menu tài khoản của web chỉ mở, đóng bằng chuột (không phím mũi tên, Esc không đóng); menu tài khoản của trang quản trị tự viết mũi tên lên, xuống, Esc; menu thao tác dòng ở trang Thành viên không đi được bằng bàn phím.
- `Tabs` có `role="tab"` nhưng không có phím mũi tên, Home, End, không nối với nội dung (`tabpanel`), mọi tab đều nằm trong thứ tự Tab.
- `Dialog` tự viết bẫy focus.

Các màn sắp tới cần thêm component khó viết đúng: chọn trong danh sách dài (Select, ComboBox), bảng có sắp xếp và chọn dòng, kéo thả sắp câu hỏi, chọn ngày cho hạn bài. Tự viết từng cái theo mẫu WAI-ARIA (bàn phím, focus, vai trò, thông báo cho trình đọc màn hình) tốn công và dễ sai.

Ràng buộc:

- Hình ảnh giữ CSS của Classail (`clay.css`, `tokens.css`); thư viện không được áp hình riêng.
- Giao diện tiếng Việt và tiếng Anh (RB-96); `check-i18n` chặn chữ viết cứng. Thư viện nào có chuỗi dựng sẵn (nhãn cho trình đọc màn hình, thông báo kéo thả, tên ngày tháng) thì chuỗi đó phải theo ngôn ngữ đang chọn.
- Bundle web không phình vô cớ.

## Quyết định

### 1. Dùng react-aria-components làm lớp hành vi của `@classail/ui`

- Thêm `react-aria-components` (Adobe, Apache-2.0) vào `package.json` gốc, ghim đúng phiên bản (1.22.1). Lên phiên bản thì chạy lại `pnpm nx test ui` (test kiểm cả chuỗi dựng sẵn, mục 3).
- Thư viện không kèm CSS. Mỗi component đặt class của Classail (`.tabs`, `.tab`, `.tab-active`, `.navitem`, `.menu-panel`…); trạng thái lấy qua render props (`isSelected`, `isOpen`) hoặc thuộc tính `data-*` của thư viện (`data-selected`, `data-focus-visible`, `data-disabled`). Viền focus vẫn là `:focus-visible` chung của `app.css`.
- Màn hình chỉ import từ `@classail/ui`, không import thẳng `react-aria-components` trong `apps/`: luật `@nx/enforce-module-boundaries` ở `eslint.config.mjs` gốc cấm dự án gắn thẻ `type:app` (web, trang quản trị, mobile) import `react-aria-components` và mọi đường dẫn con. Trong `@classail/ui` import theo đường dẫn con (`react-aria-components/Menu`, `react-aria-components/Tabs`) để bundle chỉ kéo component dùng tới.
- Thứ tự đưa vào: Menu và Tabs (SCRUM-328); sau đó Select, ComboBox, Dialog, Table; kéo thả và chọn ngày khi màn cần (sắp câu hỏi, hạn bài).

### 2. Component đã dựng (SCRUM-328)

| Component                                         | Hành vi                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Menu`, `MenuButton`, `MenuItem`, `MenuSeparator` | Mẫu menu của WAI-ARIA: Enter, Space, mũi tên xuống mở và đưa con trỏ vào mục đầu; mũi tên, Home, End chuyển mục (bỏ qua mục bị khoá); gõ chữ nhảy tới mục; Esc hay bấm ra ngoài thì đóng và trả con trỏ về nút mở. Menu lấy tên đọc từ nút mở. Dùng ở menu tài khoản (web, quản trị) và menu dòng ở Thành viên. |
| `SubMenu`                                         | Menu con chọn một (Ngôn ngữ, Giao diện ở trang quản trị): mũi tên phải hay Enter mở, mũi tên trái đóng; mục có `role="menuitemradio"`, `aria-checked`.                                                                                                                                                          |
| `Tabs`                                            | Mẫu tab của WAI-ARIA, chọn theo con trỏ: mũi tên trái, phải chuyển và chọn tab, Home, End; chỉ tab đang chọn nằm trong thứ tự Tab. Nội dung tab truyền làm `children`, vẽ trong `role="tabpanel"` nối với tab (`aria-controls`, `aria-labelledby`).                                                             |
| `Segmented`                                       | Chỗ trước đây mượn `Tabs` để chọn một giá trị cho ô khác (chia nhóm theo số nhóm hay số người, loại ô khi vẽ sơ đồ phòng): nhóm nút chọn một (`role="radiogroup"`), cùng hình ray pill.                                                                                                                         |

`Tabs` bắt buộc có nội dung: React Aria luôn gắn `aria-controls` của tab đang chọn vào `tabpanel`; không có `tabpanel` thì thuộc tính trỏ vào phần tử không tồn tại (axe `aria-valid-attr-value`). Vì vậy chỗ không có nội dung riêng chuyển sang `Segmented`.

Bảng nổi của menu gắn vào cuối `body` (portal), là bảng modal của React Aria (`role="dialog"` bao menu): không bị thanh bên cắt, tự lật lên khi dưới không đủ chỗ, khoá cuộn trang khi mở và ẩn phần còn lại khỏi trình đọc màn hình. Menu dòng trong bảng (menu "…" ở Thành viên) truyền `isNonModal`: không phủ lớp lên trang, không khoá cuộn, để bấm nút "…" của dòng khác vẫn ăn ngay; menu tài khoản giữ modal. Mọi bảng nổi dùng một hình `.menu-panel` (web, trang quản trị, menu dòng), không chỗ nào thay bằng `.card` hay style riêng.

### 3. Ngôn ngữ và chuỗi dựng sẵn

- `AriaProvider` (`@classail/ui`) gắn một lần trong `Providers` của web và trang quản trị. Nó bọc `I18nProvider` của React Aria với `localeTag()` của ngôn ngữ đang chọn (`vi-VN` hay `en-US`): ngày, số, hướng chữ của các component sau này theo đó.
- React Aria chưa có bộ chuỗi tiếng Việt; không cấp thì trình đọc màn hình đọc chữ tiếng Anh (ví dụ nút ẩn "Dismiss" cuối mỗi bảng nổi). Chuỗi dựng sẵn khai báo ở `@classail/web-core/i18n/messages/a-aria.ts` bằng `defineMessages(vi, en)` như mọi tệp chữ khác, mỗi nhóm ứng với một gói của React Aria, khoá giữ đúng tên khoá của thư viện. Tệp nằm ở `web-core` (cạnh `a-ui`), không ở `apps/web/src/lib/i18n`, vì web và trang quản trị dùng chung.
- `AriaProvider` đưa chuỗi cho React Aria qua bảng chuỗi toàn cục `window[Symbol.for('react-aria.i18n.strings')]`, cơ chế mà `LocalizedStringProvider` của thư viện dùng. React Aria đọc bảng một lần rồi giữ tham chiếu tới bảng của từng gói, nên khi đổi ngôn ngữ `AriaProvider` sửa giá trị tại chỗ trước khi component con vẽ lại. Câu có chỗ chèn (`{count}`) được bọc thành hàm gọi `formatMessage` của Classail.
- Khi đã có bảng toàn cục, component dùng gói chưa có trong bảng sẽ báo lỗi ngay khi vẽ (lỗi của React Aria "Strings for package … were not included"). Đây là chốt chặn có chủ đích: thêm component cần chuỗi (Select, Table, kéo thả, chọn ngày) thì thêm nhóm vào `a-aria.ts` và tên gói vào `ARIA_PACKAGES` của `AriaProvider`, kèm test vẽ component đó. Gói đang cấp: `@react-aria/overlays` (`dismiss`: nút ẩn "Đóng"), `@react-aria/menu` (`longPressMessage`).

## Hệ quả

- Được: hành vi bàn phím, focus, vai trò ARIA theo WAI-ARIA cho menu và tab ở web và trang quản trị; component sau (bảng, kéo thả, chọn ngày) dùng chung nền đã kiểm. Test đơn vị (`Menu.test.tsx`, `Tabs.test.tsx`) chạy được trong jsdom.
- Bundle tăng vì thư viện (số đo trước và sau ở mô tả PR của SCRUM-328). Chỉ import component dùng tới.
- Phụ thuộc thêm một thư viện lớn, bảng chuỗi toàn cục là API dành cho `LocalizedStringProvider` chứ không phải API thường dùng; ghim phiên bản và để test chuỗi dựng sẵn bắt thay đổi khi nâng.
- Bảng nổi nằm ngoài khung màn hình nên không thừa hưởng biến CSS đặt trên khung: dùng menu trong màn Sân khấu (`theme-stage`) thì truyền `className` có lớp theme cho bảng nổi.
- Hình ảnh giữ nguyên, trừ vài chỗ nhỏ: mục menu bị khoá có con trỏ `not-allowed` và không đổi nền khi rê; mục trong menu tài khoản khi thanh bên thu gọn không còn bị canh giữa (bảng nổi không còn nằm trong `.teacher-side`); menu con canh mục đầu thẳng hàng với mục đang mở; bảng nổi của menu tài khoản web và menu dòng ở Thành viên đổi sang `.menu-panel` (nền `surface-raised`, viền `border`, bóng mềm) thay cho `.card` và style chép tay; khi menu modal mở, React Aria phủ một lớp trong suốt nên phần ngoài menu (cả nút mở) không đổi nền khi rê (menu dòng `isNonModal` thì không).
- Việc tiếp: `Dialog` (thay bẫy focus tự viết trong `Layout.tsx`), Select, ComboBox, Table; sau đó kéo thả và chọn ngày.

## Phương án đã cân nhắc

- **@base-ui/react:** thiếu bảng, kéo thả, chọn ngày; vẫn phải tự viết phần khó nhất.
- **Radix UI, Headless UI:** có menu, tab, hộp thoại nhưng cũng không có bảng, kéo thả, chọn ngày.
- **shadcn/ui:** là lớp hình ảnh dựng trên Radix, trái `DESIGN.md` §11.
- **Tự viết tiếp:** mỗi component phải tự làm bàn phím, focus, ARIA và test; menu, tab hiện có đã cho thấy dễ thiếu (không phím mũi tên, không `tabpanel`).
