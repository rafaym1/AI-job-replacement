import { notFound } from "next/navigation";

import { ResultsDashboard } from "@/components/ui/ResultsDashboard";
import { ensureAnalysisTable } from "@/lib/db";
import { prisma } from "@/lib/prisma";
import { analysisReportSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ analysisId: string }>;
};

export default async function ResultsPage({ params }: Props) {
  await ensureAnalysisTable();

  const { analysisId } = await params;

  const record = await prisma.analysisReport.findUnique({ where: { id: analysisId } });
  if (!record) {
    notFound();
  }

  const report = analysisReportSchema.parse(record.payload);

  return <ResultsDashboard report={report} />;
}
