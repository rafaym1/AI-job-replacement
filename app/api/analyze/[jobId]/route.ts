import { NextResponse } from "next/server";

import { getAnalysisJobResponse } from "@/lib/analysisJobs";
import { ensureAnalysisTable } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ jobId: string }> }) {
  await ensureAnalysisTable();

  const { jobId } = await context.params;
  const job = await getAnalysisJobResponse(jobId);

  if (!job) {
    return NextResponse.json({ error: "Analysis job not found." }, { status: 404 });
  }

  return NextResponse.json(job, { status: 200 });
}
