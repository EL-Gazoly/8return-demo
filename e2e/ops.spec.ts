import { SCENARIOS } from "../prisma/seed-data";
import { expect, lookup, opsCredentials, setEmailOutage, test, withdrawInNewContext } from "./helpers";

test.describe("ops without credentials", () => {
  test("is not reachable", async ({ playwright, baseURL }) => {
    const anon = await playwright.request.newContext({ baseURL });
    expect((await anon.get("/ops")).status()).toBe(401);
    expect((await anon.get("/ops/audit")).status()).toBe(401);
    await anon.dispose();
  });
});

test.describe("ops queue", () => {
  test.use({ httpCredentials: opsCredentials });
  const row = (page: import("@playwright/test").Page, order: string) =>
    page.locator(`[data-testid="ops-row"][data-order="${order}"]`);

  test.beforeEach(async ({ request }) => {
    await setEmailOutage(request, false);
  });

  test("lists date, items, reason, statuses and the refund deadline with its caveat", async ({ page, browser }) => {
    await withdrawInNewContext(browser, "partial_delivery", { items: { "TS-BLK-M": 1 }, reason: "Arrived damaged" });
    await page.goto("/ops");
    const r = row(page, SCENARIOS.partial_delivery.orderNumber);
    await expect(r).toContainText("1 × Organic cotton T-shirt");
    await expect(r).toContainText("Arrived damaged");
    await expect(r).toContainText("Withdrawal: Confirmation sent");
    await expect(r).toContainText("No return yet");
    await expect(r.getByTestId("refund-due")).toContainText(/\d{1,2} \w+ \d{4}/);
    await expect(r).toContainText("14 days from withdrawal");
    await expect(r).toContainText("proof of dispatch");
    // The three seeded states are there too.
    await expect(row(page, "#1017")).toContainText("Withdrawal: Submitted");
    await expect(row(page, "#1018")).toContainText("Return: Return created");
    await expect(row(page, "#1019")).toContainText("Return: Received");
  });

  test("shows the final-sale flag and note, which never blocks the withdrawal", async ({ page, browser }) => {
    await withdrawInNewContext(browser, "final_sale", { items: { "JK-CLR-L": 1 } });
    await page.goto("/ops");
    const r = row(page, SCENARIOS.final_sale.orderNumber);
    await expect(r.getByTestId("final-sale-flag")).toBeVisible();
    await expect(r.getByTestId("final-sale-note")).toContainText("statutory right of withdrawal still applies");
    await expect(r).toContainText("Withdrawal: Confirmation sent");
  });

  test("retry a failed confirmation email, create a label, then received -> refunded (forward only)", async ({ page }) => {
    await page.goto("/ops");
    const r = row(page, "#1017");
    await expect(r.getByTestId("email-error")).toContainText("Email failed");
    await r.getByRole("button", { name: "Retry email" }).click();
    await expect(r).toContainText("Withdrawal: Confirmation sent");

    await r.getByRole("button", { name: "Create return label" }).click();
    await expect(r).toContainText("Return: Return created");
    await expect(r.getByRole("button", { name: "Create return label" })).toHaveCount(0);
    await expect(r.getByRole("button", { name: "Mark refunded" })).toHaveCount(0); // cannot skip "received"

    await r.getByRole("link", { name: "View label" }).click();
    await expect(page.getByTestId("tracking-code")).toContainText("MOCK-");
    await page.goBack();

    await r.getByRole("button", { name: "Mark received" }).click();
    await expect(r).toContainText("Return: Received");
    await r.getByRole("button", { name: "Mark refunded" }).click();
    await expect(r).toContainText("Return: Refunded");
    await expect(r.getByRole("button")).toHaveCount(0); // terminal: nothing left to do
  });

  test("rejecting a return needs a reason; the withdrawal stays on record", async ({ page, browser }) => {
    await page.goto("/ops");
    const r = row(page, "#1018");
    await r.getByText("Reject return…").click();
    const reason = r.getByLabel("Reason (required)");
    await r.getByRole("button", { name: "Reject return", exact: true }).click();
    expect(await reason.evaluate((el: HTMLInputElement) => el.checkValidity())).toBe(false);
    await expect(r).toContainText("Return: Return created"); // nothing happened

    await reason.fill("Item worn and washed, not just inspected");
    await r.getByRole("button", { name: "Reject return", exact: true }).click();
    await expect(r.getByTestId("rejection-reason")).toContainText("Item worn and washed");
    await expect(r).toContainText("Return: Rejected");
    await expect(r).toContainText("Withdrawal: Confirmation sent"); // the withdrawal stands
    await expect(r.getByRole("button", { name: "Mark received" })).toHaveCount(0);

    // The shopper still sees the withdrawal, and why the goods were rejected.
    const ctx = await browser.newContext({ baseURL: page.url().split("/ops")[0], extraHTTPHeaders: { "x-forwarded-for": "10.9.9.9" } });
    const shopper = await ctx.newPage();
    await lookup(shopper, "withdrawn_return_created");
    await shopper.getByRole("link", { name: /Track your withdrawal/ }).click();
    await expect(shopper.getByTestId("withdrawal-card")).toContainText("Confirmation sent");
    await expect(shopper.getByTestId("withdrawal-card")).toContainText("rejected the return");
    await expect(shopper.getByTestId("withdrawal-card")).toContainText("Item worn and washed");
    await ctx.close();
  });

  test("marks a received return as refunded", async ({ page }) => {
    await page.goto("/ops");
    const r = row(page, "#1019");
    await r.getByRole("button", { name: "Mark refunded" }).click();
    await expect(r).toContainText("Return: Refunded");
  });
});

test.describe("audit log", () => {
  test.use({ httpCredentials: opsCredentials });

  test("lists status changes with actor and timestamp, filterable by order", async ({ page }) => {
    await page.goto("/ops/audit");
    const all = await page.getByTestId("audit-row").count();
    expect(all).toBeGreaterThan(8);

    await page.getByLabel("Filter by order number").fill("1018");
    await page.getByRole("button", { name: "Filter" }).click();
    const rows = page.getByTestId("audit-row");
    await expect(rows.first()).toContainText("#1018");
    expect(await rows.count()).toBeLessThan(all);
    for (const text of await rows.allInnerTexts()) expect(text).toContain("#1018");
    const body = (await rows.allInnerTexts()).join("\n");
    expect(body).toMatch(/\(new\) → Submitted[\s\S]*shopper/);
    expect(body).toMatch(/Submitted → Confirmation sent[\s\S]*system/);
    expect(body).toMatch(/\(new\) → Return created[\s\S]*ops:ops/);
    await expect(rows.first().locator("time")).toHaveAttribute("datetime", /\d{4}-\d{2}-\d{2}T/);
  });

  test("says so when the order does not exist", async ({ page }) => {
    await page.goto("/ops/audit?order=%23424242");
    await expect(page.getByTestId("audit-empty")).toContainText("#424242");
    await expect(page.getByTestId("audit-row")).toHaveCount(0);
  });
});
