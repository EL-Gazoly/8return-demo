import { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { type ReturnStatus, DomainError, assertTransition } from "@/domain/return-status";
import { createMockLabel } from "./mock-carrier";
import type { Deps } from "./deps";

/**
 * Ops turns a withdrawal into a return and creates the (mocked) carrier label.
 * The withdrawal is not modified: a return is a logistics object, the withdrawal is the legal act.
 */
export async function createReturn(withdrawalId: string, actor: string, deps: Deps): Promise<{ returnId: string }> {
  const returnId = randomUUID();
  const at = deps.now();
  try {
    await deps.db.$transaction(async (tx) => {
      const w = await tx.withdrawal.findUnique({ where: { id: withdrawalId }, select: { orderId: true } });
      if (!w) throw new DomainError("not_found", "Withdrawal not found.");
      await tx.return.create({
        data: {
          id: returnId,
          withdrawalId,
          status: "return_created",
          labelUrl: createMockLabel(returnId).labelUrl,
        },
      });
      await deps.recordEvent(tx, {
        entityType: "return",
        entityId: returnId,
        orderId: w.orderId,
        from: null,
        to: "return_created",
        actor,
        at,
      });
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new DomainError("return_exists", "A return already exists for this withdrawal.");
    }
    throw err;
  }
  return { returnId };
}

export interface AdvanceInput {
  rejectionReason?: string;
}

/** Move a return forward. Forward only; rejecting needs a reason; the event is written atomically. */
export async function advanceReturn(
  returnId: string,
  to: ReturnStatus,
  input: AdvanceInput,
  actor: string,
  deps: Deps,
): Promise<void> {
  const at = deps.now();
  await deps.db.$transaction(async (tx) => {
    const ret = await tx.return.findUnique({
      where: { id: returnId },
      include: { withdrawal: { select: { orderId: true } } },
    });
    if (!ret) throw new DomainError("not_found", "Return not found.");
    assertTransition(ret.status, to, input.rejectionReason);

    const data: Prisma.ReturnUpdateManyMutationInput = { status: to };
    if (to === "received") data.receivedAt = at;
    if (to === "refunded") data.refundedAt = at;
    if (to === "rejected") data.rejectionReason = input.rejectionReason?.trim();

    // Optimistic guard: only update if nobody moved it meanwhile.
    const res = await tx.return.updateMany({ where: { id: returnId, status: ret.status }, data });
    if (res.count !== 1) throw new DomainError("state_conflict", "This return was changed by someone else. Reload.");

    await deps.recordEvent(tx, {
      entityType: "return",
      entityId: returnId,
      orderId: ret.withdrawal.orderId,
      from: ret.status,
      to,
      actor,
      at,
    });
  });
}
