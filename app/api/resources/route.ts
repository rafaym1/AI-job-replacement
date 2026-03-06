import { NextRequest, NextResponse } from "next/server";

import { ensureAnalysisTable } from "@/lib/db";
import { prisma } from "@/lib/prisma";
import { scrapeAndRankResources } from "@/lib/resources/scrapeAndRank";
import { analysisReportSchema } from "@/lib/schemas";

export const runtime = "nodejs";

const collectResources = async (topic: string) => {
  const variants = [topic, `${topic} practical roadmap`, `${topic} project tutorial`];
  const byUrl = new Map<string, Awaited<ReturnType<typeof scrapeAndRankResources>>[number]>();

  for (const variant of variants) {
    try {
      const items = await scrapeAndRankResources(variant);
      items.forEach((item) => {
        if (!byUrl.has(item.url)) {
          byUrl.set(item.url, item);
        }
      });
    } catch {
      // Continue trying other variants; fallback is handled below.
    }

    if (byUrl.size >= 12) {
      break;
    }
  }

  if (byUrl.size === 0) {
    return [];
  }

  return [...byUrl.values()]
    .sort((a, b) => b.finalRankScore - a.finalRankScore)
    .slice(0, 12);
};

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const analysisId = searchParams.get("analysisId");
    const pathId = searchParams.get("pathId");
    const topic = searchParams.get("topic");

    if (topic) {
      const items = await collectResources(topic);
      return NextResponse.json({ items });
    }

    await ensureAnalysisTable();

    if (!analysisId) {
      return NextResponse.json({ error: "analysisId or topic is required." }, { status: 400 });
    }

    const reportRecord = await prisma.analysisReport.findUnique({ where: { id: analysisId } });
    if (!reportRecord) {
      return NextResponse.json({ error: "Report not found." }, { status: 404 });
    }

    const report = analysisReportSchema.parse(reportRecord.payload);

    if (!pathId || pathId === "current") {
      const stepSeed = report.currentRoadmap
        .slice(0, 3)
        .map((step) => step.title)
        .join(" ");
      const topicSeed = `${report.profile.roleTitle} ${stepSeed}`.trim();
      const items = await collectResources(topicSeed);
      return NextResponse.json({ items });
    }

    const selectedPath = report.alternatePaths.find((path) => path.id === pathId);
    if (!selectedPath) {
      return NextResponse.json({ error: "Career path not found." }, { status: 404 });
    }

    const stepSeed = selectedPath.steps
      .slice(0, 3)
      .map((step) => step.title)
      .join(" ");
    const query = `${selectedPath.title} ${stepSeed}`.trim();
    const items = await collectResources(query);

    return NextResponse.json({ items });
  } catch {
    return NextResponse.json({ error: "Unable to fetch resources right now." }, { status: 500 });
  }
}
