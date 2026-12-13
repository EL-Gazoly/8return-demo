import type { Order, PrismaClient } from "@prisma/client";
import { normalizeOrderNumber } from "@/domain/schemas";

/**
 * Order number + email, both must match. Callers must show the same message for "unknown order"
 * and "wrong email" so the form cannot be used to discover which orders exist.
 */
export async function findOrderForLookup(
  db: PrismaClient,
  orderNumber: string,
  email: string,
): Promise<Order | null> {
  const order = await db.order.findUnique({ where: { orderNumber: normalizeOrderNumber(orderNumber) } });
  if (!order) return null;
  return order.email.trim().toLowerCase() === email.trim().toLowerCase() ? order : null;
}
