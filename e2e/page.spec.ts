import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("opens with an answer and no errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("This deal returns 2.8 times the money.");
  await expect(page.locator("canvas")).toHaveCount(0);
  await page.keyboard.press("Tab");
  await expect(page.locator("canvas")).toBeVisible({ timeout: 15000 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
  expect(errors).toEqual([]);
});

test("passes the automated accessibility checks", async ({ page }) => {
  await page.goto("/");
  for (const s of await page.locator("summary").all()) await s.click();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" | ")}`)).toEqual([]);
});

test("a higher price lowers the return", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Purchase price, times EBITDA").fill("14");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/returns 1\.\d times/);
});

test("every sample deal loads, and moving through it changes the block", async ({ page }) => {
  await page.goto("/");
  for (const name of ["Grow fast", "Pay down debt", "Buy and build"]) {
    await page.getByRole("button", { name }).click();
    const senior = page.locator("header dd").nth(2);
    const before = await senior.textContent();
    await page.getByLabel("Move through the deal").fill("5");
    await expect(senior).not.toHaveText(before ?? "");
  }
});

test("a bad year breaks the loans, and a good one does not", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Sales fall by").fill("5");
  await expect(page.getByText("The loans hold.")).toBeVisible();
  await page.getByLabel("Sales fall by").fill("50");
  await expect(page.getByText(/The loan limit breaks in year 2/)).toBeVisible();
});

test("a copied link opens the same deal", async ({ page, context }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Grow fast" }).click();
  await page.getByLabel("Exit price, times EBITDA").fill("9");
  const line = await page.getByRole("heading", { level: 1 }).textContent();
  await page.getByRole("button", { name: "Copy a link" }).click();
  const other = await context.newPage();
  await other.goto(await page.evaluate(() => navigator.clipboard.readText()));
  await expect(other.getByRole("heading", { level: 1 })).toHaveText(line ?? "");
});

test("a damaged link still opens a working page", async ({ page }) => {
  await page.goto('/#{"entry":"free","name":5}');
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/returns/);
});

test("the Excel model downloads", async ({ page }) => {
  await page.goto("/");
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download the Excel model" }).click()]);
  expect(file.suggestedFilename()).toBe("fairlead-home-services-model.xlsx");
});
