import type { Prisma, PrismaClient } from "@prisma/client";
import { assessOrder, type OrderAssessment } from "@/domain/eligibility";
import { DomainError } from "@/domain/return-status";
import {
  submitWithdrawalSchema,
  type ParsedSubmitWithdrawal,
  type SubmitWithdrawalInput,
} from "@/domain/schemas";
import { buildAcknowledgementEmail } from "./email";
import type { Deps } from "./deps";

export type SubmitResult =
  | { kind: "created"; withdrawalId: string; submittedAt: Date; emailSent: boolean }
  /** Some requested quantity was already withdrawn: nothing is created, show the existing withdrawal. */
  | { kind: "duplicate"; withdrawalId: string }
  | {
      kind: "rejected";
      code: "validation" | "order_not_found" | "not_eligible" | "quantity_exceeded";
      message: string;
    };

export type EmailOutcome = { kind: "sent" } | { kind: "already_sent" } | { kind: "failed"; error: string };

/** Quantity already covered by withdrawals, per order item. Rejected returns do not give it back. */
export async function withdrawnQuantities(
  db: PrismaClient | Prisma.TransactionClient,
  orderId: string,
): Promise<Map<string, number>> {
  const rows = await db.withdrawalItem.groupBy({
    by: ["orderItemId"],
    where: { orderItem: { orderId } },
    _sum: { quantity: true },
  });
  return new Map(rows.map((r) => [r.orderItemId, r._sum.quantity ?? 0]));
}

export async function assessOrderById(deps: Deps, orderId: string): Promise<OrderAssessment | null> {
  const order = await deps.db.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order) return null;
  return assessOrder(order, await withdrawnQuantities(deps.db, orderId), deps.now(), {
    timeZone: deps.timeZone,
    calendar: deps.calendar,
  });
}

/**
 * Persist a withdrawal declaration (step 2, "confirm withdrawal").
 *
 * 1. Everything is re-validated server-side (the client is never trusted) under a row lock on the
 *    order, so two concurrent submissions cannot both withdraw the same quantity.
 * 2. The declaration, its submission timestamp and the first status_event are committed FIRST.
 * 3. Only then is the acknowledgement emailed. If that fails the withdrawal stands (the consumer
 *    has exercised the right), the failure is stored and a retry is available.
 */
export async function submitWithdrawal(input: SubmitWithdrawalInput, deps: Deps): Promise<SubmitResult> {
  const parsed = submitWithdrawalSchema.safeParse(input);
  if (!parsed.success) {
    return { kind: "rejected", code: "validation", message: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const data: ParsedSubmitWithdrawal = parsed.data;
  const submittedAt = deps.now();

  const created = await deps.db.$transaction(async (tx): Promise<SubmitResult> => {
    await tx.$queryRaw`SELECT id FROM orders WHERE id = ${data.orderId} FOR UPDATE`;
    const order = await tx.order.findUnique({ where: { id: data.orderId }, include: { items: true } });
    if (!order) return { kind: "rejected", code: "order_not_found", message: "Order not found." };

    const assessment = assessOrder(order, await withdrawnQuantities(tx, order.id), submittedAt, {
      timeZone: deps.timeZone,
      calendar: deps.calendar,
    });
    const byId = new Map(assessment.items.map((a) => [a.itemId, a]));
    const titles = new Map(order.items.map((i) => [i.id, i.title]));

    for (const req of data.items) {
      if (!byId.has(req.orderItemId)) {
        return { kind: "rejected", code: "not_eligible", message: "An item does not belong to this order." };
      }
    }
    // A repeat attempt for a quantity that is already withdrawn shows the existing withdrawal.
    for (const req of data.items) {
      if (byId.get(req.orderItemId)?.reason === "fully_withdrawn") {
        const existing = await tx.withdrawalItem.findFirst({
          where: { orderItemId: req.orderItemId },
          orderBy: { withdrawal: { submittedAt: "desc" } },
          select: { withdrawalId: true },
        });
        if (existing) return { kind: "duplicate", withdrawalId: existing.withdrawalId };
      }
    }
    for (const req of data.items) {
      const a = byId.get(req.orderItemId)!;
      const title = titles.get(req.orderItemId) ?? "Item";
      if (!a.eligible) {
        return { kind: "rejected", code: "not_eligible", message: `${title}: ${a.explanation}` };
      }
      if (req.quantity > a.remainingQuantity) {
        return {
          kind: "rejected",
          code: "quantity_exceeded",
          message: `${title}: only ${a.remainingQuantity} left to withdraw.`,
        };
      }
    }

    const withdrawal = await tx.withdrawal.create({
      data: {
        orderId: order.id,
        customerName: data.customerName,
        confirmationEmail: data.confirmationEmail,
        submittedAt,
        channel: "online_function",
        reasonCode: data.reasonCode ?? null,
        status: "submitted",
        locale: data.locale ?? null,
        timeZone: data.timeZone ?? null,
        items: { create: data.items.map((i) => ({ orderItemId: i.orderItemId, quantity: i.quantity })) },
      },
    });
    await deps.recordEvent(tx, {
      entityType: "withdrawal",
      entityId: withdrawal.id,
      orderId: order.id,
      from: null,
      to: "submitted",
      actor: "shopper",
      at: submittedAt,
    });
    return { kind: "created", withdrawalId: withdrawal.id, submittedAt, emailSent: false };
  });

  if (created.kind !== "created") return created;

  const outcome = await sendAcknowledgement(created.withdrawalId, "system", deps);
  return { ...created, emailSent: outcome.kind === "sent" };
}

/**
 * Email the acknowledgement of receipt for an already-persisted withdrawal and, on success, move it
 * submitted -> confirmation_sent (with its status_event, atomically). Also used to retry after a failure.
 */
export async function sendAcknowledgement(
  withdrawalId: string,
  actor: string,
  deps: Deps,
): Promise<EmailOutcome> {
  const w = await deps.db.withdrawal.findUnique({
    where: { id: withdrawalId },
    include: { order: true, items: { include: { orderItem: true } } },
  });
  if (!w) throw new DomainError("not_found", "Withdrawal not found.");
  if (w.status !== "submitted") return { kind: "already_sent" };

  try {
    await deps.email.send(buildAcknowledgementEmail(w));
  } catch (err) {
    const message = (err instanceof Error ? err.message : String(err)).slice(0, 500);
    console.error(`[withdrawal-email] failed for withdrawal ${w.id} (order ${w.order.orderNumber}): ${message}`);
    await deps.db.withdrawal.update({ where: { id: w.id }, data: { confirmationError: message } });
    return { kind: "failed", error: message };
  }

  const at = deps.now();
  await deps.db.$transaction(async (tx) => {
    const res = await tx.withdrawal.updateMany({
      where: { id: w.id, status: "submitted" },
      data: { status: "confirmation_sent", confirmationSentAt: at, confirmationError: null },
    });
    if (res.count === 1) {
      await deps.recordEvent(tx, {
        entityType: "withdrawal",
        entityId: w.id,
        orderId: w.orderId,
        from: "submitted",
        to: "confirmation_sent",
        actor,
        at,
      });
    }
  });
  return { kind: "sent" };
}
