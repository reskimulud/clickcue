BEGIN;

-- The id is a SHA-256 fingerprint. The bearer code never reaches PostgreSQL.
CREATE TABLE "share" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "revisionId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "share_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "share_projectId_revisionId_fkey" FOREIGN KEY ("projectId", "revisionId")
        REFERENCES "revision"("projectId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "share_projectId_revisionId_idx" ON "share"("projectId", "revisionId");
CREATE INDEX "share_expiresAt_idx" ON "share"("expiresAt");

COMMIT;
