import { generateGeminiJson, hasGeminiKey } from "@/lib/llm/gemini";
import { replaceabilityFactorSchema, type ReplaceabilityFactor, type UserProfile } from "@/lib/schemas";

const factorDefinitions = [
  {
    id: "repetitive_task_exposure",
    label: "Repetitive Task Exposure",
    weight: 0.3,
    invertForRisk: false,
  },
  {
    id: "tool_commoditization_risk",
    label: "Tool Commoditization Risk",
    weight: 0.2,
    invertForRisk: false,
  },
  {
    id: "domain_demand_resilience",
    label: "Domain Demand Resilience",
    weight: 0.2,
    invertForRisk: true,
  },
  {
    id: "human_skill_moat",
    label: "Human Skill Moat",
    weight: 0.2,
    invertForRisk: true,
  },
  {
    id: "adaptability_signal",
    label: "Adaptability Signal",
    weight: 0.1,
    invertForRisk: true,
  },
] as const;

type FactorId = (typeof factorDefinitions)[number]["id"];

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

const normalizeConfidenceLabel = (value: string | undefined, confidence: number): "high" | "medium" | "low" => {
  if (value === "high" || value === "medium" || value === "low") {
    return value;
  }

  if (confidence >= 0.75) return "high";
  if (confidence >= 0.5) return "medium";
  return "low";
};

const normalizeFactor = (
  id: FactorId,
  rawScore: number,
  explanation: string,
): ReplaceabilityFactor => {
  const config = factorDefinitions.find((item) => item.id === id);
  if (!config) {
    throw new Error(`Unknown factor id from model: ${id}`);
  }

  const bounded = clamp(Math.round(rawScore), 0, 100);
  return replaceabilityFactorSchema.parse({
    id: config.id,
    label: config.label,
    weight: config.weight,
    rawScore: bounded,
    normalizedScore: config.invertForRisk ? 100 - bounded : bounded,
    explanation: explanation.trim() || `${config.label} was assessed by Gemini using your profile context.`,
  });
};

export type LlmScoreResult = {
  replaceabilityScore: number;
  confidence: number;
  confidenceLabel: "high" | "medium" | "low";
  factors: ReplaceabilityFactor[];
  scoringSource: "gemini";
};

export const scoreWithLlm = async (profile: UserProfile): Promise<LlmScoreResult> => {
  if (!hasGeminiKey()) {
    throw new Error("Gemini scoring is required but GEMINI_API_KEY is missing.");
  }

  const parsed = await generateGeminiJson<{
    replaceabilityScore?: number;
    confidence?: number;
    confidenceLabel?: "high" | "medium" | "low";
    factors?: Array<{
      id: string;
      rawScore: number;
      explanation: string;
    }>;
  }>({
    systemPrompt:
      "You are a career automation risk assessor. Evaluate replaceability risk from the profile. Return strict JSON only.",
    userPayload: {
      profile,
      scoringRubric: {
        scoreRange: "replaceabilityScore must be 0-100 where 100 means more replaceable by AI automation",
        confidenceRange: "confidence must be 0-1",
        factors: factorDefinitions.map((factor) => ({
          id: factor.id,
          label: factor.label,
          meaning:
            factor.id === "domain_demand_resilience" || factor.id === "human_skill_moat" || factor.id === "adaptability_signal"
              ? "higher rawScore means lower replaceability risk"
              : "higher rawScore means higher replaceability risk",
        })),
      },
      outputShape: {
        replaceabilityScore: 0,
        confidence: 0,
        confidenceLabel: "high|medium|low",
        factors: [{ id: "string", rawScore: 0, explanation: "1-2 sentences" }],
      },
      constraints: [
        "exactly 5 factors using the specified ids only",
        "rawScore for each factor must be 0-100",
        "confidence must be 0-1",
        "confidenceLabel must be high, medium, or low",
      ],
    },
    temperature: 0.18,
  });

  const byId = new Map(
    (parsed.factors ?? [])
      .map((factor) => {
        const id = (factor.id ?? "").trim() as FactorId;
        if (!factorDefinitions.some((item) => item.id === id)) {
          return null;
        }
        return [id, factor] as const;
      })
      .filter((item): item is readonly [FactorId, { id: string; rawScore: number; explanation: string }] => Boolean(item)),
  );

  if (byId.size !== factorDefinitions.length) {
    throw new Error("Gemini scoring response was incomplete.");
  }

  const factors = factorDefinitions.map((factor) => {
    const modelFactor = byId.get(factor.id);
    if (!modelFactor) {
      throw new Error(`Gemini scoring response missing factor: ${factor.id}`);
    }
    return normalizeFactor(factor.id, Number(modelFactor.rawScore), String(modelFactor.explanation ?? ""));
  });

  if (!Number.isFinite(Number(parsed.replaceabilityScore))) {
    throw new Error("Gemini scoring response missing replaceabilityScore.");
  }
  if (!Number.isFinite(Number(parsed.confidence))) {
    throw new Error("Gemini scoring response missing confidence.");
  }

  const replaceabilityScore = clamp(Math.round(Number(parsed.replaceabilityScore)), 0, 100);
  const confidence = clamp(Number(parsed.confidence), 0, 1);
  const confidenceLabel = normalizeConfidenceLabel(parsed.confidenceLabel, confidence);

  return {
    replaceabilityScore,
    confidence,
    confidenceLabel,
    factors,
    scoringSource: "gemini",
  };
};
