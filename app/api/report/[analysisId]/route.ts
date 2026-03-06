import { NextResponse } from "next/server";

import { ensureAnalysisTable } from "@/lib/db";
import { prisma } from "@/lib/prisma";
import { analysisReportSchema } from "@/lib/schemas";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ analysisId: string }> }) {
  await ensureAnalysisTable();

  const { analysisId } = await context.params;

  const report = await prisma.analysisReport.findUnique({ where: { id: analysisId } });

  if (!report) {
    return NextResponse.json({ error: "Report not found." }, { status: 404 });
  }

  return NextResponse.json(analysisReportSchema.parse(report.payload), { status: 200 });
}
