-- SCRUM-196: sơ đồ phòng thi, buổi thi, chỗ ngồi, điểm danh, vi phạm (BRD v1.0 RB-87 đến RB-92, DR-24 đến DR-26).


-- CreateEnum
CREATE TYPE "ExamSeatingStatus" AS ENUM ('OPEN', 'FINISHED');

-- CreateEnum
CREATE TYPE "ExamAttendance" AS ENUM ('PRESENT', 'ABSENT', 'LATE');

-- CreateEnum
CREATE TYPE "ExamIncidentAction" AS ENUM ('REMIND', 'RECORD', 'SUSPEND', 'OTHER');

-- CreateTable
CREATE TABLE "exam_rooms" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "layout" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exam_rooms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_seatings" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "paper_exam_id" UUID,
    "title" TEXT NOT NULL,
    "room_name" TEXT NOT NULL,
    "layout" JSONB NOT NULL,
    "starts_at" TIMESTAMPTZ(3),
    "duration_min" INTEGER,
    "seat_order" TEXT,
    "seat_spacing" TEXT,
    "version_conflicts" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT NOT NULL DEFAULT '',
    "status" "ExamSeatingStatus" NOT NULL DEFAULT 'OPEN',
    "finished_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exam_seatings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_participants" (
    "id" UUID NOT NULL,
    "seating_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "student_id" TEXT,
    "seat_index" INTEGER,
    "version_code" TEXT,
    "attendance" "ExamAttendance",
    "arrived_at" TIMESTAMPTZ(3),

    CONSTRAINT "exam_participants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_incidents" (
    "id" UUID NOT NULL,
    "seating_id" UUID NOT NULL,
    "account_id" UUID,
    "behavior" TEXT NOT NULL,
    "action" "ExamIncidentAction" NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "created_by" UUID NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exam_incidents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "exam_rooms_owner_id_idx" ON "exam_rooms"("owner_id");

-- CreateIndex
CREATE INDEX "exam_seatings_owner_id_created_at_idx" ON "exam_seatings"("owner_id", "created_at");

-- CreateIndex
CREATE INDEX "exam_seatings_class_id_idx" ON "exam_seatings"("class_id");

-- CreateIndex
CREATE INDEX "exam_seatings_paper_exam_id_idx" ON "exam_seatings"("paper_exam_id");

-- CreateIndex
CREATE UNIQUE INDEX "exam_participants_seating_id_account_id_key" ON "exam_participants"("seating_id", "account_id");

-- CreateIndex
CREATE UNIQUE INDEX "exam_participants_seating_id_seat_index_key" ON "exam_participants"("seating_id", "seat_index");

-- CreateIndex
CREATE INDEX "exam_incidents_seating_id_at_idx" ON "exam_incidents"("seating_id", "at");

-- AddForeignKey
ALTER TABLE "exam_rooms" ADD CONSTRAINT "exam_rooms_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_seatings" ADD CONSTRAINT "exam_seatings_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_seatings" ADD CONSTRAINT "exam_seatings_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_seatings" ADD CONSTRAINT "exam_seatings_paper_exam_id_fkey" FOREIGN KEY ("paper_exam_id") REFERENCES "paper_exams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_participants" ADD CONSTRAINT "exam_participants_seating_id_fkey" FOREIGN KEY ("seating_id") REFERENCES "exam_seatings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_participants" ADD CONSTRAINT "exam_participants_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_incidents" ADD CONSTRAINT "exam_incidents_seating_id_fkey" FOREIGN KEY ("seating_id") REFERENCES "exam_seatings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Bảng mới chỉ API (Prisma) đọc ghi; chặn Data API của Supabase như các bảng khác.
ALTER TABLE "exam_rooms" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "exam_seatings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "exam_participants" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "exam_incidents" ENABLE ROW LEVEL SECURITY;
