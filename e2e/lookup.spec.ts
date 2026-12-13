import { SCENARIOS } from "../prisma/seed-data";
import { alertOf, expect, lookup, test } from "./helpers";

test.describe("lookup (no login)", () => {
  test("shows the order with a per-item eligibility and the reason", async ({ page }) => {
    await lookup(page, "personalised");
    const engraved = page.getByTestId("item-WT-ENG-01");
    await expect(engraved).toContainText("No");
    await expect(engraved).toContainText("personalised");
    await expect(page.getByTestId("item-WS-LTH-20")).toContainText("Yes");
    await expect(page.getByRole("link", { name: "Withdraw from contract here" })).toBeVisible();
  });

  test("shows the same message for a wrong email and an unknown order (no order enumeration)", async ({ page }) => {
    const s = SCENARIOS.inside_recent;
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Order number").fill(s.orderNumber);
    await page.getByLabel("Email address used for the order").fill("someone.else@example.com");
    await page.getByRole("button", { name: "Find my order" }).click();
    const wrongEmail = await alertOf(page).innerText();

    await page.getByLabel("Order number").fill("#999999");
    await page.getByLabel("Email address used for the order").fill(s.email);
    await page.getByRole("button", { name: "Find my order" }).click();
    await expect(alertOf(page)).toHaveText(wrongEmail);
    await expect(page).toHaveURL(/\/$/);
  });

  test("is rate-limited per client", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    for (let i = 0; i < 10; i++) {
      await page.getByLabel("Order number").fill(`#${900000 + i}`);
      await page.getByLabel("Email address used for the order").fill("nobody@example.com");
      // One round trip per attempt: wait for the server action's response before the next one.
      await Promise.all([
        page.waitForResponse((r) => r.request().method() === "POST"),
        page.getByRole("button", { name: "Find my order" }).click(),
      ]);
      await expect(alertOf(page)).toContainText("could not find");
      await expect(page.getByLabel("Order number")).toHaveValue("");
    }
    await page.getByLabel("Order number").fill(SCENARIOS.inside_recent.orderNumber);
    await page.getByLabel("Email address used for the order").fill(SCENARIOS.inside_recent.email);
    await page.getByRole("button", { name: "Find my order" }).click();
    await expect(alertOf(page)).toContainText("Too many attempts");
    await expect(page).toHaveURL(/\/$/);
  });

  test("the window: inside, last day, just expired, weekend roll-over, long expired", async ({ page }) => {
    await lookup(page, "inside_recent");
    await expect(page.getByTestId("window-end")).toContainText("You can withdraw until the end of");

    await lookup(page, "boundary_last_day");
    await expect(page.getByTestId("window-end")).toContainText("You can withdraw until the end of");
    await expect(page.getByRole("link", { name: "Withdraw from contract here" })).toBeVisible();

    await lookup(page, "boundary_expired");
    await expect(page.getByTestId("window-end")).toContainText("ended at the end of");
    await expect(page.getByRole("link", { name: "Withdraw from contract here" })).toHaveCount(0);
    await expect(page.getByTestId("item-SN-WHT-42")).toContainText("14-day withdrawal period");

    await lookup(page, "weekend_extended");
    await expect(page.getByText("weekend or public holiday")).toBeVisible();
    await expect(page.getByRole("link", { name: "Withdraw from contract here" })).toBeVisible();

    await lookup(page, "outside_90_days");
    await expect(page.getByRole("link", { name: "Withdraw from contract here" })).toHaveCount(0);
  });

  test("an undelivered order can already be withdrawn from", async ({ page }) => {
    await lookup(page, "undelivered");
    await expect(page.getByText("has not been fully delivered yet")).toBeVisible();
    await expect(page.getByRole("link", { name: "Withdraw from contract here" })).toBeVisible();
  });

  test("digital content: excluded only when consent, acknowledgement and supply start are all recorded", async ({ page }) => {
    await lookup(page, "digital_waived");
    await expect(page.getByTestId("item-EB-GUIDE")).toContainText("No");
    await expect(page.getByTestId("item-EB-GUIDE")).toContainText("Digital content");
    await lookup(page, "digital_partial");
    await expect(page.getByTestId("item-SW-PRO-1Y")).toContainText("Yes");
  });

  test("final sale alone does not remove the right, and the shopper sees no warning about it", async ({ page }) => {
    await lookup(page, "final_sale");
    const jacket = page.getByTestId("item-JK-CLR-L");
    await expect(jacket).toContainText("Yes");
    await expect(jacket).not.toContainText(/final sale/i);
  });
});
