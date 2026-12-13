import { describe, expect, it } from "vitest";
import { type AssessableItem, type AssessableOrder, assessOrder, isDigitalWaived } from "@/domain/eligibility";
import { REASON_CODES, lookupSchema, normalizeOrderNumber, submitWithdrawalSchema } from "@/domain/schemas";

const OPTS = { timeZone: "Europe/Brussels" } as const;
const DELIVERED = new Date("2026-06-01T08:00:00Z"); // window ends Mon 15 Jun 2026 (Brussels)
const INSIDE = new Date("2026-06-10T10:00:00Z");
const OUTSIDE = new Date("2026-06-20T10:00:00Z");

function item(over: Partial<AssessableItem> = {}): AssessableItem {
  return {
    id: "i1",
    quantity: 1,
    deliveredAt: DELIVERED,
    isDigital: false,
    digitalConsentAt: null,
    digitalAcknowledgedAt: null,
    digitalSupplyStartedAt: null,
    isPersonalised: false,
    isFinalSale: false,
    finalSaleNote: null,
    ...over,
  };
}
const order = (items: AssessableItem[], status: AssessableOrder["status"] = "delivered"): AssessableOrder => ({
  status,
  items,
});
const none = new Map<string, number>();

describe("rule: personalised items are excluded", () => {
  it("excludes a personalised item but not the rest of the order", () => {
    const a = assessOrder(order([item({ id: "p", isPersonalised: true }), item({ id: "n" })]), none, INSIDE, OPTS);
    expect(a.items[0]).toMatchObject({ eligible: false, reason: "personalised" });
    expect(a.items[1]).toMatchObject({ eligible: true, reason: null });
    expect(a.anyEligible).toBe(true);
  });
});

describe("rule: digital content is excluded only if consent, acknowledgement and supply start are ALL recorded", () => {
  const t = new Date("2026-06-01T07:00:00Z");
  const combos: Array<[boolean, boolean, boolean]> = [];
  for (const c of [false, true]) for (const a of [false, true]) for (const s of [false, true]) combos.push([c, a, s]);

  it.each(combos)("consent=%s acknowledgement=%s supplyStarted=%s", (consent, ack, supply) => {
    const digital = item({
      isDigital: true,
      digitalConsentAt: consent ? t : null,
      digitalAcknowledgedAt: ack ? t : null,
      digitalSupplyStartedAt: supply ? t : null,
    });
    const allThree = consent && ack && supply;
    expect(isDigitalWaived(digital)).toBe(allThree);
    const [r] = assessOrder(order([digital]), none, INSIDE, OPTS).items;
    expect(r.eligible).toBe(!allThree);
    expect(r.reason).toBe(allThree ? "digital_content_waived" : null);
    expect(r.digitalExclusionNotApplicable).toBe(!allThree);
  });

  it("never excludes a non-digital item, even if those timestamps happen to be set", () => {
    const physical = item({ isDigital: false, digitalConsentAt: t, digitalAcknowledgedAt: t, digitalSupplyStartedAt: t });
    expect(assessOrder(order([physical]), none, INSIDE, OPTS).items[0].eligible).toBe(true);
  });
});

describe("rule: final sale alone never removes the right; ops see the flag and note", () => {
  it("keeps a final-sale item eligible and exposes flag and note", () => {
    const [r] = assessOrder(
      order([item({ isFinalSale: true, finalSaleNote: "Clearance" })]),
      none,
      INSIDE,
      OPTS,
    ).items;
    expect(r.eligible).toBe(true);
    expect(r.reason).toBeNull();
    expect(r.isFinalSale).toBe(true);
    expect(r.finalSaleNote).toBe("Clearance");
  });
});

describe("rule: the window and delivery", () => {
  it("excludes everything after the window has ended", () => {
    const a = assessOrder(order([item({ id: "a" }), item({ id: "b" })]), none, OUTSIDE, OPTS);
    expect(a.items.every((i) => i.reason === "window_expired")).toBe(true);
    expect(a.anyEligible).toBe(false);
  });

  it("allows withdrawal before delivery", () => {
    const a = assessOrder(order([item({ deliveredAt: null })], "shipped"), none, INSIDE, OPTS);
    expect(a.window.state).toBe("not_started");
    expect(a.items[0].eligible).toBe(true);
  });

  it("uses the LAST item's delivery for every item in the order", () => {
    const late = new Date("2026-06-08T08:00:00Z"); // window ends 22 Jun
    const a = assessOrder(order([item({ id: "a" }), item({ id: "b", deliveredAt: late })]), none, OUTSIDE, OPTS);
    expect(a.items.every((i) => i.eligible)).toBe(true);
  });

  it("excludes a cancelled order", () => {
    const a = assessOrder(order([item()], "cancelled"), none, INSIDE, OPTS);
    expect(a.items[0].reason).toBe("order_cancelled");
  });
});

