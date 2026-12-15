-- RB-41, RB-58: người bị loại khi phòng còn CHỜ vào lại được bằng MSSV của mình và tên khác; sau phiên giảng viên
-- cũng ghép tay lại được sinh viên đó nếu họ vào bằng MSSV khác. Trước đây unique (session_id, identifier_value)
-- và (session_id, linked_account_id) tính cả dòng đã bị loại (kicked_at khác null), nên dòng bị loại vẫn giữ chỗ
-- MSSV và linked_account_id. Người bị loại vẫn giữ dòng trong lịch sử (RB-41), chỉ không giữ chỗ nữa — giống
-- live_participants_active_name_key.
--
-- Rollback (lỗi nếu đã có hai dòng cùng MSSV hoặc cùng linked_account_id, một dòng bị loại; xoá/đổi dòng bị loại trước khi chạy):
--   DROP INDEX "live_participants_active_identifier_key";
--   DROP INDEX "live_participants_active_linked_account_key";
--   CREATE UNIQUE INDEX "live_participants_session_id_identifier_value_key" ON "live_participants"("session_id", "identifier_value");
--   CREATE UNIQUE INDEX "live_participants_session_id_linked_account_id_key" ON "live_participants"("session_id", "linked_account_id");

-- DropIndex
DROP INDEX "live_participants_session_id_identifier_value_key";

-- DropIndex
DROP INDEX "live_participants_session_id_linked_account_id_key";

-- CreateIndex
CREATE UNIQUE INDEX "live_participants_active_identifier_key" ON "live_participants"("session_id", "identifier_value") WHERE (kicked_at IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "live_participants_active_linked_account_key" ON "live_participants"("session_id", "linked_account_id") WHERE (kicked_at IS NULL);
