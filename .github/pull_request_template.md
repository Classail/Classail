<!--
Tiêu đề PR: <loại>(<phạm vi>): <mô tả> [SCRUM-xxx]
Ví dụ: fix(live): chặn đáp án sau mốc hết giờ khi nối lại [SCRUM-123]
Quy trình: docs/bug-workflow.md
-->

## Jira

SCRUM-

## Thay đổi

-

## Cách kiểm tra

-

## Checklist

- [ ] Tên nhánh và tiêu đề PR có key Jira
- [ ] Sửa lỗi: có test tái hiện lỗi (đỏ trước khi sửa, xanh sau khi sửa); lỗi thuần giao diện thì đã ghi cách kiểm tay ở trên
- [ ] Đã chạy `pnpm nx affected -t lint test typecheck build` và `pnpm nx format:check`
- [ ] Thêm hoặc xoá tệp trong `apps/api/src`: đã cập nhật `apps/api/structure.json`
- [ ] Không có token, mật khẩu hay khoá Supabase trong code, log hoặc mô tả PR
