import { beforeEach, describe, expect, it, vi } from "vitest";

const { generateGeminiJson, hasGeminiKey } = vi.hoisted(() => ({
  generateGeminiJson: vi.fn(),
  hasGeminiKey: vi.fn(),
}));

vi.mock("@/lib/llm/gemini", () => ({
  generateGeminiJson,
  hasGeminiKey,
}));

import { buildAnalysisReport } from "@/lib/pipeline/analyzeProfile";

describe("buildAnalysisReport", () => {
  beforeEach(() => {
    generateGeminiJson.mockReset();
    hasGeminiKey.mockReset();
    hasGeminiKey.mockReturnValue(true);
  });

  it("returns complete report payload with 4 alternate paths", async () => {
    generateGeminiJson.mockResolvedValue({
      replaceabilityScore: 52,
      confidence: 0.74,
      confidenceLabel: "medium",
      factors: [
        {
          id: "workflow-automation-risk",
          label: "Workflow Automation Risk",
          weight: 0.24,
          rawScore: 62,
          normalizedScore: 62,
          explanation: "Dashboards and recurring reports are increasingly automatable.",
        },
        {
          id: "stakeholder-mediation",
          label: "Stakeholder Mediation",
          weight: 0.18,
          rawScore: 58,
          normalizedScore: 42,
          explanation: "Cross-functional translation work lowers replacement risk.",
        },
        {
          id: "domain-context-depth",
          label: "Domain Context Depth",
          weight: 0.2,
          rawScore: 61,
          normalizedScore: 39,
          explanation: "Industry context still adds defensibility to the role.",
        },
        {
          id: "analytics-tool-spread",
          label: "Analytics Tool Spread",
          weight: 0.18,
          rawScore: 55,
          normalizedScore: 55,
          explanation: "Tooling overlap with AI copilots adds some replaceability risk.",
        },
        {
          id: "adaptation-velocity",
          label: "Adaptation Velocity",
          weight: 0.2,
          rawScore: 68,
          normalizedScore: 32,
          explanation: "The profile suggests strong adoption of new workflows and tools.",
        },
      ],
      currentRoadmap: [
        {
          title: "Own a higher-stakes KPI narrative",
          why: "Shift from reporting output to decision framing for senior stakeholders.",
          durationWeeks: 4,
          deliverable: "Ship a KPI review pack with 3 decision recommendations and baseline metrics.",
        },
        {
          title: "Automate the recurring dashboard layer",
          why: "Free up time from low-leverage reporting work that is easiest to automate.",
          durationWeeks: 5,
          deliverable: "Automate 2 weekly reporting workflows and document a 30% time reduction.",
        },
        {
          title: "Add experimentation design ownership",
          why: "Taking ownership of experimentation makes the role more strategic and less replaceable.",
          durationWeeks: 4,
          deliverable: "Design and present 1 experiment brief with success metrics and review cadence.",
        },
        {
          title: "Package insights as operating guidance",
          why: "Decision systems and playbooks are harder to commoditize than charts alone.",
          durationWeeks: 6,
          deliverable: "Publish an analytics playbook used by 2 partner teams with tracked adoption.",
        },
      ],
      alternatePaths: [
        {
          title: "Analytics Product Manager",
          fitScore: 88,
          transitionMonths: 8,
          whyFit: "The profile already blends analytics, stakeholder alignment, and prioritization.",
          steps: [
            {
              title: "Map analytics requests to product outcomes",
              why: "Start translating reporting requests into product decisions and roadmap impact.",
              durationWeeks: 4,
              deliverable: "Produce a request-to-outcome map covering 10 recurring stakeholder asks.",
            },
            {
              title: "Write experiment-oriented product briefs",
              why: "This builds decision ownership beyond dashboard delivery.",
              durationWeeks: 4,
              deliverable: "Draft 2 product briefs with hypotheses, KPIs, and release tradeoffs.",
            },
            {
              title: "Lead a stakeholder prioritization review",
              why: "Prioritization is core to the target role and showcases transferable judgment.",
              durationWeeks: 5,
              deliverable: "Run 1 prioritization session with a ranked backlog and scoring rubric.",
            },
            {
              title: "Package one end-to-end case study",
              why: "A credible transition story needs a clear narrative from insight to shipped outcome.",
              durationWeeks: 4,
              deliverable: "Publish 1 case study showing problem, tradeoffs, KPI movement, and next steps.",
            },
          ],
        },
        {
          title: "Revenue Operations Manager",
          fitScore: 82,
          transitionMonths: 7,
          whyFit: "Reporting automation and cross-functional communication transfer well into revops.",
          steps: [
            {
              title: "Audit the current revenue reporting chain",
              why: "This identifies the process gaps a revops role is expected to solve.",
              durationWeeks: 4,
              deliverable: "Create a revenue reporting audit with 8 bottlenecks and ownership gaps.",
            },
            {
              title: "Design a funnel health dashboard",
              why: "Revops requires a tighter connection between pipeline metrics and operations changes.",
              durationWeeks: 4,
              deliverable: "Launch 1 funnel dashboard with stage conversion benchmarks and alerts.",
            },
            {
              title: "Standardize handoff rules",
              why: "Operational rigor is a visible differentiator from pure analyst work.",
              durationWeeks: 5,
              deliverable: "Document 1 lead handoff workflow and track compliance for 3 weeks.",
            },
            {
              title: "Present an enablement improvement plan",
              why: "The role benefits from linking insight quality to operator behavior.",
              durationWeeks: 4,
              deliverable: "Present 1 enablement plan with forecasted impact and adoption KPIs.",
            },
          ],
        },
        {
          title: "Business Intelligence Lead",
          fitScore: 86,
          transitionMonths: 6,
          whyFit: "The profile already covers dashboards, reporting automation, and stakeholder communication.",
          steps: [
            {
              title: "Redesign one executive dashboard",
              why: "Executive-ready BI work raises the altitude of current analytics experience.",
              durationWeeks: 4,
              deliverable: "Ship 1 redesigned dashboard with adoption and clarity feedback from 5 users.",
            },
            {
              title: "Define metric governance rules",
              why: "BI leadership depends on standard definitions and trust, not just build speed.",
              durationWeeks: 4,
              deliverable: "Publish a metric dictionary covering 20 KPIs with owners and refresh rules.",
            },
            {
              title: "Create an analytics operations cadence",
              why: "Recurring review loops show readiness for a lead role.",
              durationWeeks: 5,
              deliverable: "Run 3 weekly BI reviews with tracked issue resolution and SLA adherence.",
            },
            {
              title: "Mentor one analytics workflow",
              why: "Lead roles benefit from visible coaching and quality control experience.",
              durationWeeks: 4,
              deliverable: "Document 1 mentoring plan and record 2 workflow quality improvements.",
            },
          ],
        },
        {
          title: "Decision Science Consultant",
          fitScore: 79,
          transitionMonths: 9,
          whyFit: "Insight framing, stakeholder communication, and reporting rigor transfer into consulting work.",
          steps: [
            {
              title: "Package a diagnostic framework",
              why: "Consulting transitions require reusable problem-framing assets, not only dashboards.",
              durationWeeks: 4,
              deliverable: "Create 1 decision diagnostic with 6 assessment dimensions and scoring guidance.",
            },
            {
              title: "Build a client-style recommendations memo",
              why: "Recommendation writing demonstrates judgment and communication under ambiguity.",
              durationWeeks: 4,
              deliverable: "Write 2 recommendations memos with quantified scenarios and next-step options.",
            },
            {
              title: "Prototype a workshop deck",
              why: "Facilitated decision-making is central to consulting credibility.",
              durationWeeks: 5,
              deliverable: "Assemble 1 workshop deck with agenda, prompts, and decision checkpoints.",
            },
            {
              title: "Publish a transition portfolio piece",
              why: "A visible artifact makes the pivot legible to hiring teams or clients.",
              durationWeeks: 4,
              deliverable: "Publish 1 portfolio case showing diagnostic method, findings, and business impact.",
            },
          ],
        },
      ],
      disclaimer:
        "This analysis is directional guidance based on the supplied profile and should be used as a planning aid rather than a guarantee.",
    });

    const report = await buildAnalysisReport({
      sourceType: "manual",
      roleTitle: "Product Manager",
      summary:
        "Product manager leading cross-functional initiatives with analytics, stakeholder communication, and experimentation.",
      skills: ["product management", "data analysis", "communication", "leadership"],
      tools: ["jira", "notion", "sql"],
      tasks: [
        "Define roadmap",
        "Prioritize features",
        "Coordinate engineering and design",
        "Review KPI trends",
      ],
      experienceYears: 5,
      industry: "SaaS",
    });

    expect(report.analysisId).toBeTruthy();
    expect(report.factors).toHaveLength(5);
    expect(report.currentRoadmap.length).toBeGreaterThanOrEqual(4);
    expect(report.alternatePaths).toHaveLength(4);
    expect(report.currentRoadmap[0].title.length).toBeGreaterThan(5);
    expect(Array.isArray(report.currentRoadmap[0].resources)).toBeTruthy();
  });
});
