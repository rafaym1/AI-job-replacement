import { File } from "node:buffer";

import { describe, expect, it } from "vitest";

import { extractResumeText, validateResumeUpload } from "@/lib/profile/extractResume";
import { normalizeProfileUrl } from "@/lib/profile/extractUrl";

describe("resume extraction", () => {
  it("accepts text-like resume formats and extracts content", async () => {
    const file = new File(
      [
        "Senior Data Analyst\nBuilt KPI dashboards in Power BI and automated reporting with SQL and Python for 4 years.",
      ],
      "resume.txt",
      { type: "text/plain" },
    );

    validateResumeUpload(file);
    const result = await extractResumeText(file);

    expect(result.detectedType).toBe("text");
    expect(result.text.toLowerCase()).toContain("data analyst");
    expect(result.text.length).toBeGreaterThan(60);
  });

  it("rejects unsupported binary resume formats", () => {
    const file = new File([new Uint8Array([1, 2, 3, 4, 5])], "resume.exe", {
      type: "application/octet-stream",
    });

    expect(() => validateResumeUpload(file)).toThrow(/Unsupported CV format/i);
  });
});

describe("url normalization", () => {
  it("normalizes URL inputs without protocol", () => {
    const normalized = normalizeProfileUrl("github.com/example-user");
    expect(normalized.startsWith("https://github.com/example-user")).toBeTruthy();
  });

  it("rejects private URLs", () => {
    expect(() => normalizeProfileUrl("http://localhost:3000/profile")).toThrow(/public profile URL/i);
  });
});
