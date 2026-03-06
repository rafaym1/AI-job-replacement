import { z } from "zod";

export const sourceTypeSchema = z.enum(["resume", "url", "manual"]);
export const analysisJobStatusSchema = z.enum(["queued", "running", "needs_more_info", "completed", "failed"]);

export const replaceabilityFactorSchema = z.object({
  id: z.string(),
  label: z.string(),
  weight: z.number().min(0).max(1),
  rawScore: z.number().min(0).max(100),
  normalizedScore: z.number().min(0).max(100),
  explanation: z.string().default(""),
});

export const resourceSchema = z.object({
  title: z.string(),
  url: z.url(),
  provider: z.string(),
  type: z.enum(["youtube", "course", "blog", "article", "mixed"]),
  rating: z.number().min(0).max(5),
  ratingCount: z.number().int().min(0),
  relevanceScore: z.number().min(0).max(1),
  finalRankScore: z.number().min(0).max(1),
  estimatedHours: z.number().min(0).max(200).optional(),
  publishedAt: z.string().optional(),
  confidenceLabel: z.enum(["high", "medium", "low"]),
});

export const roadmapStepSchema = z.object({
  id: z.string(),
  title: z.string(),
  why: z.string(),
  durationWeeks: z.number().int().min(1).max(104),
  deliverable: z.string(),
  resources: z.array(resourceSchema).max(5),
});

export const careerPathSchema = z.object({
  id: z.string(),
  title: z.string(),
  fitScore: z.number().min(0).max(100),
  transitionMonths: z.number().int().min(1).max(48),
  whyFit: z.string(),
  steps: z.array(roadmapStepSchema).min(4).max(6),
});

export const userProfileSchema = z.object({
  sourceType: sourceTypeSchema,
  roleTitle: z.string().default("Professional"),
  summary: z.string(),
  skills: z.array(z.string()).default([]),
  tools: z.array(z.string()).default([]),
  tasks: z.array(z.string()).default([]),
  experienceYears: z.number().min(0).max(60).default(2),
  industry: z.string().default("General"),
});

export const analysisReportSchema = z.object({
  analysisId: z.string(),
  createdAt: z.string(),
  scoringSource: z.literal("gemini").default("gemini"),
  replaceabilityScore: z.number().min(0).max(100),
  confidence: z.number().min(0).max(1),
  confidenceLabel: z.enum(["high", "medium", "low"]),
  factors: z.array(replaceabilityFactorSchema).length(5),
  profile: userProfileSchema,
  currentRoadmap: z.array(roadmapStepSchema).min(4).max(6),
  alternatePaths: z.array(careerPathSchema).length(4),
  disclaimer: z.string(),
});

export const analyzeJsonRequestSchema = z.object({
  profileUrl: z.url().optional(),
  pastedSummary: z.string().max(16000).optional(),
  consent: z.boolean(),
});

export const analysisJobInputPayloadSchema = z.discriminatedUnion("sourceType", [
  z.object({
    sourceType: z.literal("resume"),
    extractedText: z.string().min(1),
    detectedType: z.string(),
    fileName: z.string().min(1),
    pastedSummary: z.string().max(16000).optional(),
  }),
  z.object({
    sourceType: z.literal("url"),
    profileUrl: z.url(),
    pastedSummary: z.string().max(16000).optional(),
  }),
  z.object({
    sourceType: z.literal("manual"),
    pastedSummary: z.string().min(1).max(16000),
  }),
]);

export const analysisJobSchema = z.object({
  jobId: z.string(),
  status: analysisJobStatusSchema,
  progress: z.number().min(0).max(100),
  stage: z.string(),
  sourceType: sourceTypeSchema,
  inputPayload: analysisJobInputPayloadSchema,
  message: z.string().optional(),
  error: z.string().optional(),
  suggestedQuestions: z.array(z.string()).default([]),
  analysisId: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const analysisJobResponseSchema = z.object({
  jobId: z.string(),
  status: analysisJobStatusSchema,
  progress: z.number().min(0).max(100),
  stage: z.string(),
  message: z.string().optional(),
  suggestedQuestions: z.array(z.string()).optional(),
  analysisId: z.string().optional(),
  error: z.string().optional(),
});

export type ReplaceabilityFactor = z.infer<typeof replaceabilityFactorSchema>;
export type RoadmapStep = z.infer<typeof roadmapStepSchema>;
export type CareerPath = z.infer<typeof careerPathSchema>;
export type Resource = z.infer<typeof resourceSchema>;
export type UserProfile = z.infer<typeof userProfileSchema>;
export type AnalysisReport = z.infer<typeof analysisReportSchema>;
export type AnalyzeJsonRequest = z.infer<typeof analyzeJsonRequestSchema>;
export type SourceType = z.infer<typeof sourceTypeSchema>;
export type AnalysisJobStatus = z.infer<typeof analysisJobStatusSchema>;
export type AnalysisJobInputPayload = z.infer<typeof analysisJobInputPayloadSchema>;
export type AnalysisJob = z.infer<typeof analysisJobSchema>;
export type AnalysisJobResponse = z.infer<typeof analysisJobResponseSchema>;
