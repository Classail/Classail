-- RB-06 (SCRUM-15): hai phiên live chưa kết thúc không được trùng PIN. Trước đây chỉ service kiểm tra
-- (isPinInUse), nên hai yêu cầu tạo phiên đồng thời vẫn có thể lấy cùng một PIN. Phiên ENDED được dùng lại PIN.
-- Rollback: DROP INDEX "live_sessions_active_pin_key";

-- CreateIndex
CREATE UNIQUE INDEX "live_sessions_active_pin_key" ON "live_sessions"("pin") WHERE (status <> 'ENDED');
