import path from "node:path";
import { SCENARIOS } from "../prisma/seed-data";
import { confirmWithdrawal, expect, fillStatement, lookup, opsCredentials, test, withdrawInNewContext } from "./helpers";

const OUT = path.join(__dirname, "..", "docs", "screenshots");
const shot = (name: string) => path.join(OUT, `${name}.png`);

test.use({ viewport: { width: 1180, height: 820 } });

test("shopper flow", async ({ page }) => {
  await page.goto("/");
  await page.screenshot({ path: shot("01-lookup") });

  await lookup(page, "personalised");
  await page.screenshot({ path: shot("02-order-eligibility"), fullPage: true });

  await fillStatement(page, { items: { "WS-LTH-20": 1 }, reason: "Changed my mind" });
  await page.screenshot({ path: shot("04-confirm-withdrawal"), fullPage: true });
  await page.getByRole("button", { name: "Back" }).click();
  await page.screenshot({ path: shot("03-withdraw-statement"), fullPage: true });
  await page.getByRole("button", { name: "Review your withdrawal" }).click();
  await confirmWithdrawal(page);
  await expect(page.getByText("Your withdrawal was received.")).toBeVisible();
  await page.screenshot({ path: shot("05-status-submitted"), fullPage: true });
});

test.describe("ops", () => {
  test.use({ httpCredentials: opsCredentials, viewport: { width: 1480, height: 900 } });

  test("queue and audit log", async ({ page, browser }) => {
    await withdrawInNewContext(browser, "final_sale", { items: { "JK-CLR-L": 1 }, reason: "Wrong size or fit" });
    await page.goto("/ops");
    await expect(page.getByTestId("ops-row").first()).toBeVisible();
    await page.screenshot({ path: shot("06-ops-queue"), fullPage: true });
    await page.goto(`/ops/audit?order=${encodeURIComponent(SCENARIOS.withdrawn_return_created.orderNumber)}`);
    await expect(page.getByTestId("audit-row").first()).toBeVisible();
    await page.screenshot({ path: shot("07-audit-log"), fullPage: true });
  });
});
