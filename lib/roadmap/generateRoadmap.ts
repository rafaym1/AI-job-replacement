import { v4 as uuidv4 } from "uuid";

import { generateGeminiJson, hasGeminiKey } from "@/lib/llm/gemini";
import { roadmapStepSchema, type ReplaceabilityFactor, type RoadmapStep, type UserProfile } from "@/lib/schemas";

type GeneratedRoadmapStep = {
  title?: string;
  why?: string;
  durationWeeks?: number;
  deliverable?: string;
};

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

const normalizeText = (value: unknown, field: string, minLength = 12): string => {
  if (typeof value !== "string") {
    throw new Error(`Gemini roadmap response missing ${field}.`);
  }

  const cleaned = value.replace(/\s+/g, " ").trim();
  if (cleaned.length < minLength) {
    throw new Error(`Gemini roadmap response has invalid ${field}.`);
  }

  return cleaned;
};

const hasOutcomeSignal = (value: string): boolean => /(\d|%|kpi|metric|pilot|dashboard|automation|case study|report)/i.test(value);

const normalizeRoadmapStep = (step: GeneratedRoadmapStep, index: number): RoadmapStep => {
  const rawDuration = Number(step.durationWeeks);
  if (!Number.isFinite(rawDuration)) {
    throw new Error(`Gemini roadmap response missing step ${index + 1} durationWeeks.`);
  }

  const deliverable = normalizeText(step.deliverable, `step ${index + 1} deliverable`, 12);
  if (!hasOutcomeSignal(deliverable)) {
    throw new Error(`Gemini roadmap response has non-measurable deliverable for step ${index + 1}.`);
  }

  return roadmapStepSchema.parse({
    id: uuidv4(),
    title: normalizeText(step.title, `step ${index + 1} title`, 8),
    why: normalizeText(step.why, `step ${index + 1} why`, 12),
    durationWeeks: clamp(Math.round(rawDuration), 3, 8),
    deliverable,
    resources: [],
  });
};

const normalizeRoadmapSteps = (steps: GeneratedRoadmapStep[] | undefined): RoadmapStep[] => {
  const rawSteps = Array.isArray(steps) ? steps : [];
  if (rawSteps.length < 4) {
    throw new Error("Gemini roadmap response was incomplete.");
  }

  return rawSteps.slice(0, 6).map((step, index) => normalizeRoadmapStep(step, index));
};

export const generateCurrentRoleRoadmap = async (
  profile: UserProfile,
  factors: ReplaceabilityFactor[],
): Promise<RoadmapStep[]> => {
  if (!hasGeminiKey()) {
    throw new Error("Gemini roadmap generation requires GEMINI_API_KEY.");
  }

  try {
    const parsed = await generateGeminiJson<{
      steps?: GeneratedRoadmapStep[];
    }>({
      systemPrompt:
        "Generate practical upskilling roadmaps for reducing AI replaceability. Return strict JSON only.",
      userPayload: {
        role: profile.roleTitle,
        industry: profile.industry,
        skills: profile.skills,
        tools: profile.tools,
        factors: factors.map((f) => ({ id: f.id, score: f.rawScore })),
        constraints: [
          "4 to 6 steps",
          "each step has title, why, durationWeeks 3-8, deliverable",
          "deliverable must include a measurable output",
          "focus on reducing AI replaceability for current role",
        ],
      },
      temperature: 0.25,
    });

    return normalizeRoadmapSteps(parsed.steps);
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`Gemini roadmap generation failed: ${error.message}`);
    }
    throw new Error("Gemini roadmap generation failed.");
  }
};
