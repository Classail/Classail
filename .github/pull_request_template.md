<!--
Tiêu đề PR theo Conventional Commits, có key Jira: <loại>(<phạm vi>): <mô tả> [SCRUM-số]
Chỉ key trong tiêu đề quyết định task nào chuyển sang Testing khi merge. Mô tả và commit không ghi key
của task khác (CI chặn); cần nhắc thì ghi tên mô-đun hoặc số PR. Quy ước: docs/git-workflow.md mục 5.
-->

## Jira

<!-- Key của PR này, giống key trong tiêu đề. -->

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
