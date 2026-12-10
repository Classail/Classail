CREATE TYPE "AccountKind" AS ENUM ('REGULAR', 'ORG_ADMIN');

ALTER TABLE "accounts"
ADD COLUMN "kind" "AccountKind" NOT NULL DEFAULT 'REGULAR';

ALTER TABLE "org_members"
ADD COLUMN "removed_at" TIMESTAMPTZ(3);

UPDATE "accounts" AS account
SET "kind" = 'ORG_ADMIN'
WHERE EXISTS (
  SELECT 1
  FROM "org_members" AS member
  WHERE member."account_id" = account."id"
    AND member."removed_at" IS NULL
    AND member."status" = 'JOINED'
    AND member."role" = 'ADMIN'
)
AND NOT EXISTS (
  SELECT 1
  FROM "org_members" AS member
  WHERE member."account_id" = account."id"
    AND member."removed_at" IS NULL
    AND member."status" = 'JOINED'
    AND member."role" <> 'ADMIN'
);

UPDATE "class_members" AS class_member
SET "removed_at" = CURRENT_TIMESTAMP
FROM "classes" AS classroom
WHERE classroom."id" = class_member."class_id"
  AND class_member."removed_at" IS NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "org_members" AS member
    WHERE member."org_id" = classroom."org_id"
      AND member."account_id" = class_member."account_id"
      AND member."removed_at" IS NULL
      AND member."status" IN ('JOINED', 'PENDING', 'INACTIVE')
  );
