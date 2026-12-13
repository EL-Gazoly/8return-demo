import { PrismaClient, type Prisma } from "@prisma/client";
import { EU_COMMON_CALENDAR } from "@/domain/holidays";
import type { Deps } from "@/server/deps";
import type { EmailSender, OutgoingEmail } from "@/server/email";
import { recordEvent } from "@/server/events";

export const db = new PrismaClient();

export async function resetDb(): Promise<void> {
  await db.$executeRawUnsafe(
    'TRUNCATE TABLE "status_events", "returns", "withdrawal_items", "withdrawals", "order_items", "orders" CASCADE',
  );
}

export class FakeEmail implements EmailSender {
  sent: OutgoingEmail[] = [];
  failWith: string | null = null;
  async send(email: OutgoingEmail): Promise<void> {
    if (this.failWith) throw new Error(this.failWith);
    this.sent.push(email);
  }
}

export interface TestClock {
  now: Date;
}

export function makeDeps(over: Partial<Deps> & { clock?: TestClock; email?: EmailSender } = {}): Deps {
  const clock = over.clock ?? { now: new Date("2026-06-10T10:00:00Z") };
  return {
    db,
    now: () => clock.now,
    email: new FakeEmail(),
    timeZone: "Europe/Brussels",
    calendar: EU_COMMON_CALENDAR,
    recordEvent,
    ...over,
  };
}

type ItemInput = Partial<Prisma.OrderItemCreateWithoutOrderInput>;

/** Order delivered 2026-06-08 (window ends Mon 22 Jun 2026) unless overridden. */
export async function createOrder(
  items: ItemInput[] = [{}],
  over: Partial<Prisma.OrderCreateInput> = {},
  delivered: Date | null = new Date("2026-06-08T08:00:00Z"),
) {
  const orderNumber = over.orderNumber ?? `#T${Math.floor(Math.random() * 1e9)}`;
  return db.order.create({
    data: {
      orderNumber,
      email: "shopper@example.com",
      customerName: "Test Shopper",
      placedAt: new Date("2026-06-05T08:00:00Z"),
      deliveredAt: delivered,
      status: delivered ? "delivered" : "shipped",
      currency: "EUR",
      totalCents: 5000,
      ...over,
      items: {
        create: items.map((i, n) => ({
          sku: `SKU-${n}`,
          title: `Item ${n}`,
          quantity: 1,
          priceCents: 2500,
          deliveredAt: delivered,
          ...i,
        })),
      },
    },
    include: { items: { orderBy: { sku: "asc" } } },
  });
}

export function statement(order: { id: string; items: { id: string }[] }, quantities: number[] = [1]) {
  return {
    orderId: order.id,
    customerName: "Test Shopper",
    confirmationEmail: "shopper@example.com",
    items: quantities.map((quantity, i) => ({ orderItemId: order.items[i].id, quantity })),
    locale: "en-GB",
    timeZone: "Europe/Brussels",
  };
}
