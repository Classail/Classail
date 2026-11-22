-- Liên kết và quyền vào lại đã có trong migration khung F8; bổ sung bản chụp MSSV và trạng thái bỏ qua.
ALTER TABLE "live_participants"
  ADD COLUMN "linked_student_id" TEXT,
  ADD COLUMN "match_ignored" BOOLEAN NOT NULL DEFAULT false;

