import { test as base, expect, type APIRequestContext, type Browser, type Page } from "@playwright/test";
import { SCENARIOS, type ScenarioKey } from "../prisma/seed-data";
import { E2E_BASE_URL, E2E_OPS_PASSWORD, E2E_OPS_USER } from "./env";

const octet = () => 1 + Math.floor(Math.random() * 254);

/** Every test gets its own client IP so the per-IP lookup rate limit never couples tests together. */
export const test = base.extend({
  context: async ({ context }, provide) => {
    await context.setExtraHTTPHeaders({ "x-forwarded-for": `10.${octet()}.${octet()}.${octet()}` });
    await provide(context);
  },
});
export { expect };

export const opsCredentials = { username: E2E_OPS_USER, password: E2E_OPS_PASSWORD };

export async function lookup(page: Page, key: ScenarioKey): Promise<void> {
  const s = SCENARIOS[key];
  await page.goto("/");
  await page.waitForLoadState("networkidle"); // let React hydrate before using the server-action form
  await page.getByLabel("Order number").fill(s.orderNumber);
  await page.getByLabel("Email address used for the order").fill(s.email);
  await page.getByRole("button", { name: "Find my order" }).click();
  await expect(page).toHaveURL(/\/order$/);
  await expect(page.getByRole("heading", { name: `Order ${s.orderNumber}` })).toBeVisible();
}

export interface WithdrawalChoices {
  /** SKU -> quantity */
  items: Record<string, number>;
  reason?: string;
}

/** From the order page: "Withdraw from contract here" -> fill step 1 -> "Review" (stops before confirming). */
export async function fillStatement(page: Page, choices: WithdrawalChoices): Promise<void> {
  await page.getByRole("link", { name: "Withdraw from contract here" }).click();
  await expect(page).toHaveURL(/\/withdraw$/);
  for (const [sku, qty] of Object.entries(choices.items)) {
    await page.getByTestId(`wizard-item-${sku}`).getByRole("spinbutton").fill(String(qty));
  }
  if (choices.reason) await page.getByLabel(/^Reason/).selectOption({ label: choices.reason });
  await page.getByRole("button", { name: "Review your withdrawal" }).click();
  await expect(page.getByRole("heading", { name: "Check your withdrawal statement" })).toBeVisible();
}

export async function confirmWithdrawal(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Confirm withdrawal", exact: true }).click();
}

/** Complete shopper flow in the given page; lands on the status page. */
export async function withdraw(page: Page, key: ScenarioKey, choices: WithdrawalChoices): Promise<void> {
  await lookup(page, key);
  await fillStatement(page, choices);
  await confirmWithdrawal(page);
  await expect(page).toHaveURL(/\/status\?submitted=/);
}

/** Same, in a throw-away browser context (so the caller's page keeps its own cookies/credentials). */
export async function withdrawInNewContext(browser: Browser, key: ScenarioKey, choices: WithdrawalChoices): Promise<void> {
  const context = await browser.newContext({
    baseURL: E2E_BASE_URL,
    locale: "en-GB",
    timezoneId: "Europe/Berlin",
    extraHTTPHeaders: { "x-forwarded-for": `10.${octet()}.${octet()}.${octet()}` },
  });
  try {
    await withdraw(await context.newPage(), key, choices);
  } finally {
    await context.close();
  }
}

export interface OutboxEmail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export async function outbox(request: APIRequestContext): Promise<OutboxEmail[]> {
  const res = await request.get("/api/dev/outbox");
  expect(res.ok()).toBe(true);
  return (await res.json()) as OutboxEmail[];
}

export async function setEmailOutage(request: APIRequestContext, failing: boolean): Promise<void> {
  const res = await request.post("/api/dev/email-outage", { data: { failing } });
  expect(res.ok()).toBe(true);
}

/** The app's own alert region (Next.js adds a route-announcer element that also has role="alert"). */
export const alertOf = (page: Page) => page.locator('[role="alert"]:not(#__next-route-announcer__)');
