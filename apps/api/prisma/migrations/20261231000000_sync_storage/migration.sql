-- Include pre-existing versions and avoid reading every JSON payload on each upload.
ALTER TABLE "revision"
    ADD COLUMN "size" INTEGER GENERATED ALWAYS AS (octet_length("content"::text)) STORED NOT NULL,
    ADD COLUMN "sharedUntil" TIMESTAMPTZ(3);
