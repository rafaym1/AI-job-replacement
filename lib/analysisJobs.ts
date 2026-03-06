import { v4 as uuidv4 } from "uuid";

import { extractUrlText } from "@/lib/profile/extractUrl";
import { prisma } from "@/lib/prisma";
import { buildAnalysisReport, extractProfileFromText } from "@/lib/pipeline/analyzeProfile";
import {
  analysisJobInputPayloadSchema,
  analysisJobResponseSchema,
  analysisJobSchema,
  type AnalysisJob,
  type AnalysisJobInputPayload,
  type AnalysisJobResponse,
  type AnalysisJobStatus,
  type SourceType,
} from "@/lib/schemas";

const TERMINAL_STATUSES: AnalysisJobStatus[] = ["needs_more_info", "completed", "failed"];

const PROGRESS_BY_SOURCE: Record<
  SourceType,
  {
    created: number;
    fetched: number;
    extracted: number;
    analyzed: number;
    saved: number;
    completed: number;
  }
> = {
  resume: { created: 35, fetched: 35, extracted: 50, analyzed: 85, saved: 96, completed: 100 },
  url: { created: 10, fetched: 25, extracted: 50, analyzed: 85, saved: 96, completed: 100 },
  manual: { created: 35, fetched: 35, extracted: 50, analyzed: 85, saved: 96, completed: 100 },
};

export const getAnalysisJobProgressTemplate = (sourceType: SourceType) => PROGRESS_BY_SOURCE[sourceType];

const sevenDaysAgo = (): Date => new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

const toIsoString = (value: Date): string => value.toISOString();

const toAnalysisJob = (record: {
  id: string;
  status: string;
  stage: string;
  progress: number;
  sourceType: string;
  inputPayload: unknown;
  message: string | null;
  error: string | null;
  suggestedQuestions: unknown;
  analysisId: string | null;
  createdAt: Date;
  updatedAt: Date;
}): AnalysisJob =>
  analysisJobSchema.parse({
    jobId: record.id,
    status: record.status,
    stage: record.stage,
    progress: record.progress,
    sourceType: record.sourceType,
    inputPayload: analysisJobInputPayloadSchema.parse(record.inputPayload),
    message: record.message ?? undefined,
    error: record.error ?? undefined,
    suggestedQuestions: Array.isArray(record.suggestedQuestions) ? record.suggestedQuestions : [],
    analysisId: record.analysisId ?? undefined,
    createdAt: toIsoString(record.createdAt),
    updatedAt: toIsoString(record.updatedAt),
  });

const toAnalysisJobResponse = (job: AnalysisJob): AnalysisJobResponse =>
  analysisJobResponseSchema.parse({
    jobId: job.jobId,
    status: job.status,
    progress: job.progress,
    stage: job.stage,
    message: job.message,
    suggestedQuestions: job.suggestedQuestions.length > 0 ? job.suggestedQuestions : undefined,
    analysisId: job.analysisId,
    error: job.error,
  });

const toFriendlyJobFailure = (error: unknown): { error: string } => {
  if (error instanceof Error) {
    if (
      error.message.includes("Please upload your Resume/CV.") ||
      error.message.includes("Resume exceeds") ||
      error.message.includes("Unsupported CV format") ||
      error.message.includes("extract enough readable text")
    ) {
      return { error: error.message };
    }

    if (
      error.message.includes("Invalid profile URL") ||
      error.message.includes("public profile URL") ||
      error.message.includes("http://") ||
      error.message.includes("https://") ||
      error.message.includes("timed out") ||
      error.message.includes("Could not access URL")
    ) {
      return { error: error.message };
    }

    if (error.message.includes("Gemini") || error.message.includes("GEMINI_API_KEY is missing")) {
      const isQuotaIssue = error.message.includes("429");
      const isModelIssue = error.message.includes("404");

      return {
        error: isQuotaIssue
          ? "AI analysis is temporarily rate-limited by Gemini. Please retry in about 1 minute."
          : isModelIssue
            ? "AI analysis is unavailable due to a Gemini model configuration issue."
            : "AI analysis is unavailable right now. Please check Gemini configuration and try again.",
      };
    }
  }

  return {
    error: "Unable to process your request right now. Please try again.",
  };
};

const updateAnalysisJob = async (
  jobId: string,
  data: {
    status?: AnalysisJobStatus;
    stage?: string;
    progress?: number;
    message?: string | null;
    error?: string | null;
    suggestedQuestions?: string[];
    analysisId?: string | null;
  },
): Promise<AnalysisJob> => {
  const record = await prisma.analysisJob.update({
    where: { id: jobId },
    data: {
      status: data.status,
      stage: data.stage,
      progress: data.progress,
      message: data.message,
      error: data.error,
      suggestedQuestions: data.suggestedQuestions,
      analysisId: data.analysisId,
    },
  });

  return toAnalysisJob(record);
};

