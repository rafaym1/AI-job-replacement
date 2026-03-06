import { v4 as uuidv4 } from "uuid";

import { generateGeminiJson, hasGeminiKey } from "@/lib/llm/gemini";
import { careerPathSchema, type CareerPath, type ReplaceabilityFactor, type UserProfile } from "@/lib/schemas";

type GeneratedPathStep = {
  title?: string;
  why?: string;
  durationWeeks?: number;
  deliverable?: string;
};

type NormalizedPathStep = {
  title: string;
  why: string;
  durationWeeks: number;
  deliverable: string;
};

type GeneratedPath = {
  title?: string;
  fitScore?: number;
  transitionMonths?: number;
  whyFit?: string;
  steps?: GeneratedPathStep[];
};

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

const normalizeText = (value: unknown, field: string, minLength = 12): string => {
  if (typeof value !== "string") {
    throw new Error(`Gemini career path response missing ${field}.`);
  }

  const cleaned = value.replace(/\s+/g, " ").trim();
  if (cleaned.length < minLength) {
    throw new Error(`Gemini career path response has invalid ${field}.`);
  }

  return cleaned;
};

const hasOutcomeSignal = (value: string): boolean => /(\d|%|kpi|metric|baseline|pilot|dashboard|score|review|report)/i.test(value);

const normalizePathStep = (step: GeneratedPathStep, pathTitle: string, index: number): NormalizedPathStep => {
  const title = normalizeText(step.title, `path step ${index + 1} title`, 8);
  const why = normalizeText(step.why, `path step ${index + 1} why`, 12);

  if (index === 0 && !/^to become /i.test(why)) {
    throw new Error(`Gemini career path response has invalid first-step why for ${pathTitle}.`);
  }

  const rawDuration = Number(step.durationWeeks);
  if (!Number.isFinite(rawDuration)) {
    throw new Error(`Gemini career path response missing path step ${index + 1} durationWeeks.`);
  }

  const durationWeeks = clamp(Math.round(rawDuration), 3, 8);

  const deliverable = normalizeText(step.deliverable, `path step ${index + 1} deliverable`, 12);
  if (!hasOutcomeSignal(deliverable)) {
    throw new Error(`Gemini career path response has non-measurable deliverable for ${pathTitle}, step ${index + 1}.`);
  }

  return {
    title,
    why,
    durationWeeks,
    deliverable,
  };
};

const normalizeGeneratedPath = (path: GeneratedPath): CareerPath => {
  const title = normalizeText(path.title, "path title", 4);
  const whyFit = normalizeText(path.whyFit, `whyFit for ${title}`, 12);

  const rawFitScore = Number(path.fitScore);
  if (!Number.isFinite(rawFitScore)) {
    throw new Error(`Gemini career path response missing fitScore for ${title}.`);
  }

  const rawTransitionMonths = Number(path.transitionMonths);
  if (!Number.isFinite(rawTransitionMonths)) {
    throw new Error(`Gemini career path response missing transitionMonths for ${title}.`);
  }

  const rawSteps = Array.isArray(path.steps) ? path.steps : [];
  if (rawSteps.length < 4) {
    throw new Error(`Gemini career path response missing required steps for ${title}.`);
  }

  const steps = rawSteps.slice(0, 6).map((step, index) => {
    const normalized = normalizePathStep(step, title, index);

    return {
      id: uuidv4(),
      title: normalized.title,
      why: normalized.why,
      durationWeeks: normalized.durationWeeks,
      deliverable: normalized.deliverable,
      resources: [],
    };
  });

  return careerPathSchema.parse({
    id: uuidv4(),
    title,
    fitScore: clamp(Math.round(rawFitScore), 35, 96),
    transitionMonths: clamp(Math.round(rawTransitionMonths), 4, 24),
    whyFit,
    steps,
  });
};

export const generateAlternateCareerPaths = async (
  profile: UserProfile,
  factors: ReplaceabilityFactor[],
): Promise<CareerPath[]> => {
  if (!hasGeminiKey()) {
    throw new Error("Gemini career path generation requires GEMINI_API_KEY.");
  }

  try {
    const parsed = await generateGeminiJson<{
      paths?: GeneratedPath[];
    }>({
      systemPrompt:
        "Recommend realistic AI-era career transitions with strong skill transferability. Return strict JSON only.",
      userPayload: {
        profile,
        replaceabilityFactors: factors.map((factor) => ({ id: factor.id, score: factor.rawScore })),
        outputShape: {
          paths: [
            {
              title: "string",
              fitScore: 0,
              transitionMonths: 0,
              whyFit: "string",
              steps: [{ title: "string", why: "string", durationWeeks: 0, deliverable: "string" }],
            },
          ],
        },
        constraints: [
          "exactly 4 paths",
          "4-6 steps per path",
          "for each path, the first step why must start with: To become <path title>, start by ...",
          "each step must be concrete, measurable, and interview-ready",
          "durationWeeks per step must be between 3 and 8",
          "deliverable should mention a measurable outcome",
          "focus on realistic transitions from existing profile",
        ],
      },
      temperature: 0.28,
    });

    const rawPaths = Array.isArray(parsed.paths) ? parsed.paths : [];
    if (rawPaths.length < 4) {
      throw new Error("Gemini career path response was incomplete.");
    }

    const normalized = rawPaths.map((path) => normalizeGeneratedPath(path)).sort((a, b) => b.fitScore - a.fitScore);

    const dedupedByTitle = new Map<string, CareerPath>();
    for (const path of normalized) {
      const key = path.title.toLowerCase();
      if (!dedupedByTitle.has(key) && dedupedByTitle.size < 4) {
        dedupedByTitle.set(key, path);
      }
    }

    if (dedupedByTitle.size !== 4) {
      throw new Error("Gemini career path response did not include 4 unique paths.");
    }

    return [...dedupedByTitle.values()];
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`Gemini career path generation failed: ${error.message}`);
    }
    throw new Error("Gemini career path generation failed.");
  }
};
