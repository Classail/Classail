<!--
Tiêu đề PR theo Conventional Commits, có key Jira: <loại>(<phạm vi>): <mô tả> [SCRUM-xxx]
Ví dụ: fix(live): chặn đáp án sau mốc hết giờ khi nối lại [SCRUM-123]
Quy ước: docs/git-workflow.md. Sửa lỗi: docs/bug-workflow.md.
-->

## Jira

SCRUM-

## Mục đích

<!-- PR này làm gì và vì sao? Link BRD/ADR liên quan. -->

## Thay đổi chính

-

## Cách kiểm tra

<!-- Lệnh đã chạy, kịch bản đã thử. -->

- [ ] `pnpm nx format:check`
- [ ] `pnpm nx affected -t lint test typecheck build`

## Checklist

- [ ] Tên nhánh và tiêu đề PR có key Jira; tiêu đề theo Conventional Commits
- [ ] Đạt Definition of Done (`docs/git-workflow.md` mục 6): đủ tiêu chí trên Jira, có test, tài liệu khớp code, mục "Cách kiểm tra" làm lại được
- [ ] Sửa lỗi: có test tái hiện lỗi (đỏ trước khi sửa, xanh sau khi sửa); lỗi thuần giao diện thì đã ghi cách kiểm tay ở trên
- [ ] Thêm hoặc xoá tệp trong `apps/api/src`: đã cập nhật `apps/api/structure.json`
- [ ] Có migration hoặc đổi RLS: thêm migration mới (không sửa migration đã áp) và ghi cách rollback
- [ ] Quyết định kỹ thuật lớn đã có ADR trong `docs/adr/`
- [ ] Không có `.env`, token, mật khẩu hay khoá Supabase trong code, log hoặc mô tả PR