describe("rule: partial withdrawals are allowed; a quantity cannot be withdrawn twice", () => {
  it("tracks the remaining quantity", () => {
    const o = order([item({ id: "a", quantity: 3 })]);
    const some = assessOrder(o, new Map([["a", 1]]), INSIDE, OPTS).items[0];
    expect(some).toMatchObject({ eligible: true, withdrawnQuantity: 1, remainingQuantity: 2 });
    const all = assessOrder(o, new Map([["a", 3]]), INSIDE, OPTS).items[0];
    expect(all).toMatchObject({ eligible: false, reason: "fully_withdrawn", remainingQuantity: 0 });
  });

  it("reports 'already withdrawn' rather than 'window expired' for a fully withdrawn item", () => {
    const [r] = assessOrder(order([item({ id: "a" })]), new Map([["a", 1]]), OUTSIDE, OPTS).items;
    expect(r.reason).toBe("fully_withdrawn");
  });
});

describe("rule: the reason is never required", () => {
  const base = {
    orderId: "o1",
    customerName: "Anna",
    confirmationEmail: "anna@example.com",
    items: [{ orderItemId: "i1", quantity: 1 }],
  };

  it("accepts a statement without a reason, with an empty reason or with null", () => {
    for (const reasonCode of [undefined, "", null]) {
      const r = submitWithdrawalSchema.safeParse({ ...base, reasonCode });
      expect(r.success).toBe(true);
      if (r.success) expect(r.data.reasonCode).toBeUndefined();
    }
  });

  it("accepts every known reason code and rejects unknown ones", () => {
    for (const code of REASON_CODES) expect(submitWithdrawalSchema.safeParse({ ...base, reasonCode: code }).success).toBe(true);
    expect(submitWithdrawalSchema.safeParse({ ...base, reasonCode: "because" }).success).toBe(false);
  });
});

describe("withdrawal statement validation (Art. 11a(2): name, contract, email)", () => {
  const base = { orderId: "o1", customerName: "Anna", confirmationEmail: "a@example.com", items: [{ orderItemId: "i1", quantity: 1 }] };
  it("requires a name, a valid email and at least one item", () => {
    expect(submitWithdrawalSchema.safeParse({ ...base, customerName: "  " }).success).toBe(false);
    expect(submitWithdrawalSchema.safeParse({ ...base, confirmationEmail: "nope" }).success).toBe(false);
    expect(submitWithdrawalSchema.safeParse({ ...base, items: [] }).success).toBe(false);
  });
  it("rejects zero, fractional, and duplicated item quantities", () => {
    expect(submitWithdrawalSchema.safeParse({ ...base, items: [{ orderItemId: "i1", quantity: 0 }] }).success).toBe(false);
    expect(submitWithdrawalSchema.safeParse({ ...base, items: [{ orderItemId: "i1", quantity: 1.5 }] }).success).toBe(false);
    expect(
      submitWithdrawalSchema.safeParse({ ...base, items: [{ orderItemId: "i1", quantity: 1 }, { orderItemId: "i1", quantity: 1 }] }).success,
    ).toBe(false);
  });
  it("rejects an unknown time zone", () => {
    expect(submitWithdrawalSchema.safeParse({ ...base, timeZone: "Mars/Olympus" }).success).toBe(false);
    expect(submitWithdrawalSchema.safeParse({ ...base, timeZone: "Europe/Berlin" }).success).toBe(true);
  });
});

describe("lookup input", () => {
  it("treats '1001' and '#1001' as the same order and lowercases the email", () => {
    expect(normalizeOrderNumber(" 1001 ")).toBe("#1001");
    expect(normalizeOrderNumber("#1001")).toBe("#1001");
    const r = lookupSchema.parse({ orderNumber: "1001", email: " Anna@Example.COM " });
    expect(r.email).toBe("anna@example.com");
  });
});
