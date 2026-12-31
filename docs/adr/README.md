# Architecture Decision Records

Mỗi quyết định kỹ thuật có đánh đổi quan trọng được ghi một file `NNNN-tieu-de.md` trong thư mục này. ADR đã chấp nhận không sửa nội dung; khi đổi ý thì viết ADR mới và đánh dấu ADR cũ là _Bị thay thế bởi NNNN_.

## Danh sách

| ADR                                               | Quyết định                                                                       | Trạng thái | Trong code (30/12/2026)                                                      |
| ------------------------------------------------- | -------------------------------------------------------------------------------- | ---------- | ---------------------------------------------------------------------------- |
| [0001](0001-stack-do-an.md)                       | Stack đồ án: NestJS làm framework chính, Next.js, monorepo Nx                    | Đã chốt    | Đang chạy                                                                    |
| [0002](0002-kien-truc-backend.md)                 | Kiến trúc NestJS, Next.js và design pattern; Prisma, Supabase Auth               | Đã chốt    | Đang chạy, trừ TanStack Query ở mục 4 chưa làm                               |
| [0003](0003-realtime-live.md)                     | Realtime cho live: Socket.IO chỉ báo hiệu, dữ liệu lấy qua REST                  | Đã chốt    | Đang chạy; lịch đồng bộ ở mục 2 và 5 thay bằng 0016                          |
| [0004](0004-docs-site-github-pages.md)            | Site tài liệu Astro Starlight trên GitHub Pages                                  | Đã chốt    | Đang chạy                                                                    |
| [0005](0005-nhan-dang-phieu-o-api.md)             | Nhận dạng phiếu tô ở API bằng sharp và thuật toán TypeScript                     | Đề xuất    | Có trong `main`, ẩn sau cờ `PAPER_EXAMS`                                     |
| [0006](0006-app-giang-vien-expo.md)               | App giảng viên bằng Expo (React Native) trong monorepo Nx                        | Đề xuất    | App có, để yên từ 28/12; chỗ đặt code thay bằng 0018                         |
| [0007](0007-mo-hinh-ai-cham-tu-luan.md)           | Gợi ý điểm tự luận viết tay bằng Gemini                                          | Đề xuất    | Có trong `main`, AI đang tắt; chờ số đo trên bài thật                        |
| [0008](0008-redis-realtime.md)                    | Redis cho realtime, 1000 người cùng lúc, 120 người mỗi phòng                     | Đã chốt    | Đang chạy; chưa đo trên hạ tầng thật                                         |
| [0009](0009-admin-web-rieng.md)                   | Quản trị nền tảng tách thành frontend riêng `apps/admin`                         | Đề xuất    | Đang chạy ở staging và production                                            |
| [0010](0010-mo-hinh-ai-kiem-duyet-quiz.md)        | Mô hình AI kiểm duyệt quiz công khai, chọn nhà cung cấp bằng biến môi trường     | Đề xuất    | Có trong `main`, đang tắt; chờ đo Gemini                                     |
| [0011](0011-lop-hanh-vi-react-aria.md)            | Lớp hành vi component (bàn phím, focus, ARIA) bằng react-aria-components         | Đã chốt    | Đang chạy cho menu, tab, ngăn kéo, bảng nổi; Select, ComboBox, Table chưa có |
| [0012](0012-luu-tru-tep-r2-va-supabase.md)        | Hai kho tệp: Cloudflare R2 cho ảnh bìa quiz, Supabase Storage cho tệp nhỏ ít đọc | Đề xuất    | Đang chạy; chọn kho bằng biến `R2_*`                                         |
| [0013](0013-tich-hop-lms-lti.md)                  | Tích hợp LMS qua LTI 1.3, cấu hình và bật tắt trong trang quản trị               | Đề xuất    | Đang chạy; đã demo với Moodle trên staging                                   |
| [0014](0014-cloudflare-truoc-classail.md)         | Cloudflare trước Classail: DNS cho cả tên miền, proxy chỉ cho API                | Đề xuất    | Đang chạy; thêm proxy cho trang quản trị từ 28/12                            |
| [0015](0015-quyen-theo-goi-va-lms-tu-khai-bao.md) | Quyền theo gói cá nhân, LMS do người dùng tự khai báo                            | Đề xuất    | Đang chạy                                                                    |
| [0016](0016-tin-hieu-kem-trang-thai.md)           | Tín hiệu live kèm trạng thái công khai, REST vẫn là nguồn sự thật                | Đề xuất    | Đang chạy                                                                    |
| [0017](0017-nhom-vai-tro-va-pham-vi-hien-thi.md)  | Nhóm có vai trò riêng, Công khai và Riêng tư                                     | Đề xuất    | Web đã dựng; API vai trò Admin, xin vào, bảng tin chưa có                    |
| [0018](0018-tach-repo-app-giang-vien.md)          | App giảng viên ở repo riêng `Classail/classail-mobile`                           | Đã chốt    | Đã tách                                                                      |

Hai cột cuối trả lời hai câu khác nhau. **Trạng thái** là chủ dự án đã duyệt quyết định chưa; chỉ chủ dự án đổi cột này, và đổi cùng dòng "Trạng thái" trong ADR. **Trong code** là hệ thống đang làm theo tới đâu; ai đổi code thì cập nhật.

Chín ADR đang "Đề xuất" dù đã nằm trong `main` và được dùng: 0005, 0006, 0009, 0012, 0013, 0014, 0015, 0016, 0017. Chúng chờ chủ dự án xác nhận. 0007 và 0010 nên giữ "Đề xuất" tới khi có số đo.

## Mẫu

```md
# NNNN. Tiêu đề quyết định

- Trạng thái: Đề xuất | Chấp nhận | Bị thay thế bởi NNNN
- Ngày: DD/MM/YYYY

## Bối cảnh

Vấn đề cần quyết định và các ràng buộc.

## Quyết định

Chọn gì.

## Hệ quả

Được gì, mất gì, việc phải làm tiếp.

## Phương án đã cân nhắc

Các lựa chọn khác và vì sao không chọn.
```
