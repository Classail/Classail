# App giảng viên (Expo)

App di động cho giảng viên chấm bài kiểm tra trên giấy (Epic E13). Stack và lý do: [ADR-0006](adr/0006-app-giang-vien-expo.md). Mã nguồn: `apps/mobile`, project Nx `@classail/mobile`.

## 1. Chạy trên máy

1. Cài phụ thuộc ở gốc repo: `pnpm install`.
2. Tạo `apps/mobile/.env` từ `apps/mobile/.env.example`: địa chỉ API, Supabase URL và khoá công khai (`sb_publishable_…`, giống `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` của web). Không đưa khoá `sb_secret_…` vào app.
3. Chạy API: `pnpm nx serve api`.
4. Chạy Metro:

   ```bash
   pnpm nx start @classail/mobile
   ```

5. Mở app:
   - **Xem nhanh giao diện:** bấm `w` để mở bản web (react-native-web). SecureStore không có trên web nên phiên lưu bằng localStorage; `expo-file-system` cũng không có nên hàng đợi ảnh chỉ giữ trong bộ nhớ (đóng tab là mất) và không có bộ nhớ đệm khi mất mạng; bản web không phát hành.
   - **Điện thoại thật:** cài bản dev build (mục 3) rồi quét QR của Metro. Điện thoại không gọi được `localhost` của máy tính: đặt `EXPO_PUBLIC_API_URL` bằng IP LAN, ví dụ `http://192.168.1.10:3333/api/v1`, và thêm địa chỉ đó vào `WEB_ORIGIN` của API nếu chạy bản web.
   - **Simulator iOS, emulator Android:** cần Xcode hoặc Android Studio; `pnpm nx run-ios @classail/mobile`, `pnpm nx run-android @classail/mobile`.

Không dùng Expo Go: app cần dev build vì F27 dùng camera native.

## 2. Kiểm tra trước khi đẩy code

```bash
pnpm nx run-many -t lint test typecheck -p @classail/mobile
```

Đóng gói thử JS cho iOS và Android (không cần Xcode):

```bash
pnpm nx export @classail/mobile -- --platform ios --platform android
```

## 3. Build, phát hành thử và cập nhật (F32)

Căn cứ BRD v0.9: BR-16, NFR-13, RISK-12. Hướng dẫn cho giảng viên: [docs/operations/huong-dan-app-giang-vien.md](operations/huong-dan-app-giang-vien.md).

### 3.1. Tài khoản cần có

| Tài khoản               | Dùng cho                                                  | Chi phí                   | Ai giữ     |
| ----------------------- | --------------------------------------------------------- | ------------------------- | ---------- |
| Expo (expo.dev)         | EAS Build, EAS Update, biến môi trường của từng bản build | Miễn phí (giới hạn build) | Chủ dự án  |
| Apple Developer Program | TestFlight, cài trên iPhone của giảng viên pilot          | 99 USD mỗi năm            | [Cần chốt] |
| Google Play Console     | Kênh Internal testing (không bắt buộc: có thể gửi APK)    | 25 USD một lần            | [Cần chốt] |
| Sentry (sentry.io)      | Theo dõi crash của app                                    | Miễn phí (gói Developer)  | Chủ dự án  |

Chưa có tài khoản Apple thì pilot chỉ chạy trên Android (APK) hoặc iPhone đã đăng ký trong bản build `development`; ghi rủi ro vào RISK-12.

### 3.2. Lần đầu

