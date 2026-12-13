import type { Prisma } from "@prisma/client";

export interface EventInput {
  entityType: "withdrawal" | "return";
  entityId: string;
  orderId: string;
  from: string | null;
  to: string;
  actor: string;
  at: Date;
}

export type RecordEvent = (tx: Prisma.TransactionClient, event: EventInput) => Promise<void>;

/** Writes a status_event. Always call it with the SAME transaction client as the status change. */
export const recordEvent: RecordEvent = async (tx, e) => {
  await tx.statusEvent.create({
    data: {
      entityType: e.entityType,
      entityId: e.entityId,
      orderId: e.orderId,
      fromStatus: e.from,
      toStatus: e.to,
      actor: e.actor,
      createdAt: e.at,
    },
  });
};
