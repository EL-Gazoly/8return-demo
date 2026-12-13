import { beforeEach, describe, expect, it, vi } from "vitest";
import { sendAcknowledgement, submitWithdrawal } from "@/server/withdrawals";
import { FakeEmail, createOrder, db, makeDeps, resetDb, statement } from "../helpers";

beforeEach(async () => {
  await resetDb();
  vi.restoreAllMocks();
});

async function events(entityId?: string) {
  return db.statusEvent.findMany({ where: entityId ? { entityId } : {}, orderBy: { createdAt: "asc" } });
}

describe("submitting a withdrawal", () => {
  it("persists the declaration with its submission timestamp and emails it", async () => {
    const order = await createOrder([{}, {}]);
    const email = new FakeEmail();
    const clock = { now: new Date("2026-06-10T09:15:30Z") };
    const res = await submitWithdrawal(statement(order, [1, 1]), makeDeps({ email, clock }));

    expect(res.kind).toBe("created");
    if (res.kind !== "created") return;
    const w = await db.withdrawal.findUniqueOrThrow({ where: { id: res.withdrawalId }, include: { items: true } });
    expect(w.submittedAt.toISOString()).toBe("2026-06-10T09:15:30.000Z");
    expect(w.customerName).toBe("Test Shopper");
    expect(w.confirmationEmail).toBe("shopper@example.com");
    expect(w.channel).toBe("online_function");
    expect(w.items).toHaveLength(2);
    expect(email.sent).toHaveLength(1);
    expect(email.sent[0].text).toContain("2026-06-10 09:15 UTC");
  });

  it("rule: status goes submitted -> confirmation_sent, with an event for each step", async () => {
    const order = await createOrder();
    const res = await submitWithdrawal(statement(order), makeDeps());
    if (res.kind !== "created") throw new Error("expected created");
    const w = await db.withdrawal.findUniqueOrThrow({ where: { id: res.withdrawalId } });
    expect(w.status).toBe("confirmation_sent");
    expect(w.confirmationSentAt).not.toBeNull();
    expect(w.confirmationError).toBeNull();
    const ev = await events(w.id);
    expect(ev.map((e) => [e.fromStatus, e.toStatus, e.actor])).toEqual([
      [null, "submitted", "shopper"],
      ["submitted", "confirmation_sent", "system"],
    ]);
    expect(ev.every((e) => e.orderId === order.id)).toBe(true);
  });

  it("rule: the reason is never required", async () => {
    const order = await createOrder();
    const res = await submitWithdrawal(statement(order), makeDeps());
    expect(res.kind).toBe("created");
    const w = await db.withdrawal.findFirstOrThrow();
    expect(w.reasonCode).toBeNull();
  });

  it("stores an optional reason when one is given", async () => {
    const order = await createOrder();
    await submitWithdrawal({ ...statement(order), reasonCode: "damaged" }, makeDeps());
    expect((await db.withdrawal.findFirstOrThrow()).reasonCode).toBe("damaged");
  });

  it("rule: withdrawal before delivery is allowed", async () => {
    const order = await createOrder([{}], {}, null);
    const res = await submitWithdrawal(statement(order), makeDeps());
    expect(res.kind).toBe("created");
  });

  it("rule: timeliness is judged by submission time (last second in, next instant out)", async () => {
    const order = await createOrder(); // delivered 2026-06-08 -> ends Mon 22 Jun; expires 2026-06-22T22:00:00Z
    const late = await submitWithdrawal(statement(order), makeDeps({ clock: { now: new Date("2026-06-22T22:00:00Z") } }));
    expect(late).toMatchObject({ kind: "rejected", code: "not_eligible" });
    expect(await db.withdrawal.count()).toBe(0);

    const last = await submitWithdrawal(statement(order), makeDeps({ clock: { now: new Date("2026-06-22T21:59:59Z") } }));
    expect(last.kind).toBe("created");
  });

  it("rule: a window that ends on a weekend extends to Monday", async () => {
    // Delivered Sat 6 Jun -> raw end Sat 20 Jun -> Mon 22 Jun.
    const order = await createOrder([{}], {}, new Date("2026-06-06T10:00:00Z"));
    const sunday = await submitWithdrawal(statement(order), makeDeps({ clock: { now: new Date("2026-06-21T12:00:00Z") } }));
    expect(sunday.kind).toBe("created");
  });

  it("rule: personalised items are excluded", async () => {
    const order = await createOrder([{ isPersonalised: true }]);
    const res = await submitWithdrawal(statement(order), makeDeps());
    expect(res).toMatchObject({ kind: "rejected", code: "not_eligible" });
  });

  it("rule: digital content is excluded only with consent, acknowledgement and supply start all recorded", async () => {
    const t = new Date("2026-06-08T08:00:00Z");
    const waived = await createOrder([
      { isDigital: true, digitalConsentAt: t, digitalAcknowledgedAt: t, digitalSupplyStartedAt: t },
    ]);
    expect((await submitWithdrawal(statement(waived), makeDeps())).kind).toBe("rejected");

    const partial = await createOrder([{ isDigital: true, digitalConsentAt: t, digitalSupplyStartedAt: t }]);
    expect((await submitWithdrawal(statement(partial), makeDeps())).kind).toBe("created");
  });

  it("rule: final sale alone never removes the right", async () => {
    const order = await createOrder([{ isFinalSale: true, finalSaleNote: "Clearance" }]);
    expect((await submitWithdrawal(statement(order), makeDeps())).kind).toBe("created");
  });

  it("rejects items of another order and invalid input without writing anything", async () => {
    const a = await createOrder();
    const b = await createOrder();
    const cross = await submitWithdrawal({ ...statement(a), items: [{ orderItemId: b.items[0].id, quantity: 1 }] }, makeDeps());
    expect(cross).toMatchObject({ kind: "rejected", code: "not_eligible" });
    const invalid = await submitWithdrawal({ ...statement(a), confirmationEmail: "nope" }, makeDeps());
    expect(invalid).toMatchObject({ kind: "rejected", code: "validation" });
    expect(await db.withdrawal.count()).toBe(0);
    expect(await events()).toHaveLength(0);
  });
});

