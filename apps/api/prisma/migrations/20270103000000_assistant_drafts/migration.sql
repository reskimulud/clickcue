-- CreateTable
CREATE TABLE "assistant_draft" (
    "projectId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "digest" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "changes" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "assistant_draft_pkey" PRIMARY KEY ("projectId","clientId")
);

-- CreateTable
CREATE TABLE "draft_answer" (
    "projectId" TEXT NOT NULL,
    "digest" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "draft_answer_pkey" PRIMARY KEY ("projectId","digest")
);

-- CreateIndex
CREATE INDEX "assistant_draft_expiresAt_idx" ON "assistant_draft"("expiresAt");

-- CreateIndex
CREATE INDEX "draft_answer_expiresAt_idx" ON "draft_answer"("expiresAt");

-- AddForeignKey
ALTER TABLE "assistant_draft" ADD CONSTRAINT "assistant_draft_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "draft_answer" ADD CONSTRAINT "draft_answer_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
