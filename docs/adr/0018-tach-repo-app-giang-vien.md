# ADR-0018: App giảng viên ở repo riêng

- Ngày: 28/12/2026
- Trạng thái: **đã chốt** (chủ dự án chốt ngày 28/12/2026)
- Căn cứ: BRD v1.0 BR-16, NFR-13; thay phần "trong monorepo Nx" của [ADR-0006](0006-app-giang-vien-expo.md)

## Bối cảnh

App giảng viên bước vào giai đoạn làm sâu để phát hành ở v1.1. Khi còn ở `apps/mobile`:

- App chỉ dùng một gói nội bộ là `@classail/contracts`, không dùng `web-core` hay `ui`.
- App phát hành qua TestFlight, APK và OTA, khác nhịp với web và API.
- Monorepo dùng chung một phiên bản React. Web kéo React lên 19.3.1, còn React Native 0.85.3 yêu cầu đúng 19.2.3 và báo lỗi khi lệch.
- EAS Build cần hai script vá để chạy trong workspace.

## Quyết định

- Mã nguồn chuyển sang repo public `Classail/classail-mobile`, giữ lịch sử commit của `apps/mobile`. Repo đó dùng Expo và pnpm, không dùng Nx.
- Hợp đồng API vẫn có một nguồn là `libs/shared/contracts` ở repo này. Repo app chép thư mục đó vào `vendor/contracts`, ghim theo commit; CI của app báo lỗi khi bản chép bị sửa tay và thử với bản mới nhất mỗi sáng ngày làm việc.
- API, BRD, ADR, hướng dẫn cho giảng viên và dự án Jira `SCRUM` vẫn ở chỗ cũ, dùng chung.
- API không xoá, đổi tên hay đổi nghĩa trường khi bản app đang phát hành còn dùng.

## Hệ quả

- Phiên bản React, Expo và công cụ của app không còn phụ thuộc web. Repo này bỏ được Expo, React Native và `@nx/expo`.
- Thay đổi cần cả API lẫn app thành hai PR ở hai repo, merge API trước.
- CI của repo này không còn báo khi đổi contracts làm hỏng app. Lần chạy buổi sáng ở repo app phát hiện muộn nhất vào ngày làm việc kế tiếp.
- Ruleset, secret Jira và quy tắc cho agent phải giữ ở cả hai repo.

## Phương án đã cân nhắc

- **Giữ trong monorepo:** một PR sửa được cả API lẫn app, nhưng React của web và app vẫn phải đi chung.
- **Phát hành `@classail/contracts` lên npm:** có phiên bản rõ ràng, nhưng phải giữ thêm tài khoản, token và một bước phát hành cho gói chỉ có một nơi dùng.
- **Git submodule:** kéo cả monorepo vào repo app và dễ quên cập nhật.
