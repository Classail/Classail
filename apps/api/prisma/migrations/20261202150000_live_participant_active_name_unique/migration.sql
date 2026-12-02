-- RB-40: tên trùng trong phòng được đánh số "(2)", "(3)" theo người đang ở trong phòng. Trước đây unique
-- (session_id, name) tính cả người đã bị loại (kicked_at khác null), nên người sau đặt cùng tên vẫn bị đánh số dù
-- phòng không còn ai tên đó. Người bị loại vẫn giữ dòng và tên trong lịch sử (RB-41), chỉ không giữ chỗ tên nữa.
--
-- Rollback (lỗi nếu đã có hai dòng cùng tên, một dòng bị loại; đổi tên dòng bị loại trước khi chạy):
--   DROP INDEX "live_participants_active_name_key";
--   CREATE UNIQUE INDEX "live_participants_session_id_name_key" ON "live_participants"("session_id", "name");

-- DropIndex
DROP INDEX "live_participants_session_id_name_key";

-- CreateIndex
CREATE UNIQUE INDEX "live_participants_active_name_key" ON "live_participants"("session_id", "name") WHERE (kicked_at IS NULL);