const resolveProfileText = async (job: AnalysisJob): Promise<{ sourceType: SourceType; text: string }> => {
  const payload = job.inputPayload;

  if (payload.sourceType === "resume") {
    const combined = payload.pastedSummary
      ? `${payload.extractedText}\n\nAdditional summary:\n${payload.pastedSummary}`
      : payload.extractedText;

    return { sourceType: "resume", text: combined };
  }

  if (payload.sourceType === "manual") {
    return { sourceType: "manual", text: payload.pastedSummary };
  }

  const extracted = await extractUrlText(payload.profileUrl);
  const combined = payload.pastedSummary ? `${extracted.text}\n\nAdditional summary:\n${payload.pastedSummary}` : extracted.text;
  return { sourceType: "url", text: combined };
};

export const cleanupTerminalAnalysisJobs = async (): Promise<void> => {
  await prisma.analysisJob.deleteMany({
    where: {
      status: {
        in: TERMINAL_STATUSES,
      },
      updatedAt: {
        lt: sevenDaysAgo(),
      },
    },
  });
};

export const createAnalysisJob = async (
  sourceType: SourceType,
  inputPayload: AnalysisJobInputPayload,
): Promise<AnalysisJobResponse> => {
  const progress = PROGRESS_BY_SOURCE[sourceType];

  const record = await prisma.analysisJob.create({
    data: {
      id: uuidv4(),
      status: "queued",
      stage: sourceType === "url" ? "Job created" : "Input prepared",
      progress: progress.created,
      sourceType,
      inputPayload,
      suggestedQuestions: [],
    },
  });

  return toAnalysisJobResponse(toAnalysisJob(record));
};

export const getAnalysisJob = async (jobId: string): Promise<AnalysisJob | null> => {
  const record = await prisma.analysisJob.findUnique({ where: { id: jobId } });
  return record ? toAnalysisJob(record) : null;
};

export const getAnalysisJobResponse = async (jobId: string): Promise<AnalysisJobResponse | null> => {
  const job = await getAnalysisJob(jobId);
  return job ? toAnalysisJobResponse(job) : null;
};

export const runAnalysisJob = async (jobId: string): Promise<AnalysisJobResponse | null> => {
  const existing = await getAnalysisJob(jobId);
  if (!existing) {
    return null;
  }

  if (TERMINAL_STATUSES.includes(existing.status)) {
    return toAnalysisJobResponse(existing);
  }

  const claimed = await prisma.analysisJob.updateMany({
    where: {
      id: jobId,
      status: "queued",
    },
    data: {
      status: "running",
    },
  });

  if (claimed.count === 0) {
    const current = await getAnalysisJob(jobId);
    return current ? toAnalysisJobResponse(current) : null;
  }

  const progress = getAnalysisJobProgressTemplate(existing.sourceType);

  try {
    if (existing.sourceType === "url") {
      await updateAnalysisJob(jobId, {
        status: "running",
        stage: "Fetching URL content",
        progress: progress.fetched,
        message: "Collecting public profile content.",
        error: null,
      });
    }

    const resolved = await resolveProfileText(existing);

    await updateAnalysisJob(jobId, {
      status: "running",
      stage: "Extracting profile with Gemini",
      progress: progress.extracted,
      message: "Structuring your profile into a career model.",
      error: null,
    });

    const extractedProfile = await extractProfileFromText(resolved.text, resolved.sourceType);
    if (extractedProfile.status === "needs_more_info") {
      const needsMoreInfo = await updateAnalysisJob(jobId, {
        status: "needs_more_info",
        stage: "More information needed",
        progress: progress.completed,
        message: extractedProfile.message,
        error: null,
        suggestedQuestions: extractedProfile.suggestedQuestions,
        analysisId: null,
      });

      return toAnalysisJobResponse(needsMoreInfo);
    }

    await updateAnalysisJob(jobId, {
      status: "running",
      stage: "Generating analysis with Gemini",
      progress: progress.analyzed,
      message: "Generating score, roadmap, and career paths.",
      error: null,
    });

    const report = await buildAnalysisReport(extractedProfile.profile);

    await updateAnalysisJob(jobId, {
      status: "running",
      stage: "Saving analysis",
      progress: progress.saved,
      message: "Persisting your report.",
      error: null,
    });

    await prisma.analysisReport.create({
      data: {
        id: report.analysisId,
        sourceType: report.profile.sourceType,
        roleTitle: report.profile.roleTitle,
        replaceabilityScore: report.replaceabilityScore,
        confidence: report.confidence,
        payload: report,
      },
    });

    const completed = await updateAnalysisJob(jobId, {
      status: "completed",
      stage: "Completed",
      progress: progress.completed,
      message: "Analysis complete.",
      error: null,
      suggestedQuestions: [],
      analysisId: report.analysisId,
    });

    return toAnalysisJobResponse(completed);
  } catch (error) {
    const friendlyFailure = toFriendlyJobFailure(error);
    const failed = await updateAnalysisJob(jobId, {
      status: "failed",
      stage: "Failed",
      progress: progress.completed,
      message: null,
      error: friendlyFailure.error,
      suggestedQuestions: [],
      analysisId: null,
    });

    return toAnalysisJobResponse(failed);
  }
};
