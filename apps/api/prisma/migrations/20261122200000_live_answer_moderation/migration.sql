-- F19: giảng viên duyệt câu trả lời mở trước khi trình chiếu.
ALTER TABLE "live_answers" ADD COLUMN "hidden_at" TIMESTAMPTZ(3);
