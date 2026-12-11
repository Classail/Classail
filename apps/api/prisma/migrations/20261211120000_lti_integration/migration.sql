-- Tích hợp LMS qua LTI 1.3 (F95, SCRUM-351, ADR-0013):
--   - feature_flags: công tắc tính năng quản trị nền tảng bật tắt trong apps/admin. Không có dòng nghĩa là tắt, nên
--     migration này không đổi hành vi của bản đang chạy (tích hợp LMS tắt tới khi quản trị bật).
--   - lti_platforms: mỗi LMS (Moodle, Canvas…) đăng ký Aquora; khoá riêng của Aquora không lưu ở đây.
--   - lti_user_links: người dùng LMS (platform, sub) đã ghép tài khoản; lti_resource_links: hoạt động LMS gắn bài giao
--     và cột điểm; lti_resource_link_members: người học nhận điểm; lti_sessions: state, vé, phiên chọn nội dung (tạm).
--
-- Rollback (làm tay, theo thứ tự):
--   DROP TABLE "lti_sessions"; DROP TABLE "lti_resource_link_members"; DROP TABLE "lti_resource_links";
--   DROP TABLE "lti_user_links"; DROP TABLE "lti_platforms"; DROP TABLE "feature_flags";
--   DROP TYPE "LtiSessionKind"; DROP TYPE "LtiVendor";
--   DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261211120000_lti_integration';
--   Cần triển khai lại API bản trước PR này cùng lúc.

-- CreateEnum
CREATE TYPE "LtiVendor" AS ENUM ('MOODLE', 'CANVAS', 'BLACKBOARD', 'BRIGHTSPACE', 'SCHOOLOGY', 'SAKAI', 'OTHER');

-- CreateEnum
CREATE TYPE "LtiSessionKind" AS ENUM ('STATE', 'TICKET', 'DEEP_LINK');

-- CreateTable
CREATE TABLE "feature_flags" (
    "key" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "updated_by_id" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feature_flags_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "lti_platforms" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "vendor" "LtiVendor" NOT NULL DEFAULT 'OTHER',
    "issuer" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "deployment_ids" TEXT[],
    "auth_url" TEXT NOT NULL,
    "token_url" TEXT NOT NULL,
    "jwks_url" TEXT NOT NULL,
    "email_domains" TEXT[],
    "org_id" UUID,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "last_launch_at" TIMESTAMPTZ(3),
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lti_platforms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lti_user_links" (
    "id" UUID NOT NULL,
    "platform_id" UUID NOT NULL,
    "sub" TEXT NOT NULL,
    "account_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lti_user_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lti_resource_links" (
    "id" UUID NOT NULL,
    "platform_id" UUID NOT NULL,
    "resource_link_id" TEXT NOT NULL,
    "assignment_id" UUID NOT NULL,
    "context_id" TEXT,
    "context_title" TEXT,
    "lineitem_url" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lti_resource_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lti_resource_link_members" (
    "link_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "sub" TEXT NOT NULL,
    "score_status" INTEGER,
    "score_sent_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lti_resource_link_members_pkey" PRIMARY KEY ("link_id","account_id")
);

-- CreateTable
CREATE TABLE "lti_sessions" (
    "id" TEXT NOT NULL,
    "kind" "LtiSessionKind" NOT NULL,
    "platform_id" UUID NOT NULL,
    "data" JSONB NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lti_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "lti_platforms_issuer_client_id_key" ON "lti_platforms"("issuer", "client_id");

-- CreateIndex
CREATE INDEX "lti_user_links_account_id_idx" ON "lti_user_links"("account_id");

-- CreateIndex
CREATE UNIQUE INDEX "lti_user_links_platform_id_sub_key" ON "lti_user_links"("platform_id", "sub");

-- CreateIndex
CREATE INDEX "lti_resource_links_assignment_id_idx" ON "lti_resource_links"("assignment_id");

-- CreateIndex
CREATE UNIQUE INDEX "lti_resource_links_platform_id_resource_link_id_key" ON "lti_resource_links"("platform_id", "resource_link_id");

-- CreateIndex
CREATE INDEX "lti_resource_link_members_account_id_idx" ON "lti_resource_link_members"("account_id");

-- CreateIndex
CREATE INDEX "lti_sessions_expires_at_idx" ON "lti_sessions"("expires_at");

-- AddForeignKey
ALTER TABLE "lti_platforms" ADD CONSTRAINT "lti_platforms_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lti_user_links" ADD CONSTRAINT "lti_user_links_platform_id_fkey" FOREIGN KEY ("platform_id") REFERENCES "lti_platforms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lti_user_links" ADD CONSTRAINT "lti_user_links_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lti_resource_links" ADD CONSTRAINT "lti_resource_links_platform_id_fkey" FOREIGN KEY ("platform_id") REFERENCES "lti_platforms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lti_resource_links" ADD CONSTRAINT "lti_resource_links_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lti_resource_link_members" ADD CONSTRAINT "lti_resource_link_members_link_id_fkey" FOREIGN KEY ("link_id") REFERENCES "lti_resource_links"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lti_resource_link_members" ADD CONSTRAINT "lti_resource_link_members_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lti_sessions" ADD CONSTRAINT "lti_sessions_platform_id_fkey" FOREIGN KEY ("platform_id") REFERENCES "lti_platforms"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Bảng mới chỉ API (Prisma) đọc ghi; chặn Data API của Supabase như các bảng khác. lti_sessions giữ vé đăng nhập.
ALTER TABLE "feature_flags" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lti_platforms" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lti_user_links" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lti_resource_links" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lti_resource_link_members" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lti_sessions" ENABLE ROW LEVEL SECURITY;
