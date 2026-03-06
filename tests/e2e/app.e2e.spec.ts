import { expect, test } from "@playwright/test";

test("landing page renders onboarding steps", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });

  await expect(page.getByRole("heading", { name: /ai career futureproof/i })).toBeVisible();
  await expect(page.getByText("Step 1")).toBeVisible();
  await expect(page.getByText("Step 2")).toBeVisible();
  await expect(page.getByText("Step 3")).toBeVisible();
  await expect(page.getByRole("button", { name: /analyze my career/i })).toBeVisible();
});

test("analysis flow reaches results with 4 alternative paths section", async ({ page, request }) => {
  const createResponse = await request.post("/api/analyze", {
    data: {
      consent: true,
      pastedSummary:
        "I am a data analyst with 4 years of experience using SQL, Python, Tableau, Power BI, Excel, Jira, Notion, stakeholder management, communication, and automation. I build KPI dashboards, run monthly performance reporting, coordinate with product and sales, and present decision memos to leadership.",
    },
  });

  const createPayload = (await createResponse.json()) as { jobId?: string; error?: string; message?: string };
  expect(createResponse.status(), `body=${JSON.stringify(createPayload)}`).toBe(202);
  expect(createPayload.jobId).toBeTruthy();

  const runResponse = await request.post(`/api/analyze/${createPayload.jobId}/run`);
  const runPayload = (await runResponse.json()) as { analysisId?: string; status?: string; error?: string; message?: string };
  expect(runResponse.ok(), `status=${runResponse.status()} body=${JSON.stringify(runPayload)}`).toBeTruthy();
  expect(runPayload.status).toBe("completed");
  expect(runPayload.analysisId).toBeTruthy();

  await page.goto(`/results/${runPayload.analysisId}`);

  await expect(page.getByRole("heading", { name: /explore 4 alternative career paths/i })).toBeVisible();
  await expect(page.getByRole("region", { name: /alternative career path explorer/i })).toBeVisible();
});
