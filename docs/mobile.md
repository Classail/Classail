# App giảng viên

App iOS và Android cho giảng viên chấm bài kiểm tra trên giấy (Epic E13). Từ 28/12/2026 mã nguồn ở repo riêng [Classail/classail-mobile](https://github.com/Classail/classail-mobile) ([ADR-0018](adr/0018-tach-repo-app-giang-vien.md)).

Từ 28/12/2026 giảng viên quét phiếu trắc nghiệm ngay trên web ([paper-exams.md](backend/paper-exams.md) mục 8). App tạm dừng ở mức hiện có, để dành cho các tính năng nâng cao sau này.

- Chạy trên máy, build, phát hành, cập nhật OTA, quét phiếu và cấu trúc mã nguồn: [hướng dẫn phát triển](https://github.com/Classail/classail-mobile/blob/main/docs/huong-dan-phat-trien.md) ở repo app.
- Cách dùng app: [hướng dẫn cho giảng viên](operations/huong-dan-app-giang-vien.md).
- API app gọi: [bài kiểm tra giấy](backend/paper-exams.md), [bài tự luận](backend/essay-exams.md).

## Đổi API mà app đang dùng

App chép `libs/shared/contracts` theo một commit, và bản đã cài trên máy giảng viên có thể cũ hơn API.

1. Chỉ thêm trường hoặc endpoint mới. Không xoá, đổi tên hay đổi nghĩa trường khi bản app đang phát hành còn dùng.
2. Merge thay đổi API và contracts ở repo này trước, chờ lên staging.
3. Ở repo app chạy `pnpm contracts:sync`, sửa app rồi mở PR riêng.

Repo app thử với contracts mới nhất mỗi sáng ngày làm việc. Lần chạy đó đỏ nghĩa là một thay đổi ở đây vừa làm hỏng app.
