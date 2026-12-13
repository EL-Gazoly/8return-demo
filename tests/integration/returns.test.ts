import { beforeEach, describe, expect, it } from "vitest";
import { DomainError } from "@/domain/return-status";
import { advanceReturn, createReturn } from "@/server/returns";
import { submitWithdrawal } from "@/server/withdrawals";
import { createOrder, db, makeDeps, resetDb, statement } from "../helpers";

beforeEach(resetDb);

async function withdrawal() {
  const order = await createOrder();
  const res = await submitWithdrawal(statement(order), makeDeps());
  if (res.kind !== "created") throw new Error("expected created");
  return { order, withdrawalId: res.withdrawalId };
}

async function returnEvents(returnId: string) {
  return (await db.statusEvent.findMany({ where: { entityId: returnId }, orderBy: { createdAt: "asc" } })).map(
    (e) => [e.fromStatus, e.toStatus, e.actor],
  );
}

describe("creating a return", () => {
  it("creates return_created with a mocked carrier label and an event, leaving the withdrawal alone", async () => {
    const { withdrawalId, order } = await withdrawal();
    const before = await db.withdrawal.findUniqueOrThrow({ where: { id: withdrawalId } });
    const { returnId } = await createReturn(withdrawalId, "ops:ana", makeDeps());
    const ret = await db.return.findUniqueOrThrow({ where: { id: returnId } });
    expect(ret.status).toBe("return_created");
    expect(ret.labelUrl).toBe(`/label/${returnId}`);
    expect(await returnEvents(returnId)).toEqual([[null, "return_created", "ops:ana"]]);
    expect((await db.statusEvent.findFirstOrThrow({ where: { entityId: returnId } })).orderId).toBe(order.id);
    expect(await db.withdrawal.findUniqueOrThrow({ where: { id: withdrawalId } })).toEqual(before);
  });

  it("refuses a second return for the same withdrawal", async () => {
    const { withdrawalId } = await withdrawal();
    await createReturn(withdrawalId, "ops:ana", makeDeps());
    await expect(createReturn(withdrawalId, "ops:ana", makeDeps())).rejects.toMatchObject({ code: "return_exists" });
  });

  it("refuses an unknown withdrawal", async () => {
    await expect(createReturn("nope", "ops:ana", makeDeps())).rejects.toMatchObject({ code: "not_found" });
  });

  it("works even when the acknowledgement email never went out (the withdrawal stands)", async () => {
    const order = await createOrder();
    const res = await submitWithdrawal(statement(order), makeDeps({ email: { send: async () => { throw new Error("down"); } } }));
    if (res.kind !== "created") throw new Error("expected created");
    await expect(createReturn(res.withdrawalId, "ops:ana", makeDeps())).resolves.toBeDefined();
  });
});

describe("rule: return_created -> received -> refunded, forward only, every step audited", () => {
  it("walks the happy path and stamps the timestamps", async () => {
    const { withdrawalId } = await withdrawal();
    const { returnId } = await createReturn(withdrawalId, "ops:ana", makeDeps({ clock: { now: new Date("2026-06-11T08:00:00Z") } }));
    await advanceReturn(returnId, "received", {}, "ops:ana", makeDeps({ clock: { now: new Date("2026-06-12T08:00:00Z") } }));
    await advanceReturn(returnId, "refunded", {}, "ops:bo", makeDeps({ clock: { now: new Date("2026-06-13T08:00:00Z") } }));

    const ret = await db.return.findUniqueOrThrow({ where: { id: returnId } });
    expect(ret.status).toBe("refunded");
    expect(ret.receivedAt?.toISOString()).toBe("2026-06-12T08:00:00.000Z");
    expect(ret.refundedAt?.toISOString()).toBe("2026-06-13T08:00:00.000Z");
    expect(await returnEvents(returnId)).toEqual([
      [null, "return_created", "ops:ana"],
      ["return_created", "received", "ops:ana"],
      ["received", "refunded", "ops:bo"],
    ]);
  });

  it("refuses to skip received, to go backwards, and to leave a terminal state", async () => {
    const { withdrawalId } = await withdrawal();
    const { returnId } = await createReturn(withdrawalId, "ops:ana", makeDeps());
    await expect(advanceReturn(returnId, "refunded", {}, "ops:ana", makeDeps())).rejects.toMatchObject({ code: "invalid_transition" });
    await advanceReturn(returnId, "received", {}, "ops:ana", makeDeps());
    await expect(advanceReturn(returnId, "return_created", {}, "ops:ana", makeDeps())).rejects.toBeInstanceOf(DomainError);
    await advanceReturn(returnId, "refunded", {}, "ops:ana", makeDeps());
    await expect(advanceReturn(returnId, "received", {}, "ops:ana", makeDeps())).rejects.toMatchObject({ code: "invalid_transition" });
    expect(await returnEvents(returnId)).toHaveLength(3);
  });

  it("two concurrent moves cannot both succeed", async () => {
    const { withdrawalId } = await withdrawal();
    const { returnId } = await createReturn(withdrawalId, "ops:ana", makeDeps());
    const settled = await Promise.allSettled([
      advanceReturn(returnId, "received", {}, "ops:ana", makeDeps()),
      advanceReturn(returnId, "received", {}, "ops:bo", makeDeps()),
    ]);
    expect(settled.filter((s) => s.status === "fulfilled")).toHaveLength(1);
    expect(await returnEvents(returnId)).toHaveLength(2);
  });
});

