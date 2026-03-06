import { v4 as uuidv4 } from "uuid";
import { z } from "zod";

import { generateGeminiJson, hasGeminiKey } from "@/lib/llm/gemini";
import {
  analysisReportSchema,
  replaceabilityFactorSchema,
  roadmapStepSchema,
  careerPathSchema,
  userProfileSchema,
  type AnalysisReport,
  type CareerPath,
  type RoadmapStep,
  type UserProfile,
} from "@/lib/schemas";

const llmUserProfileSchema = userProfileSchema.omit({ sourceType: true }).extend({
  roleTitle: z.string().min(2),
  summary: z.string().min(120),
  skills: z.array(z.string().min(2)).min(4).max(12),
  tools: z.array(z.string().min(2)).max(12),
  tasks: z.array(z.string().min(6)).min(4).max(12),
  experienceYears: z.number().int().min(0).max(60),
  industry: z.string().min(2),
});

const llmQuestionSchema = z.string().min(12).max(200);

const llmProfileExtractionSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("ready"),
    profile: llmUserProfileSchema,
  }),
  z.object({
    status: z.literal("needs_more_info"),
    message: z.string().min(20),
    suggestedQuestions: z.array(llmQuestionSchema).min(4).max(6),
  }),
]);

const llmRoadmapStepSchema = roadmapStepSchema.omit({ id: true, resources: true }).extend({
  title: z.string().min(8),
  why: z.string().min(12),
  durationWeeks: z.number().int().min(3).max(8),
  deliverable: z.string().min(18),
});

const llmCareerPathSchema = careerPathSchema.omit({ id: true, steps: true }).extend({
  title: z.string().min(4),
  whyFit: z.string().min(18),
  steps: z.array(llmRoadmapStepSchema).min(4).max(6),
});

const llmReportDraftSchema = z.object({
  replaceabilityScore: z.number().min(0).max(100),
  confidence: z.number().min(0).max(1),
  confidenceLabel: z.enum(["high", "medium", "low"]),
  factors: z
    .array(
      replaceabilityFactorSchema.extend({
        id: z.string().min(2),
        label: z.string().min(3),
        explanation: z.string().min(12),
      }),
    )
    .length(5),
  currentRoadmap: z.array(llmRoadmapStepSchema).min(4).max(6),
  alternatePaths: z.array(llmCareerPathSchema).length(4),
  disclaimer: z.string().min(20),
});

const normalizeText = (value: string): string => value.replace(/\s+/g, " ").trim();

const uniqueByNormalizedValue = (items: string[]): string[] => {
  const seen = new Set<string>();
  const output: string[] = [];

  for (const item of items) {
    const normalized = normalizeText(item);
    const key = normalized.toLowerCase();
    if (!normalized || seen.has(key)) continue;
    seen.add(key);
    output.push(normalized);
  }

  return output;
};

const assertUniqueKeys = (items: string[], label: string): void => {
  const normalized = items.map((item) => normalizeText(item).toLowerCase());
  if (new Set(normalized).size !== normalized.length) {
    throw new Error(`${label} contained duplicates.`);
  }
};

const generateValidatedGeminiPayload = async <T>({
  label,
  systemPrompt,
  userPayload,
  schema,
  temperature,
}: {
  label: string;
  systemPrompt: string;
  userPayload: unknown;
  schema: z.ZodType<T>;
  temperature?: number;
}): Promise<T> => {
  if (!hasGeminiKey()) {
    throw new Error(`${label} requires GEMINI_API_KEY.`);
  }

  let lastError: unknown;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const parsed = await generateGeminiJson<unknown>({
        systemPrompt,
        userPayload,
        temperature,
      });

      return schema.parse(parsed);
    } catch (error) {
      lastError = error;
    }
  }

  const message = lastError instanceof Error ? lastError.message : "Unknown Gemini error.";
  throw new Error(`${label} failed: ${message}`);
};

const toRoadmapStep = (step: z.infer<typeof llmRoadmapStepSchema>): RoadmapStep =>
  roadmapStepSchema.parse({
    id: uuidv4(),
    title: normalizeText(step.title),
    why: normalizeText(step.why),
    durationWeeks: step.durationWeeks,
    deliverable: normalizeText(step.deliverable),
    resources: [],
  });

const toCareerPath = (path: z.infer<typeof llmCareerPathSchema>): CareerPath =>
  careerPathSchema.parse({
    id: uuidv4(),
    title: normalizeText(path.title),
    fitScore: path.fitScore,
    transitionMonths: path.transitionMonths,
    whyFit: normalizeText(path.whyFit),
    steps: path.steps.map((step) => toRoadmapStep(step)),
  });

export type ExtractedProfileResult =
  | { status: "ready"; profile: UserProfile }
  | { status: "needs_more_info"; message: string; suggestedQuestions: string[] };