describe("rule: partial withdrawals; a quantity cannot be withdrawn twice", () => {
  it("allows a partial withdrawal and then the remainder", async () => {
    const order = await createOrder([{ quantity: 3 }]);
    expect((await submitWithdrawal(statement(order, [1]), makeDeps())).kind).toBe("created");
    expect((await submitWithdrawal(statement(order, [2]), makeDeps())).kind).toBe("created");
    expect(await db.withdrawal.count()).toBe(2);
  });

  it("refuses more than the remaining quantity", async () => {
    const order = await createOrder([{ quantity: 3 }]);
    await submitWithdrawal(statement(order, [2]), makeDeps());
    const res = await submitWithdrawal(statement(order, [2]), makeDeps());
    expect(res).toMatchObject({ kind: "rejected", code: "quantity_exceeded" });
    expect(await db.withdrawal.count()).toBe(1);
  });

  it("shows the existing withdrawal on a repeat attempt and creates nothing", async () => {
    const order = await createOrder();
    const first = await submitWithdrawal(statement(order), makeDeps());
    if (first.kind !== "created") throw new Error("expected created");
    const again = await submitWithdrawal(statement(order), makeDeps());
    expect(again).toEqual({ kind: "duplicate", withdrawalId: first.withdrawalId });
    expect(await db.withdrawal.count()).toBe(1);
  });

  it("does not let two concurrent submissions withdraw the same quantity", async () => {
    const order = await createOrder();
    const results = await Promise.all([
      submitWithdrawal(statement(order), makeDeps()),
      submitWithdrawal(statement(order), makeDeps()),
    ]);
    expect(results.map((r) => r.kind).sort()).toEqual(["created", "duplicate"]);
    expect(await db.withdrawal.count()).toBe(1);
  });

  it("keeps the quantity withdrawn even after a return is rejected", async () => {
    const order = await createOrder();
    const first = await submitWithdrawal(statement(order), makeDeps());
    if (first.kind !== "created") throw new Error("expected created");
    const { createReturn, advanceReturn } = await import("@/server/returns");
    const { returnId } = await createReturn(first.withdrawalId, "ops:test", makeDeps());
    await advanceReturn(returnId, "rejected", { rejectionReason: "Item worn and washed" }, "ops:test", makeDeps());
    expect((await submitWithdrawal(statement(order), makeDeps())).kind).toBe("duplicate");
  });
});

