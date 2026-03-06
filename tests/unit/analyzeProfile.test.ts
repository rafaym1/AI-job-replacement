import { beforeEach, describe, expect, it, vi } from "vitest";

const { generateGeminiJson, hasGeminiKey } = vi.hoisted(() => ({
  generateGeminiJson: vi.fn(),
  hasGeminiKey: vi.fn(),
}));

vi.mock("@/lib/llm/gemini", () => ({
  generateGeminiJson,
  hasGeminiKey,
}));

import { buildAnalysisReport, extractProfileFromText } from "@/lib/pipeline/analyzeProfile";

describe("extractProfileFromText", () => {
  beforeEach(() => {
    generateGeminiJson.mockReset();
    hasGeminiKey.mockReset();
    hasGeminiKey.mockReturnValue(true);
  });

  it("returns a validated structured profile when Gemini provides enough signal", async () => {
    generateGeminiJson.mockResolvedValue({
      status: "ready",
      profile: {
        roleTitle: "Data Analyst",
        summary:
          "Data analyst focused on KPI dashboards, reporting automation, and stakeholder decision support across product and sales teams.",
        skills: ["SQL", "Python", "Tableau", "Stakeholder communication"],
        tools: ["Power BI", "Jira", "Notion"],
        tasks: [
          "Build KPI dashboards for leadership reviews",
          "Automate recurring monthly reporting pipelines",
          "Present findings to product and sales stakeholders",
          "Track performance metrics and investigate variance",
        ],
        experienceYears: 4,
        industry: "SaaS",
      },
    });

    const result = await extractProfileFromText("raw text", "resume");

    expect(result.status).toBe("ready");
    if (result.status !== "ready") {
      throw new Error("Expected ready result.");
    }

    expect(result.profile.sourceType).toBe("resume");
    expect(result.profile.skills).toHaveLength(4);
    expect(result.profile.tasks).toHaveLength(4);
  });

  it("returns follow-up questions when Gemini marks the source as insufficient", async () => {
    generateGeminiJson.mockResolvedValue({
      status: "needs_more_info",
      message: "The profile lacks enough task and tool detail to build a reliable analysis.",
      suggestedQuestions: [
        "What role are you currently targeting in the next 12 months?",
        "Which tools or platforms do you use every week?",
        "What work outputs do you own from start to finish?",
        "Which decisions do stakeholders rely on you for today?",
      ],
    });

    const result = await extractProfileFromText("short", "url");

    expect(result.status).toBe("needs_more_info");
    if (result.status !== "needs_more_info") {
      throw new Error("Expected needs_more_info result.");
    }

    expect(result.suggestedQuestions).toHaveLength(4);
    expect(result.message.toLowerCase()).toContain("reliable analysis");
  });
});

describe("buildAnalysisReport validation", () => {
  beforeEach(() => {
    generateGeminiJson.mockReset();
    hasGeminiKey.mockReset();
    hasGeminiKey.mockReturnValue(true);
  });

  it("rejects incomplete Gemini report payloads", async () => {
    generateGeminiJson.mockResolvedValue({
      replaceabilityScore: 55,
      confidence: 0.73,
      confidenceLabel: "medium",
      factors: [
        { id: "a", label: "A", weight: 0.2, rawScore: 10, normalizedScore: 10, explanation: "One explanation that is long enough." },
        { id: "b", label: "B", weight: 0.2, rawScore: 20, normalizedScore: 20, explanation: "Two explanation that is long enough." },
        { id: "c", label: "C", weight: 0.2, rawScore: 30, normalizedScore: 30, explanation: "Three explanation that is long enough." },
        { id: "d", label: "D", weight: 0.2, rawScore: 40, normalizedScore: 40, explanation: "Four explanation that is long enough." },
        { id: "e", label: "E", weight: 0.2, rawScore: 50, normalizedScore: 50, explanation: "Five explanation that is long enough." },
      ],
      currentRoadmap: [
        {
          title: "Too few steps",
          why: "This should fail because the roadmap is incomplete.",
          durationWeeks: 4,
          deliverable: "Ship one tracked improvement with a metric.",
        },
      ],
      alternatePaths: [],
      disclaimer: "This is a disclaimer.",
    });

    await expect(
      buildAnalysisReport({
        sourceType: "manual",
        roleTitle: "Analyst",
        summary:
          "Analyst with reporting, automation, stakeholder communication, and experimentation experience across several teams.",
        skills: ["sql", "python", "communication", "automation"],
        tools: ["tableau", "jira", "notion"],
        tasks: [
          "Build dashboards for recurring executive reviews",
          "Automate recurring reporting workflows for partner teams",
          "Present findings to stakeholders and leadership",
          "Investigate KPI movement and variance drivers",
        ],
        experienceYears: 4,
        industry: "SaaS",
      }),
    ).rejects.toThrow(/Gemini analysis generation failed/i);
  });
});
