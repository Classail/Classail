# App giảng viên (Expo)

App di động cho giảng viên chấm bài kiểm tra trên giấy (Epic E13). Stack và lý do: [ADR-0006](adr/0006-app-giang-vien-expo.md). Mã nguồn: `apps/mobile`, project Nx `@aquora/mobile`.

## 1. Chạy trên máy

1. Cài phụ thuộc ở gốc repo: `pnpm install`.
2. Tạo `apps/mobile/.env` từ `apps/mobile/.env.example`: địa chỉ API, Supabase URL và khoá công khai (`sb_publishable_…`, giống `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` của web). Không đưa khoá `sb_secret_…` vào app.
3. Chạy API: `pnpm nx serve api`.
4. Chạy Metro:

   ```bash
   pnpm nx start @aquora/mobile
   ```

5. Mở app:
   - **Xem nhanh giao diện:** bấm `w` để mở bản web (react-native-web). SecureStore không có trên web nên phiên lưu bằng localStorage; bản web không phát hành.
   - **Điện thoại thật:** cài bản dev build (mục 3) rồi quét QR của Metro. Điện thoại không gọi được `localhost` của máy tính: đặt `EXPO_PUBLIC_API_URL` bằng IP LAN, ví dụ `http://192.168.1.10:3333/api/v1`, và thêm địa chỉ đó vào `WEB_ORIGIN` của API nếu chạy bản web.
   - **Simulator iOS, emulator Android:** cần Xcode hoặc Android Studio; `pnpm nx run-ios @aquora/mobile`, `pnpm nx run-android @aquora/mobile`.

Không dùng Expo Go: app cần dev build vì F27 dùng camera native.

## 2. Kiểm tra trước khi đẩy code

```bash
pnpm nx run-many -t lint test typecheck -p @aquora/mobile
```

Đóng gói thử JS cho iOS và Android (không cần Xcode):

```bash
pnpm nx export @aquora/mobile -- --platform ios --platform android
```

## 3. Build bằng EAS

Cần tài khoản Expo (`npx eas-cli login`) và dự án EAS đã liên kết (`npx eas-cli init` trong `apps/mobile`, ghi `extra.eas.projectId` vào `app.json`). Biến `EXPO_PUBLIC_*` của từng môi trường đặt ở EAS (Project → Environment variables): môi trường `development` trỏ API dev, `preview` trỏ staging.

| Profile       | Dùng cho                                     | Lệnh                                                        |
| ------------- | -------------------------------------------- | ----------------------------------------------------------- |
| `development` | Dev build có dev client, cài máy của nhóm    | `pnpm nx eas-build @aquora/mobile -- --profile development` |
| `preview`     | Bản cài nội bộ cho giảng viên thử (APK, ipa) | `pnpm nx eas-build @aquora/mobile -- --profile preview`     |
| `production`  | Phát hành cửa hàng (F32)                     | `pnpm nx eas-build @aquora/mobile -- --profile production`  |

Target build của Expo tên là `eas-build` (không phải `build`) để `nx affected -t build` trong CI không gọi EAS.

## 4. Cấu trúc

```
apps/mobile/
  app.json, eas.json        cấu hình Expo và EAS (tên app, mã định danh vn.aquora.teacher)
  src/app/                  route của Expo Router: _layout, login, index (lớp của tôi), classes/[classId]
  src/lib/                  env, supabase (đăng nhập, SecureStore), api (gọi REST, lỗi RFC 9457), session, teacher
  src/components/ui.tsx     nút, ô nhập, thẻ, nhãn, trạng thái rỗng/tải/lỗi theo DESIGN.md v2.0
  src/theme.ts              token Đất sét
```

Quy tắc như web: mọi nghiệp vụ và kiểm tra quyền ở API; kiểu dữ liệu lấy từ `@aquora/contracts`; chữ hiển thị tiếng Việt; dữ liệu mẫu chỉ HCMUS.
