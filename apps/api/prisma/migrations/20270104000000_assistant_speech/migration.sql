-- AlterTable
ALTER TABLE "assistant_draft" ADD COLUMN     "speechKeys" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "draft_speech" (
    "projectId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "claim" TEXT,
    "audio" BYTEA,
    "milliseconds" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "draft_speech_pkey" PRIMARY KEY ("projectId","key")
);

-- CreateIndex
CREATE INDEX "draft_speech_expiresAt_idx" ON "draft_speech"("expiresAt");

-- AddForeignKey
ALTER TABLE "draft_speech" ADD CONSTRAINT "draft_speech_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