export const extractProfileFromText = async (
  text: string,
  sourceType: UserProfile["sourceType"],
): Promise<ExtractedProfileResult> => {
  const parsed = await generateValidatedGeminiPayload({
    label: "Gemini profile extraction",
    systemPrompt:
      "You extract structured professional profile data from resumes, portfolio pages, or pasted career summaries. Return strict JSON only. If the source lacks enough signal for a credible analysis, do not guess; return status needs_more_info with specific follow-up questions.",
    userPayload: {
      sourceType,
      rawProfileText: text,
      outputShape: {
        status: "ready|needs_more_info",
        profile: {
          roleTitle: "string",
          summary: "string",
          skills: ["string"],
          tools: ["string"],
          tasks: ["string"],
          experienceYears: 0,
          industry: "string",
        },
        message: "string",
        suggestedQuestions: ["string"],
      },
      constraints: [
        "For ready, include a concise but information-rich summary using only source evidence.",
        "For ready, include 4-12 distinct skills and 4-12 concrete recurring tasks.",
        "Do not invent employers, certifications, or projects that are not supported by the source text.",
        "If evidence is too weak or incomplete, return needs_more_info with 4-6 concrete questions.",
      ],
    },
    schema: llmProfileExtractionSchema,
    temperature: 0.12,
  });

  if (parsed.status === "needs_more_info") {
    const suggestedQuestions = uniqueByNormalizedValue(parsed.suggestedQuestions);
    if (suggestedQuestions.length < 4) {
      throw new Error("Gemini profile extraction failed: insufficient follow-up questions.");
    }

    return {
      status: "needs_more_info",
      message: normalizeText(parsed.message),
      suggestedQuestions: suggestedQuestions.slice(0, 6),
    };
  }

  return {
    status: "ready",
    profile: userProfileSchema.parse({
      ...parsed.profile,
      roleTitle: normalizeText(parsed.profile.roleTitle),
      summary: normalizeText(parsed.profile.summary),
      skills: uniqueByNormalizedValue(parsed.profile.skills),
      tools: uniqueByNormalizedValue(parsed.profile.tools),
      tasks: uniqueByNormalizedValue(parsed.profile.tasks),
      industry: normalizeText(parsed.profile.industry),
      sourceType,
    }),
  };
};

export const buildAnalysisReport = async (profile: UserProfile): Promise<AnalysisReport> => {
  const draft = await generateValidatedGeminiPayload({
    label: "Gemini analysis generation",
    systemPrompt:
      "You produce a complete AI replaceability career analysis from a structured professional profile. Return strict JSON only. Make the analysis specific to the supplied profile and avoid generic filler.",
    userPayload: {
      profile,
      outputShape: {
        replaceabilityScore: 0,
        confidence: 0,
        confidenceLabel: "high|medium|low",
        factors: [
          {
            id: "string",
            label: "string",
            weight: 0,
            rawScore: 0,
            normalizedScore: 0,
            explanation: "string",
          },
        ],
        currentRoadmap: [{ title: "string", why: "string", durationWeeks: 0, deliverable: "string" }],
        alternatePaths: [
          {
            title: "string",
            fitScore: 0,
            transitionMonths: 0,
            whyFit: "string",
            steps: [{ title: "string", why: "string", durationWeeks: 0, deliverable: "string" }],
          },
        ],
        disclaimer: "string",
      },
      constraints: [
        "Return exactly 5 factors and exactly 4 alternatePaths.",
        "Each currentRoadmap step count must be between 4 and 6.",
        "Each alternate path step count must be between 4 and 6.",
        "Scores must stay within their declared numeric ranges.",
        "Roadmap and transition steps must be concrete, measurable, and directly tied to the profile.",
        "Use distinct titles for factors and alternate paths.",
      ],
    },
    schema: llmReportDraftSchema,
    temperature: 0.2,
  });

  assertUniqueKeys(draft.factors.map((factor) => factor.id), "Gemini factors");
  assertUniqueKeys(draft.alternatePaths.map((path) => path.title), "Gemini alternate paths");

  const analysis: AnalysisReport = {
    analysisId: uuidv4(),
    createdAt: new Date().toISOString(),
    scoringSource: "gemini",
    replaceabilityScore: draft.replaceabilityScore,
    confidence: draft.confidence,
    confidenceLabel: draft.confidenceLabel,
    factors: draft.factors.map((factor) =>
      replaceabilityFactorSchema.parse({
        ...factor,
        id: normalizeText(factor.id),
        label: normalizeText(factor.label),
        explanation: normalizeText(factor.explanation),
      }),
    ),
    profile,
    currentRoadmap: draft.currentRoadmap.map((step) => toRoadmapStep(step)),
    alternatePaths: draft.alternatePaths.map((path) => toCareerPath(path)),
    disclaimer: normalizeText(draft.disclaimer),
  };

  return analysisReportSchema.parse(analysis);
};
