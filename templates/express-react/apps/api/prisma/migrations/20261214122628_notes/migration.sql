-- CreateTable
CREATE TABLE "notes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "owner_id" TEXT NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "notes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "notes_owner_id_created_at_id_idx" ON "notes"("owner_id", "created_at", "id");

-- Limits from APPLICATION.md (notes.create, notes.update), enforced by the database as well as the API.
ALTER TABLE "notes" ADD CONSTRAINT "notes_title_length" CHECK (char_length(btrim("title")) BETWEEN 1 AND 200);
ALTER TABLE "notes" ADD CONSTRAINT "notes_body_length" CHECK (char_length("body") <= 10000);
ALTER TABLE "notes" ADD CONSTRAINT "notes_version_positive" CHECK ("version" >= 1);
