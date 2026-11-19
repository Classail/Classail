ALTER TABLE "classes" ADD COLUMN "live_form" JSONB;
ALTER TABLE "live_sessions" ADD COLUMN "join_form" JSONB;
ALTER TABLE "live_participants" ADD COLUMN "form_answers" JSONB;
ALTER TABLE "live_participants" ADD COLUMN "identifier_value" TEXT;
CREATE UNIQUE INDEX "live_participants_session_id_identifier_value_key" ON "live_participants"("session_id", "identifier_value");
