BEGIN;

CREATE TABLE "account_limit" (
    "id" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "account_limit_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "account_limit_expiresAt_idx" ON "account_limit"("expiresAt");

COMMIT;
