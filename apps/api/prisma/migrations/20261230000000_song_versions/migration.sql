BEGIN;

ALTER TABLE "project"
    ADD COLUMN "title" TEXT NOT NULL DEFAULT '',
    ADD COLUMN "head" TEXT NOT NULL DEFAULT '',
    ADD COLUMN "schema" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE TABLE "revision" (
    "projectId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "parent" TEXT NOT NULL,
    "schema" INTEGER NOT NULL,
    "content" JSONB NOT NULL,
    "conflict" BOOLEAN NOT NULL,
    "resolved" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "keptUntil" TIMESTAMPTZ(3),
    CONSTRAINT "revision_pkey" PRIMARY KEY ("projectId", "id"),
    CONSTRAINT "revision_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "revision_projectId_createdAt_idx" ON "revision"("projectId", "createdAt");

CREATE TABLE "clip" (
    "projectId" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "audio" BYTEA NOT NULL,
    "size" INTEGER NOT NULL,
    "milliseconds" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "clip_pkey" PRIMARY KEY ("projectId", "hash"),
    CONSTRAINT "clip_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

COMMIT;
