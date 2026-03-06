import { expect, test } from "@playwright/test";

test("analyze button gives actionable response or navigates", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });

  // Default mode is URL, so empty submit should show visible validation.
  await page.getByRole("button", { name: /Analyze My Career/i }).click();
  await expect(page.getByText(/portfolio\/linkedin url is required/i)).toBeVisible();

  // Fill URL and submit. Depending on URL accessibility in environment,
  // either route to results directly or request pasted summary.
  await page.getByPlaceholder(/linkedin, portfolio, or github url/i).fill("https://example.com");
  await page.getByRole("button", { name: /Analyze My Career/i }).click();
  await expect(page.getByText(/analysis progress/i)).toBeVisible();
  await expect(
    page.getByText(/creating analysis job|fetching url content|extracting profile with gemini|generating analysis with gemini/i),
  ).toBeVisible({ timeout: 15000 });

  const landedOnResults = await page
    .waitForURL(/\/results\//, { timeout: 30000 })
    .then(() => true)
    .catch(() => false);

  if (!landedOnResults) {
    const summary = page.locator("textarea.summary-hint-input");
    await expect(summary).toBeVisible();
    await summary.fill(
      "I am a data analyst with more than four years of experience in SQL, Python, Tableau, Power BI, Excel, communication, and stakeholder management. I build dashboards, automate reporting, and deliver weekly business insights to leadership teams.",
    );

    await page.getByRole("button", { name: /Analyze My Career/i }).click();
    await expect(page).toHaveURL(/\/results\//, { timeout: 30000 });
  }

  await expect(page.getByRole("heading", { name: /AI Replaceability Analysis/i })).toBeVisible();
});
