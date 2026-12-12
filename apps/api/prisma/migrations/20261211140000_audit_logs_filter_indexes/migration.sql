-- Chỉ mục cho bộ lọc nhật ký thao tác của quản trị nền tảng (GET /platform-admin/audit-logs, RB-69, NFR-07):
-- lọc theo tổ chức hay hành động kèm khoảng thời gian và xếp mới nhất trước. Trước đây chỉ có (at), (actor_id, at),
-- (target_id) nên lọc theo org_id hay action phải quét theo at.
--
-- Rollback (làm tay): DROP INDEX "audit_logs_org_id_at_idx"; DROP INDEX "audit_logs_action_at_idx";
--   rồi DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261211140000_audit_logs_filter_indexes';

-- CreateIndex
CREATE INDEX "audit_logs_org_id_at_idx" ON "audit_logs"("org_id", "at");

-- CreateIndex
CREATE INDEX "audit_logs_action_at_idx" ON "audit_logs"("action", "at");
