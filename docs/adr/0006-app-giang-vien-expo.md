# ADR-0006: App giảng viên bằng Expo (React Native) trong monorepo Nx

- Ngày: 21/11/2026
- Trạng thái: phần đặt app trong monorepo Nx **bị thay thế bởi [ADR-0018](0018-tach-repo-app-giang-vien.md)** (28/12/2026), các quyết định khác còn hiệu lực; **đề xuất** (chủ dự án chốt stack Expo ngày 21/11/2026; chờ duyệt cùng PR khung app)
- Căn cứ: ADR-0001, ADR-0002, ADR-0005; Epic E13 (app giảng viên chấm bài giấy), BRD v0.7 BR-13, RB-47 đến RB-53
- Mã nguồn: `apps/mobile`; tài liệu chạy và build: `docs/mobile.md`
- Task Jira: SCRUM-161

## Bối cảnh

Giảng viên cần chụp phiếu trả lời hàng loạt ngay trong phòng thi, kể cả khi mạng yếu, rồi xem điểm và xử lý phiếu chưa chắc chắn. Trình duyệt trên điện thoại chụp được ảnh nhưng không chụp liên tục, không tự chụp khi thấy đủ bốn mốc góc, không giữ hàng đợi ảnh khi tắt app. Ràng buộc:

- Nhóm viết TypeScript và React (web Next.js); không ai rành Swift, Kotlin hay Dart.
- Nhận dạng và chấm chạy ở API (ADR-0005); app chỉ chụp, xếp hàng tải lên và duyệt.
- Kiểu request, response, mã lỗi phải dùng chung với web qua `@classail/contracts`.
- Cần iOS và Android; nhóm không có máy Mac build iOS thường xuyên.

## Các phương án

| Phương án                        | Ưu                                                                                                                             | Nhược                                                                                          |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| Native (Swift và Kotlin)         | Camera và hiệu năng tốt nhất                                                                                                   | Hai mã nguồn, hai ngôn ngữ mới; không dùng lại contracts                                       |
| Flutter                          | Một mã nguồn, giao diện mượt                                                                                                   | Dart mới với nhóm; phải viết lại kiểu dữ liệu, không nằm trong Nx                              |
| Web app (PWA)                    | Không phải cài                                                                                                                 | Không chụp liên tục, không xử lý khung hình, iOS hạn chế lưu trữ nền                           |
| **Expo (React Native) trong Nx** | TypeScript và React như web; import thẳng `@classail/contracts`; EAS build iOS trên máy chủ Expo, cập nhật OTA cho bản sửa nhỏ | Camera nâng cao cần thư viện native (VisionCamera) nên phải dùng dev build, không dùng Expo Go |

## Quyết định

- `apps/mobile` là app Expo SDK 56 (React Native 0.85, New Architecture) tạo bằng `@nx/expo`, điều hướng bằng **Expo Router** (route theo tệp ở `src/app`).
- Đăng nhập Supabase Auth như web; phiên lưu bằng **expo-secure-store** (Keychain, Keystore), chia nhỏ giá trị vì giới hạn kích thước của SecureStore. Supabase ở app chỉ dùng cho đăng nhập, mọi dữ liệu qua API NestJS (AGENTS.md).
- Chỉ tài khoản có vai trò Giảng viên trong tổ chức dùng được app (RB-46); tài khoản quản trị tổ chức không dùng (RB-43).
- Cấu hình theo môi trường bằng biến `EXPO_PUBLIC_*` (API, Supabase URL, khoá công khai); không có khoá secret trong app.
- Build bằng **EAS Build**: `development` (dev build có dev client), `preview` (cài nội bộ: APK, TestFlight), `production`. Target Nx đổi tên thành `eas-build` để `nx affected -t build` trong CI không gọi EAS.
- Dùng **dev build**, không dùng Expo Go, vì F27 cần `react-native-vision-camera` và xử lý khung hình để tự chụp khi thấy đủ mốc góc.
- Giao diện theo DESIGN.md v2.0 (Đất sét cho khu làm việc). Bản web của app (react-native-web) chỉ để xem trước giao diện khi phát triển, không phát hành.
- Khi nào viết mô-đun native riêng: chỉ khi thư viện cộng đồng không đáp ứng (ví dụ cần phát hiện mốc góc trên khung hình nhanh hơn VisionCamera frame processor); khi đó viết Expo Module trong `apps/mobile/modules`, không tách dự án native.

## Hệ quả

- Thêm phụ thuộc Expo và React Native vào `package.json` gốc (single version policy của Nx) và `apps/mobile/package.json` (EAS build đọc tệp này).
- CI chạy lint, typecheck, test của `@classail/mobile` qua `nx affected`; build EAS chạy tay hoặc bằng workflow riêng khi có tài khoản Expo.
- Cần tài khoản Expo (EAS) cho build; tài khoản Apple Developer và Google Play Console cho phát hành thử ([Cần chốt] ở F32).
- Mã định danh app tạm là `vn.classail.teacher`; đổi trước lần phát hành đầu tiên nếu nhóm chọn tên miền khác.
