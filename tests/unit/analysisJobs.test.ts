import { describe, expect, it } from "vitest";

import { getAnalysisJobProgressTemplate } from "@/lib/analysisJobs";

describe("getAnalysisJobProgressTemplate", () => {
  it("maps resume jobs to upload-aware progress milestones", () => {
    const progress = getAnalysisJobProgressTemplate("resume");

    expect(progress.created).toBe(35);
    expect(progress.extracted).toBe(50);
    expect(progress.analyzed).toBe(85);
    expect(progress.saved).toBe(96);
    expect(progress.completed).toBe(100);
  });

  it("maps URL jobs to fetch-aware progress milestones", () => {
    const progress = getAnalysisJobProgressTemplate("url");

    expect(progress.created).toBe(10);
    expect(progress.fetched).toBe(25);
    expect(progress.extracted).toBe(50);
    expect(progress.completed).toBe(100);
  });
});