describe("rule: declaration saved before email; an email failure does not undo the withdrawal", () => {
  it("keeps the withdrawal, logs the failure and leaves the status at submitted", async () => {
    const order = await createOrder();
    const email = new FakeEmail();
    email.failWith = "SMTP down";
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await submitWithdrawal(statement(order), makeDeps({ email }));

    expect(res).toMatchObject({ kind: "created", emailSent: false });
    const w = await db.withdrawal.findFirstOrThrow();
    expect(w.status).toBe("submitted");
    expect(w.confirmationSentAt).toBeNull();
    expect(w.confirmationError).toContain("SMTP down");
    expect(spy).toHaveBeenCalledWith(expect.stringContaining("SMTP down"));
    expect((await events(w.id)).map((e) => e.toStatus)).toEqual(["submitted"]);
    // The quantity is withdrawn even though the email failed.
    expect((await submitWithdrawal(statement(order), makeDeps())).kind).toBe("duplicate");
  });

  it("saves the declaration BEFORE the email is attempted", async () => {
    const order = await createOrder();
    let seenInDbDuringSend: { status: string } | null = null;
    const email = {
      async send() {
        seenInDbDuringSend = await db.withdrawal.findFirst({ select: { status: true } });
      },
    };
    await submitWithdrawal(statement(order), makeDeps({ email }));
    expect(seenInDbDuringSend).toEqual({ status: "submitted" });
  });

  it("can be retried; success moves it to confirmation_sent and clears the error", async () => {
    const order = await createOrder();
    const email = new FakeEmail();
    email.failWith = "SMTP down";
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await submitWithdrawal(statement(order), makeDeps({ email }));
    if (res.kind !== "created") throw new Error("expected created");

    email.failWith = null;
    const retryClock = { now: new Date("2026-06-10T10:05:00Z") };
    const outcome = await sendAcknowledgement(res.withdrawalId, "ops:test", makeDeps({ email, clock: retryClock }));
    expect(outcome.kind).toBe("sent");
    const w = await db.withdrawal.findUniqueOrThrow({ where: { id: res.withdrawalId } });
    expect(w.status).toBe("confirmation_sent");
    expect(w.confirmationError).toBeNull();
    // The retried email still carries the ORIGINAL submission time.
    expect(email.sent[0].text).toContain("2026-06-10 10:00 UTC");
    expect((await events(w.id)).map((e) => e.actor)).toEqual(["shopper", "ops:test"]);
  });

  it("a second retry after success sends nothing and writes no extra event", async () => {
    const order = await createOrder();
    const email = new FakeEmail();
    const res = await submitWithdrawal(statement(order), makeDeps({ email }));
    if (res.kind !== "created") throw new Error("expected created");
    expect((await sendAcknowledgement(res.withdrawalId, "shopper", makeDeps({ email }))).kind).toBe("already_sent");
    expect(email.sent).toHaveLength(1);
    expect(await events(res.withdrawalId)).toHaveLength(2);
  });
});

describe("rule: every transition writes a status_event in the same transaction", () => {
  it("rolls back the withdrawal if its event cannot be written", async () => {
    const order = await createOrder();
    const deps = makeDeps({
      recordEvent: async () => {
        throw new Error("event store down");
      },
    });
    await expect(submitWithdrawal(statement(order), deps)).rejects.toThrow("event store down");
    expect(await db.withdrawal.count()).toBe(0);
    expect(await db.withdrawalItem.count()).toBe(0);
  });

  it("rolls back submitted -> confirmation_sent if its event cannot be written", async () => {
    const order = await createOrder();
    let calls = 0;
    const deps = makeDeps({
      recordEvent: async (tx, e) => {
        calls += 1;
        if (calls === 2) throw new Error("event store down");
        const { recordEvent } = await import("@/server/events");
        await recordEvent(tx, e);
      },
    });
    await expect(submitWithdrawal(statement(order), deps)).rejects.toThrow("event store down");
    const w = await db.withdrawal.findFirstOrThrow();
    expect(w.status).toBe("submitted");
    expect(w.confirmationSentAt).toBeNull();
  });
});