1. `npx eas-cli login`, rồi trong `apps/mobile`: `npx eas-cli init` (ghi `extra.eas.projectId` vào `app.json`) và `npx eas-cli update:configure` (ghi `updates.url`). Commit hai thay đổi này.
2. Biến môi trường trên EAS (Project → Environment variables), mỗi môi trường `development`, `preview`, `production`:
   - `EXPO_PUBLIC_API_URL` (API staging cho `preview`), `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
   - `EXPO_PUBLIC_SENTRY_DSN`: DSN của project Sentry `classail-teacher` (khoá công khai).
   - Tải sourcemap lên Sentry để đọc được stack trace: `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` (bí mật, chọn "Secret"). Chưa có thì đặt `SENTRY_DISABLE_AUTO_UPLOAD=true` để build không lỗi.
3. Không đặt khoá `sb_secret_…`, `GEMINI_API_KEY` hay mật khẩu database vào app: mọi biến `EXPO_PUBLIC_*` đều nằm lộ trong tệp cài đặt.

### 3.3. Các bản build

| Profile       | Kênh cập nhật | Dùng cho                                                            | Lệnh                                                          |
| ------------- | ------------- | ------------------------------------------------------------------- | ------------------------------------------------------------- |
| `development` | `development` | Dev build có dev client, cài máy của nhóm                           | `pnpm nx eas-build @classail/mobile -- --profile development` |
| `preview`     | `preview`     | Android: tệp APK gửi link cho giảng viên pilot; iOS: máy đã đăng ký | `pnpm nx eas-build @classail/mobile -- --profile preview`     |
| `production`  | `production`  | TestFlight (iOS) và Internal testing (Android), sau đó cửa hàng     | `pnpm nx eas-build @classail/mobile -- --profile production`  |

- **TestFlight:** build `production` cho iOS rồi `npx eas-cli submit --platform ios --profile production` (lần đầu EAS hỏi tài khoản Apple và tạo app trên App Store Connect). Thêm email giảng viên vào nhóm thử nội bộ trên TestFlight.
- **Android:** gửi link APK của bản `preview` (giảng viên bật "Cài ứng dụng không rõ nguồn gốc"), hoặc `npx eas-cli submit --platform android --profile production` vào kênh Internal testing khi có Play Console.
- Phiên bản: `version` trong `app.json` (1.0.0); số build tự tăng trên EAS (`appVersionSource: remote`).

Target build của Expo tên là `eas-build` (không phải `build`) để `nx affected -t build` trong CI không gọi EAS.

### 3.4. Cập nhật OTA cho bản sửa nhỏ

App dùng `expo-updates` với `runtimeVersion` theo `version` của app. Sửa chỉ ở JavaScript (giao diện, chữ, logic) thì không cần build lại:

```bash
cd apps/mobile && npx eas-cli update --channel preview --environment preview --message "Sửa chữ màn quét"
```

- Lần mở app tiếp theo, app tải bản mới ở nền rồi hỏi "Khởi động lại" (`src/lib/use-ota-update.ts`); ảnh đang chờ gửi vẫn giữ trong hàng đợi.
- Đổi thư viện có mã native, quyền camera, `app.json` hay nâng Expo SDK: phải tăng `version` và build lại; bản cũ không nhận OTA của bản mới.
- Bản sửa lỗi: kênh `preview` trước, kiểm trên máy pilot, rồi `--channel production`. Quay lại bản trước: `npx eas-cli update:republish` chọn bản cũ.
- Cuối màn "Lớp của tôi" có dòng phiên bản (`1.0.0 · preview · bản cập nhật 3f2a9c1d`); giảng viên báo lỗi thì chụp dòng này.

### 3.5. Theo dõi crash

Sentry (`@sentry/react-native`) bật khi bản build có `EXPO_PUBLIC_SENTRY_DSN`, không bật khi chạy dev (`src/lib/monitoring.ts`). Môi trường trên Sentry là kênh cập nhật, `dist` là mã bản OTA.

Dữ liệu gửi đi chỉ là thông tin kỹ thuật (RB-53, RB-80): tắt PII mặc định, không chụp màn hình, không replay; mọi sự kiện và breadcrumb đi qua `src/lib/scrub.ts`, bỏ user, request, extra, thay email, mã UUID, dãy số từ 6 chữ số (MSSV), token, bỏ truy vấn URL (URL ký của ảnh) và tên tệp ảnh. Có test ở `scrub.spec.ts`. Thêm chỗ ghi lỗi mới thì không đưa họ tên, MSSV hay nội dung bài vào message.

Trước buổi pilot: mở Sentry → Alerts, tạo cảnh báo email khi có crash mới ở môi trường `preview` hoặc `production`.

### 3.6. Danh sách trước buổi pilot

- [ ] Staging chạy bản API mới nhất, migration đã áp; tài khoản giảng viên pilot (`@hcmus.edu.vn`) có lớp và bài kiểm tra.
- [ ] Bản build cài được trên máy của 2 giảng viên pilot (một iPhone qua TestFlight hoặc máy đăng ký, một Android qua APK), đăng nhập được.
- [ ] Quét thử 5 phiếu in thật trên mạng trường; tắt Wi-Fi giữa chừng rồi bật lại, không mất phiếu.
- [ ] Sentry nhận được một lỗi thử (bản `preview`) và không có MSSV, họ tên trong sự kiện.
- [ ] Nếu buổi pilot chấm tự luận có AI: dự án Google Cloud của `GEMINI_API_KEY` đã bật Cloud Billing (gói Paid Services, Google không dùng dữ liệu để cải thiện mô hình; ADR-0007, RB-80). Ngày 22/11/2026 chưa bật: không dùng AI với bài thật.
- [ ] Gửi giảng viên hướng dẫn ở `docs/operations/huong-dan-app-giang-vien.md` và số liên hệ hỗ trợ trong buổi.

## 4. Quét phiếu trắc nghiệm (F27)

Luồng: Lớp của tôi → lớp → bài kiểm tra giấy (đang nhận phiếu) → **Quét phiếu**. Căn cứ: BRD v0.9 RB-71 đến RB-74, NFR-13.

- **Chụp:** camera sau, khung A4 có bốn góc để đặt bốn mốc đen của phiếu. Bật "Tự chụp" thì app chụp khi máy đứng yên khoảng 0,7 giây (đọc gia tốc kế), và chỉ chụp tiếp khi đã thấy máy di chuyển sang phiếu khác. Nút chụp tay luôn dùng được.
- **Hàng đợi** (`src/scan/queue.ts`): chụp xong ảnh chuyển vào `Documents/scan-queue/` của app, danh sách lưu ở `queue.json` trước khi tải lên, nên tắt app không mất ảnh. Có mạng thì gửi lần lượt; mất mạng thì giữ, thử lại sau 2, 5, 15, 30 rồi 60 giây, và chạy lại ngay khi có mạng hoặc mở lại app. Tải lên xong thì xoá ảnh; ảnh quá 7 ngày chưa gửi được thì xoá. Màn "Lớp của tôi" và màn bài báo trước khi còn dưới 24 giờ, báo khi ảnh đã bị xoá, và liệt kê ảnh máy chủ từ chối kèm lý do (`src/components/queue-notices.tsx`).
- **Theo tài khoản:** mỗi ảnh ghi tài khoản đã chụp; app chỉ gửi ảnh của tài khoản đang đăng nhập (máy dùng chung không gửi nhầm, không bị xoá vì `NOT_OWNER`). Đăng xuất khi còn ảnh chờ thì app hỏi lại; ảnh được giữ và gửi khi chủ của nó đăng nhập lại.
- **Mất mạng khi mở app** (`src/lib/offline.ts`, `local-cache.ts`): `/me` lỗi mạng mà đã từng đăng nhập thì dùng hồ sơ lưu trong Keychain/Keystore, có mạng lại thì tự nạp lại; chỉ đăng xuất khi máy chủ trả 401 hoặc tài khoản không còn là giảng viên. Danh sách lớp, bài và đề được lưu trên máy để mở màn quét khi mất mạng; phiếu, bài làm, MSSV, họ tên sinh viên không lưu. Đăng xuất thì xoá hết bộ nhớ đệm.
- **Đếm phiếu:** màn bài và hàng chờ tải đủ mọi trang phiếu (bài hơn 100 phiếu vẫn đếm đúng số chờ xem lại và số sinh viên chưa có phiếu).
- **Không trùng phiếu:** mỗi ảnh có `clientUploadId` sinh lúc chụp; máy chủ gặp lại mã này thì trả phiếu đã có (`docs/backend/paper-exams.md` mục 4).
- **Ảnh không đọc được mốc góc** (`PAPER_SHEET_UNREADABLE`) hay bài không còn nhận phiếu: bỏ ảnh, báo giảng viên chụp lại; không thử lại.
- **Kết quả:** thẻ dưới màn quét hiện phiếu vừa chấm (MSSV, tên, mã đề, điểm thang 10) hoặc lý do chờ xem lại. Màn bài có danh sách phiếu, số sinh viên chưa có phiếu và hàng chờ xem lại; mở phiếu để xem ảnh, sửa MSSV, mã đề, ô tô rồi xác nhận hoặc loại.

Giới hạn hiện tại: tự chụp dựa vào việc máy đứng yên, chưa tự nhận ra bốn mốc góc ngay trên máy; ảnh thiếu mốc góc bị máy chủ từ chối trong vài giây và app báo chụp lại. Nhận mốc góc trên máy cần VisionCamera và frame processor (ADR-0006). RB-72 ghi "tự chụp khi thấy đủ bốn mốc góc và ảnh đủ nét": chủ dự án cần chốt v1.0 chấp nhận cách tự chụp hiện tại (ghi vào BRD) hay làm nhận mốc góc.

## 5. Chụp và duyệt bài tự luận (F30)

Luồng: Lớp của tôi → lớp → **Bài tự luận của lớp** → bài (đang nhận bài). Căn cứ: BRD v0.9 RB-76 đến RB-82, AC-27; API ở `docs/backend/essay-exams.md` mục 3c.

- **Quét các trang bài làm:** mở trình quét tài liệu của hệ điều hành qua thư viện `react-native-document-scanner-plugin` (VisionKit trên iOS, ML Kit trên Android): tự tìm mép giấy, nắn thẳng, chụp nhiều trang liền rồi trả ảnh từng trang. Mỗi trang vào hàng đợi như phiếu trắc nghiệm (loại `essay`, cùng `clientUploadId`, cùng thử lại khi mất mạng) và gửi tới `POST /essay-exams/{id}/pages`; máy chủ đọc QR hoặc MSSV và gom trang theo sinh viên.
- Thư viện cần module gốc nên **chỉ có trong bản build** (`development`, `preview`, `production` của EAS hoặc `expo run`), không có trong Expo Go hay bản web. Khi không có, app ẩn nút quét và dùng **Chụp bằng camera** (màn quét của F27 với `kind=essay`, chụp từng trang).
- **Bài làm:** danh sách theo MSSV với trạng thái (thiếu trang, AI đang gợi ý, chờ duyệt, đã duyệt) và điểm thang 10. Mở một bài để xem ảnh câu trả lời, chữ AI chép, điểm AI gợi ý và độ tin cậy; sửa điểm từng tiêu chí (nhập `1,5` hay `1.5` đều được), nhận xét, rồi **Duyệt bài này**; app mở bài chờ duyệt tiếp theo.
- **Trang chờ xử lý:** trang không đọc được QR, MSSV hay của bài khác; nhập MSSV và số trang để gom vào bài làm, hoặc bỏ trang.
- **Duyệt bài chắc chắn** (mọi câu có gợi ý AI trên ngưỡng 0,7) và **Công bố điểm** có trên app như trên web; công bố bị chặn khi còn bài chưa duyệt hay trang chờ.

Cần đo ở F31: trình quét tài liệu cắt sát mép giấy và có thể lọc màu; bốn mốc góc nằm trong lề nên vẫn còn trên ảnh, nhưng cần kiểm tra tỷ lệ đọc được trên bộ ảnh thật.

## 6. Cấu trúc

```
apps/mobile/
  app.json, eas.json        cấu hình Expo và EAS (tên app, mã định danh vn.classail.teacher)
  src/app/                  route của Expo Router: _layout, login, index (lớp của tôi), classes/[classId],
                            exams/[examId] (bài, scan, review), sheets/[sheetId], class-essays/[classId],
                            essays/[examId] (bài tự luận, pages), essay-scripts/[scriptId]
  src/scan/                 hàng đợi ảnh, lưu tệp, tải lên, tự chụp khi máy đứng yên, trình quét tài liệu, nhãn
  src/lib/                  env, supabase (đăng nhập, SecureStore), api (gọi REST, lỗi RFC 9457), session, teacher,
                            monitoring và scrub (Sentry), use-ota-update (EAS Update), app-info (dòng phiên bản)
  src/components/ui.tsx     nút, ô nhập, thẻ, nhãn, trạng thái rỗng/tải/lỗi theo DESIGN.md v2.0
  src/theme.ts              token Đất sét
```

Quy tắc như web: mọi nghiệp vụ và kiểm tra quyền ở API; kiểu dữ liệu lấy từ `@classail/contracts`; chữ hiển thị tiếng Việt; dữ liệu mẫu chỉ HCMUS.
