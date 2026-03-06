import { NextResponse } from "next/server";

import { ensureAnalysisTable } from "@/lib/db";
import { runAnalysisJob } from "@/lib/analysisJobs";

export const runtime = "nodejs";

export async function POST(_request: Request, context: { params: Promise<{ jobId: string }> }) {
  await ensureAnalysisTable();

  const { jobId } = await context.params;
  const result = await runAnalysisJob(jobId);

  if (!result) {
    return NextResponse.json({ error: "Analysis job not found." }, { status: 404 });
  }

  const status = result.status === "queued" || result.status === "running" ? 202 : 200;
  return NextResponse.json(result, { status });
}
