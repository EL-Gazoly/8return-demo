import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { assessOrder } from "@/domain/eligibility";
import { defaultDeps } from "./deps";
import { getSessionOrderId } from "./session";
import { withdrawnQuantities } from "./withdrawals";

/** Loads the session's order with its eligibility assessment, or sends the shopper to the lookup. */
export async function loadSessionOrder() {
  const orderId = await getSessionOrderId();
  if (!orderId) redirect("/");
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { items: { orderBy: { sku: "asc" } } },
  });
  if (!order) redirect("/");
  const deps = defaultDeps();
  const assessment = assessOrder(order, await withdrawnQuantities(prisma, order.id), deps.now(), {
    timeZone: deps.timeZone,
    calendar: deps.calendar,
  });
  return { order, assessment, timeZone: deps.timeZone };
}
