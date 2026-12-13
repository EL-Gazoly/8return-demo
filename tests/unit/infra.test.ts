import { describe, expect, it } from "vitest";
import { checkRateLimit, resetRateLimits } from "@/server/rate-limit";
import { signSession, verifySession } from "@/server/session";
import { verifyBasicAuth } from "@/server/ops-auth";
import { buildAcknowledgementEmail } from "@/server/email";

describe("lookup rate limit", () => {
  it("allows up to max attempts per window, then blocks with a retry hint", () => {
    resetRateLimits();
    const limit = { max: 3, windowMs: 60_000 };
    const t = 1_000_000;
    expect([1, 2, 3].map(() => checkRateLimit("ip", limit, t).ok)).toEqual([true, true, true]);
    const blocked = checkRateLimit("ip", limit, t + 1000);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(59);
  });

  it("is per key and resets after the window", () => {
    resetRateLimits();
    const limit = { max: 1, windowMs: 1000 };
    expect(checkRateLimit("a", limit, 0).ok).toBe(true);
    expect(checkRateLimit("a", limit, 10).ok).toBe(false);
    expect(checkRateLimit("b", limit, 10).ok).toBe(true);
    expect(checkRateLimit("a", limit, 1001).ok).toBe(true);
  });
});

describe("order session cookie", () => {
  const secret = "s".repeat(40);
  it("round-trips, expires, and detects tampering", () => {
    const token = signSession("order-1", secret, 0);
    expect(verifySession(token, secret, 1000)).toBe("order-1");
    expect(verifySession(token, secret, 31 * 60 * 1000)).toBeNull();
    expect(verifySession(token, "x".repeat(40), 1000)).toBeNull();
    const [body, sig] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ o: "order-2", exp: 9_999_999_999 })).toString("base64url");
    expect(verifySession(`${forged}.${sig}`, secret, 1000)).toBeNull();
    expect(verifySession(`${body}.`, secret, 1000)).toBeNull();
    expect(verifySession("garbage", secret, 1000)).toBeNull();
  });
});

describe("ops basic auth", () => {
  const expected = { user: "ops", password: "secret-pass" };
  const header = (s: string) => `Basic ${Buffer.from(s).toString("base64")}`;
  it("accepts only the exact credentials", () => {
    expect(verifyBasicAuth(header("ops:secret-pass"), expected)).toBe("ops");
    expect(verifyBasicAuth(header("ops:wrong"), expected)).toBeNull();
    expect(verifyBasicAuth(header("root:secret-pass"), expected)).toBeNull();
    expect(verifyBasicAuth(null, expected)).toBeNull();
    expect(verifyBasicAuth("Bearer abc", expected)).toBeNull();
    expect(verifyBasicAuth(header("nocolon"), expected)).toBeNull();
  });
});

describe("acknowledgement email (Art. 11a(4))", () => {
  const w = {
    id: "abcdef12-0000-0000-0000-000000000000",
    submittedAt: new Date("2026-06-10T22:30:00Z"),
    customerName: "Anna <b>Schmidt</b>",
    confirmationEmail: "anna@example.com",
    reasonCode: null,
    locale: "de-DE",
    timeZone: "Europe/Berlin",
    order: { orderNumber: "#1001" },
    items: [{ quantity: 2, orderItem: { title: "T-shirt", sku: "TS-1" } }],
  };
  it("repeats the full declaration with date and time of submission, in the shopper's zone and UTC", () => {
    const mail = buildAcknowledgementEmail(w);
    expect(mail.to).toBe("anna@example.com");
    expect(mail.text).toContain("#1001");
    expect(mail.text).toContain("2 x T-shirt (TS-1)");
    expect(mail.text).toContain("anna@example.com");
    expect(mail.text).toContain("2026-06-10 22:30 UTC");
    expect(mail.text).toMatch(/11\. Juni 2026/); // 00:30 local: next calendar day in Berlin
    expect(mail.text).toContain("ABCDEF12");
    expect(mail.text).not.toContain("Reason");
  });
  it("escapes HTML in user-provided values", () => {
    expect(buildAcknowledgementEmail(w).html).toContain("Anna &lt;b&gt;Schmidt&lt;/b&gt;");
  });
  it("includes the optional reason only when given", () => {
    expect(buildAcknowledgementEmail({ ...w, reasonCode: "damaged" }).text).toContain("Arrived damaged");
  });
});