describe("rule: rejected needs a mandatory reason and does not erase the withdrawal", () => {
  it.each([undefined, "", "  "])("refuses to reject with reason %j and changes nothing", async (reason) => {
    const { withdrawalId } = await withdrawal();
    const { returnId } = await createReturn(withdrawalId, "ops:ana", makeDeps());
    await expect(advanceReturn(returnId, "rejected", { rejectionReason: reason }, "ops:ana", makeDeps())).rejects.toMatchObject({
      code: "rejection_reason_required",
    });
    expect((await db.return.findUniqueOrThrow({ where: { id: returnId } })).status).toBe("return_created");
    expect(await returnEvents(returnId)).toHaveLength(1);
  });

  it("rejects with a reason; the withdrawal and its items remain", async () => {
    const { withdrawalId } = await withdrawal();
    const { returnId } = await createReturn(withdrawalId, "ops:ana", makeDeps());
    await advanceReturn(returnId, "received", {}, "ops:ana", makeDeps());
    await advanceReturn(returnId, "rejected", { rejectionReason: "  Item worn, not just inspected  " }, "ops:ana", makeDeps());

    const ret = await db.return.findUniqueOrThrow({ where: { id: returnId } });
    expect(ret).toMatchObject({ status: "rejected", rejectionReason: "Item worn, not just inspected" });
    const w = await db.withdrawal.findUniqueOrThrow({ where: { id: withdrawalId }, include: { items: true } });
    expect(w.status).toBe("confirmation_sent");
    expect(w.items).toHaveLength(1);
    expect(await returnEvents(returnId)).toEqual([
      [null, "return_created", "ops:ana"],
      ["return_created", "received", "ops:ana"],
      ["received", "rejected", "ops:ana"],
    ]);
  });

  it("is enforced by the database as well", async () => {
    const { withdrawalId } = await withdrawal();
    const { returnId } = await createReturn(withdrawalId, "ops:ana", makeDeps());
    await expect(
      db.$executeRawUnsafe(`UPDATE "returns" SET status = 'rejected' WHERE id = '${returnId}'`),
    ).rejects.toThrow();
  });
});

describe("rule: every transition writes a status_event in the same transaction", () => {
  it("rolls the status change back if the event cannot be written", async () => {
    const { withdrawalId } = await withdrawal();
    const { returnId } = await createReturn(withdrawalId, "ops:ana", makeDeps());
    const failing = makeDeps({ recordEvent: async () => { throw new Error("event store down"); } });
    await expect(advanceReturn(returnId, "received", {}, "ops:ana", failing)).rejects.toThrow("event store down");
    const ret = await db.return.findUniqueOrThrow({ where: { id: returnId } });
    expect(ret.status).toBe("return_created");
    expect(ret.receivedAt).toBeNull();
  });

  it("rolls the return back if its creation event cannot be written", async () => {
    const { withdrawalId } = await withdrawal();
    const failing = makeDeps({ recordEvent: async () => { throw new Error("event store down"); } });
    await expect(createReturn(withdrawalId, "ops:ana", failing)).rejects.toThrow("event store down");
    expect(await db.return.count()).toBe(0);
  });
});
