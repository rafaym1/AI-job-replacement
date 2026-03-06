import { beforeEach, describe, expect, it, vi } from "vitest";

const { generateGeminiJson, hasGeminiKey } = vi.hoisted(() => ({
  generateGeminiJson: vi.fn(),
  hasGeminiKey: vi.fn(),
}));

vi.mock("@/lib/llm/gemini", () => ({
  generateGeminiJson,
  hasGeminiKey,
}));

import { scoreWithLlm } from "@/lib/scoring/scoreWithLLM";

const profile = {
  sourceType: "manual" as const,
  roleTitle: "Product Analyst",
  summary: "I lead analytics experiments and automate weekly reporting for product teams.",
  skills: ["sql", "analytics", "communication", "automation"],
  tools: ["jira", "notion", "tableau"],
  tasks: ["build dashboards", "run experiments", "present insights"],
  experienceYears: 4,
  industry: "SaaS",
};

describe("scoreWithLlm", () => {
  beforeEach(() => {
    generateGeminiJson.mockReset();
    hasGeminiKey.mockReset();
  });

  it("returns validated Gemini scoring output", async () => {
    hasGeminiKey.mockReturnValue(true);
    generateGeminiJson.mockResolvedValue({
      replaceabilityScore: 58,
      confidence: 0.77,
      confidenceLabel: "high",
      factors: [
        { id: "repetitive_task_exposure", rawScore: 62, explanation: "Some recurring workflows are present." },
        { id: "tool_commoditization_risk", rawScore: 54, explanation: "Tooling is common across many roles." },
        { id: "domain_demand_resilience", rawScore: 68, explanation: "Domain demand is stable." },
        { id: "human_skill_moat", rawScore: 61, explanation: "Stakeholder communication adds defensibility." },
        { id: "adaptability_signal", rawScore: 73, explanation: "Profile shows good adaptation capability." },
      ],
    });

    const result = await scoreWithLlm(profile);

    expect(result.replaceabilityScore).toBe(58);
    expect(result.confidence).toBe(0.77);
    expect(result.confidenceLabel).toBe("high");
    expect(result.scoringSource).toBe("gemini");
    expect(result.factors).toHaveLength(5);
    expect(result.factors.every((factor) => factor.rawScore >= 0 && factor.rawScore <= 100)).toBeTruthy();
  });

  it("throws when Gemini key is not available", async () => {
    hasGeminiKey.mockReturnValue(false);

    await expect(scoreWithLlm(profile)).rejects.toThrow(/GEMINI_API_KEY/i);
  });

  it("throws when Gemini omits replaceabilityScore", async () => {
    hasGeminiKey.mockReturnValue(true);
    generateGeminiJson.mockResolvedValue({
      confidence: 0.7,
      confidenceLabel: "medium",
      factors: [
        { id: "repetitive_task_exposure", rawScore: 62, explanation: "A" },
        { id: "tool_commoditization_risk", rawScore: 54, explanation: "B" },
        { id: "domain_demand_resilience", rawScore: 68, explanation: "C" },
        { id: "human_skill_moat", rawScore: 61, explanation: "D" },
        { id: "adaptability_signal", rawScore: 73, explanation: "E" },
      ],
    });

    await expect(scoreWithLlm(profile)).rejects.toThrow(/missing replaceabilityScore/i);
  });
});
