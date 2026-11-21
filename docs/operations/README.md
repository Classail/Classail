# Vận hành

Tài liệu dựng, triển khai và vận hành Aquora cho staging và pilot (SCRUM-57; BRD NFR-06 đến NFR-08, AC-10, mục 13.1). Site tài liệu công khai: không ghi secret, chuỗi kết nối hay dữ liệu thật vào đây.

| Tệp                                                        | Nội dung                                                                                                             |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| [runbook.md](runbook.md)                                   | Dựng môi trường, kiểm tra trước buổi dùng, xem log, xử lý sự cố thường gặp, nhật ký thao tác, danh sách trước pilot. |
| [data-policy.md](data-policy.md)                           | Chính sách dữ liệu cho pilot (bản nháp, chờ chủ sản phẩm duyệt): dữ liệu thu thập, lưu giữ, xoá, truy cập hỗ trợ.    |
| [email.md](email.md)                                       | SMTP cho API và Supabase Auth, mẫu email tiếng Việt, cách thử gửi 50 email kích hoạt.                                |
| [huong-dan-app-giang-vien.md](huong-dan-app-giang-vien.md) | Hướng dẫn giảng viên dùng app: cài, quét phiếu, hàng chờ, chụp và duyệt tự luận, công bố, xử lý sự cố.               |

Tài liệu liên quan:

- Dựng môi trường phát triển: [docs/onboarding.md](../onboarding.md) mục 3, [docs/docker.md](../docker.md), [docs/backend/supabase.md](../backend/supabase.md).
- Staging và deploy tự động: `docs/staging.md`, viết cùng lúc dựng staging (SCRUM-17, Sprint 1); tới lúc đó tệp này chưa có trên `main`.
- Kiểm thử e2e và biên bản thủ công: [docs/testing/e2e.md](../testing/e2e.md), [docs/testing/network-and-clock.md](../testing/network-and-clock.md).
- Ghi và sửa lỗi: [docs/bug-workflow.md](../bug-workflow.md).
- Build, phát hành thử, cập nhật OTA và theo dõi crash của app giảng viên: [docs/mobile.md](../mobile.md) mục 3.
