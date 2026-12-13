import { SCENARIOS } from "../prisma/seed-data";
import {
  alertOf, confirmWithdrawal, expect, fillStatement, lookup, outbox, setEmailOutage, test, withdraw,
} from "./helpers";

test.describe("withdrawal: two steps", () => {
  test("withdraw -> review -> confirm: shows date and time on screen and emails the full declaration", async ({ page, request }) => {
    const s = SCENARIOS.inside_recent;
    await lookup(page, "inside_recent");
    await page.getByRole("link", { name: "Withdraw from contract here" }).click();

    // Step 1 is prefilled; the reason is optional.
    await expect(page.getByLabel("Your name")).toHaveValue(s.name);
    await expect(page.getByLabel("Send the confirmation to")).toHaveValue(s.email);
    await expect(page.getByText("(optional)")).toBeVisible();
    await page.getByTestId("wizard-item-JN-IND-32").getByRole("spinbutton").fill("1");

    // Without choosing anything we cannot continue; with a reason left empty we can.
    await page.getByTestId("wizard-item-JN-IND-32").getByRole("spinbutton").fill("0");
    await page.getByRole("button", { name: "Review your withdrawal" }).click();
    await expect(alertOf(page)).toContainText("at least one item");
    await page.getByTestId("wizard-item-JN-IND-32").getByRole("spinbutton").fill("1");
    await page.getByRole("button", { name: "Review your withdrawal" }).click();

    // Step 2: nothing is persisted yet, the statement is shown for checking.
    await expect(page.getByTestId("review-name")).toHaveText(s.name);
    await expect(page.getByTestId("review-email")).toHaveText(s.email);
    await expect(page.getByText("1 × Straight jeans, indigo, 32")).toBeVisible();
    await expect(page.getByText("None given")).toBeVisible();
    await expect(page.getByRole("button", { name: "Confirm withdrawal", exact: true })).toBeVisible();

    await confirmWithdrawal(page);
    await expect(page).toHaveURL(/\/status\?submitted=/);
    await expect(page.getByText("Your withdrawal was received.")).toBeVisible();
    // Date and time on screen, in the shopper's own time zone (Europe/Berlin in this context).
    await expect(page.getByTestId("submitted-at")).toContainText(/\d{1,2}:\d{2}:\d{2}.*(GMT|CET|CEST|MEZ|MESZ)/);
    await expect(page.getByTestId("withdrawal-card")).toContainText("Confirmation sent");

    const mails = (await outbox(request)).filter((m) => m.subject.includes(s.orderNumber));
    expect(mails.length).toBeGreaterThan(0);
    const mail = mails[mails.length - 1];
    expect(mail.to).toBe(s.email);
    expect(mail.text).toContain("acknowledgement of receipt");
    expect(mail.text).toContain(`Name: ${s.name}`);
    expect(mail.text).toContain("1 x Straight jeans, indigo, 32 (JN-IND-32)");
    expect(mail.text).toMatch(/Submitted on: .+\d{2}:\d{2}:\d{2}/);
    expect(mail.text).toMatch(/\(\d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC\)/);
  });

  test("the time is shown, and emailed, in the shopper's locale and time zone", async ({ browser, request }) => {
    const context = await browser.newContext({ locale: "de-DE", timezoneId: "Asia/Tokyo", extraHTTPHeaders: { "x-forwarded-for": "10.77.7.7" } });
    const page = await context.newPage();
    await withdraw(page, "delivered_today", { items: { "SN-WHT-42": 1 }, reason: "Wrong size or fit" });
    const shown = await page.getByTestId("submitted-at").innerText();
    expect(shown).toMatch(/GMT\+9/);
    expect(shown).toMatch(/(Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag)/);
    const mails = (await outbox(request)).filter((m) => m.subject.includes(SCENARIOS.delivered_today.orderNumber));
    expect(mails[mails.length - 1].text).toMatch(/GMT\+9/);
    await context.close();
  });

  test("personalised items cannot be selected", async ({ page }) => {
    await lookup(page, "personalised");
    await page.getByRole("link", { name: "Withdraw from contract here" }).click();
    await expect(page.getByTestId("wizard-item-WT-ENG-01")).toContainText("Not available");
    await expect(page.getByTestId("wizard-item-WT-ENG-01").getByRole("spinbutton")).toHaveCount(0);
  });

  test("partial withdrawals: withdraw part of a quantity, then the rest; the remainder is tracked", async ({ page }) => {
    await withdraw(page, "multi_quantity", { items: { "WB-STL-750": 2 } });
    await page.getByRole("link", { name: "Back to your order" }).click();
    const bottles = page.getByTestId("item-WB-STL-750");
    await expect(bottles).toContainText("2 already withdrawn");
    await expect(bottles).toContainText("2 left");
    await expect(page.getByTestId("item-TS-BLK-M")).toContainText("Yes");

    await fillStatement(page, { items: { "WB-STL-750": 2 } });
    await confirmWithdrawal(page);
    await expect(page).toHaveURL(/\/status\?submitted=/);
    await expect(page.getByTestId("withdrawal-card")).toHaveCount(2);

    await page.getByRole("link", { name: "Back to your order" }).click();
    await expect(page.getByTestId("item-WB-STL-750")).toContainText("Already withdrawn from in full");
  });

  test("a repeat attempt shows the existing withdrawal instead of creating another", async ({ page, context }) => {
    await lookup(page, "inside_one_item");
    await fillStatement(page, { items: { "SN-WHT-42": 1 } }); // tab A: stops on the review step

    const other = await context.newPage(); // tab B (same session) withdraws first
    await other.goto("/order");
    await fillStatement(other, { items: { "SN-WHT-42": 1 } });
    await confirmWithdrawal(other);
    await expect(other).toHaveURL(/\/status\?submitted=/);
    await other.close();

    await confirmWithdrawal(page); // tab A confirms the same quantity again
    await expect(page).toHaveURL(/\/status\?existing=/);
    await expect(page.getByTestId("existing-banner")).toContainText("already withdrawn");
    await expect(page.getByTestId("withdrawal-card")).toHaveCount(1);
  });

  test("an undelivered order can be withdrawn from before delivery", async ({ page }) => {
    await withdraw(page, "undelivered", { items: { "TS-BLK-M": 1 } });
    await expect(page.getByTestId("withdrawal-card")).toContainText("Confirmation sent");
  });

  test("when the confirmation email fails the withdrawal stands, and the shopper can retry", async ({ page, request }) => {
    await setEmailOutage(request, true);
    try {
      await withdraw(page, "inside_multi", { items: { "TS-BLK-M": 1 }, reason: "Changed my mind" });
      const card = page.getByTestId("withdrawal-card");
      await expect(page.getByText("Your withdrawal was received.")).toBeVisible();
      await expect(card).toContainText("We could not send your confirmation email yet");
      await expect(card).toContainText("Your withdrawal is valid");
      await expect(card).toContainText("Submitted");

      await setEmailOutage(request, false);
      await card.getByRole("button", { name: "Send the confirmation email again" }).click();
      await expect(card).toContainText("Confirmation sent");
      await expect(card.getByText("We could not send your confirmation email yet")).toHaveCount(0);
    } finally {
      await setEmailOutage(request, false);
    }
  });

  test("the status page needs the lookup first (no direct access)", async ({ page }) => {
    await page.goto("/status");
    await expect(page).toHaveURL(/\/$/);
  });
});
