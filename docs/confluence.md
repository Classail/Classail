# Bản đọc tài liệu trên Confluence

Tài liệu nằm trong repo (`docs/`, `apps/api/prisma/schema.prisma`) và được review cùng code trong PR. Để người không quen GitHub đọc dễ hơn, workflow `Confluence` chép một bản sang Confluence của nhóm, dưới trang **Tài liệu Classail (bản đọc từ repo)** trong space "Dồ án tốt nghiệp" (MO).

## 1. Nguyên tắc

- **Repo là nguồn duy nhất.** Muốn sửa nội dung thì mở PR sửa file trong repo. Sau khi merge vào `main`, workflow ghi đè trang tương ứng trên Confluence; chỉnh tay ở Confluence sẽ mất ở lần đồng bộ sau.
- Đồng bộ một chiều: không có gì chạy ngược từ Confluence về repo. Bình luận trên Confluence thì vẫn giữ, dùng để góp ý rồi sửa ở repo.
- Đầu mỗi trang có khung "Bản để đọc, sửa ở repo" ghi file nguồn và commit sửa lần cuối.
- Không đổi tiêu đề hay chuyển chỗ các trang trong cây này trên Confluence: script tìm trang theo tiêu đề và chỉ ghi vào trang nằm dưới trang gốc.

## 2. Những gì được đồng bộ

- Danh sách trang nằm ở mảng `TREE` trong `apps/docs/scripts/sync-confluence.mjs`: onboarding, quy trình làm việc, BRD hiện hành, kiến trúc và ADR, backend, kiểm thử, vận hành.
- **Mô hình dữ liệu (schema.prisma)**: sinh từ `schema.prisma`, gồm bảng tổng quan khoá ngoại, cột của từng bảng (kiểu, ràng buộc, ghi chú `///`) và enum.
- **Sơ đồ quan hệ dữ liệu** là whiteboard vẽ tay, workflow không cập nhật được. Khi `schema.prisma` đổi, workflow in cảnh báo; người đổi schema nhờ agent có Atlassian MCP vẽ lại theo bố cục cũ và sửa mã commit ở tiêu đề phụ của sơ đồ.
- Link giữa các file đã đồng bộ trỏ sang trang Confluence tương ứng; link tới file khác trỏ về GitHub. Sơ đồ Mermaid hiện dưới dạng mã nguồn (xem bản vẽ trên site tài liệu).

## 3. Workflow

`.github/workflows/confluence.yml`:

- **PR** sửa `docs/`, `schema.prisma` hoặc script: chỉ sinh trang để kiểm tra (`--dry-run`) và quét secret, không gọi Confluence.
- **Merge vào `main`** (cùng các đường dẫn trên) hoặc chạy tay (**Actions → Confluence → Run workflow**): sinh trang, quét secret, rồi tạo hoặc cập nhật trang. Trang có nội dung không đổi thì bỏ qua, nên lịch sử phiên bản trên Confluence chỉ tăng khi tài liệu thật sự đổi.

Cấu hình một lần (chủ dự án):

1. Đăng nhập Atlassian bằng tài khoản có quyền sửa space MO, vào **Account settings → Security → API tokens → Create API token** (loại thường, không chọn "with scopes"). Đặt hạn dùng hết đợt đồ án.
2. Trên GitHub: **Settings → Secrets and variables → Actions → New repository secret**, tạo `CONFLUENCE_EMAIL` (email tài khoản đó) và `CONFLUENCE_API_TOKEN` (token vừa tạo).
3. Chạy tay workflow một lần để đẩy toàn bộ cây trang.

Chưa có hai secret thì workflow vẫn xanh và chỉ in ghi chú. Mỗi bản sửa trên Confluence hiện tên chủ token là người sửa.

## 4. Thêm hoặc bỏ một trang

1. Sửa mảng `TREE` trong `apps/docs/scripts/sync-confluence.mjs`. Không ghi `title` thì tiêu đề lấy từ dòng `# ` đầu tiên của file.
2. Xem trước: `pnpm nx run @classail/docs:confluence -- --dry-run`, kết quả ở `apps/docs/dist/confluence/` (mỗi trang một tệp HTML, danh sách ở `pages.json`).
3. Mở PR. Sau khi merge, trang mới được tạo. Trang bỏ khỏi `TREE` hoặc đổi tiêu đề không bị xoá tự động: xoá tay trên Confluence.

Nội dung đẩy lên Confluence cũng được quét secret như site tài liệu: vẫn áp dụng quy tắc không ghi secret, mật khẩu hay dữ liệu thật vào `docs/`.

## 5. Giới hạn gói Free của Confluence

- Tối đa 10 người dùng; giảng viên muốn đọc cũng cần một tài khoản trong site.
- Không phân quyền space hay trang: ai đăng nhập cũng sửa được mọi trang, nên quy tắc "sửa ở repo" chỉ dựa vào khung nhắc ở đầu trang và workflow ghi đè.
- Không có truy cập ẩn danh: muốn chia sẻ ra ngoài thì dùng site tài liệu công khai (ADR-0004).
- 2 GB tệp đính kèm, không giới hạn số trang.
