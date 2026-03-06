import { prisma } from "@/lib/prisma";

let initialized = false;

export const ensureAnalysisTable = async (): Promise<void> => {
  if (initialized) return;

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "AnalysisReport" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "sourceType" TEXT NOT NULL,
      "roleTitle" TEXT NOT NULL,
      "replaceabilityScore" INTEGER NOT NULL,
      "confidence" REAL NOT NULL,
      "payload" JSON NOT NULL,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "AnalysisReport_createdAt_idx"
    ON "AnalysisReport"("createdAt");
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "AnalysisJob" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "status" TEXT NOT NULL,
      "stage" TEXT NOT NULL,
      "progress" INTEGER NOT NULL,
      "sourceType" TEXT NOT NULL,
      "inputPayload" JSON NOT NULL,
      "message" TEXT,
      "error" TEXT,
      "suggestedQuestions" JSON,
      "analysisId" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "AnalysisJob_status_createdAt_idx"
    ON "AnalysisJob"("status", "createdAt");
  `);

  initialized = true;
};
