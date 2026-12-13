import { PrismaClient, type OrderStatus, type Prisma } from "@prisma/client";
import { SCENARIOS, type ScenarioKey } from "./seed-data";
import { computeWindow } from "../src/domain/window";
import { EU_COMMON_CALENDAR } from "../src/domain/holidays";
import {
  type Ymd,
  addDays,
  startOfDayInZone,
  weekdayOf,
  ymdInZone,
  ymdKey,
  isWeekend,
} from "../src/domain/dates";
import { recordEvent } from "../src/server/events";
import { submitWithdrawal } from "../src/server/withdrawals";
import { advanceReturn, createReturn } from "../src/server/returns";
import type { Deps } from "../src/server/deps";
import type { EmailSender } from "../src/server/email";

const TIME_ZONE = process.env.WINDOW_TIME_ZONE ?? "Europe/Brussels";
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const db = new PrismaClient();
const runAt = new Date();

const ago = (days: number, hours = 0): Date => new Date(runAt.getTime() - days * DAY - hours * HOUR);

/** Noon (local) on a calendar day, so delivery times never sit on a day boundary. */
const noonOn = (ymd: Ymd): Date => new Date(startOfDayInZone(ymd, TIME_ZONE).getTime() + 12 * HOUR);

/** Earliest delivery day whose window ends on `target` (after weekend/holiday roll-over). */
function deliveryEndingOn(target: Ymd): Date {
  const today = ymdInZone(runAt, TIME_ZONE);
  for (let back = 45; back >= 0; back--) {
    const delivered = noonOn(addDays(today, -back));
    const w = computeWindow([delivered], { timeZone: TIME_ZONE, calendar: EU_COMMON_CALENDAR });
    if (w.state === "running" && ymdKey(w.endsOn) === ymdKey(target)) return delivered;
  }
  throw new Error(`No delivery day ends on ${ymdKey(target)}`);
}

function workingDayOnOrAfter(ymd: Ymd): Ymd {
  let d = ymd;
  while (isWeekend(d) || EU_COMMON_CALENDAR.isHoliday(d)) d = addDays(d, 1);
  return d;
}

function workingDayBefore(ymd: Ymd): Ymd {
  let d = addDays(ymd, -1);
  while (isWeekend(d) || EU_COMMON_CALENDAR.isHoliday(d)) d = addDays(d, -1);
  return d;
}

type ItemSeed = Partial<Prisma.OrderItemCreateWithoutOrderInput> & {
  sku: string;
  title: string;
  priceCents: number;
};

interface OrderSeed {
  key: ScenarioKey;
  status: OrderStatus;
  currency?: string;
  placedAt: Date;
  deliveredAt: Date | null;
  items: ItemSeed[];
}

const deliveredItems = (at: Date | null, items: ItemSeed[]): ItemSeed[] =>
  items.map((i) => ({ quantity: 1, ...i, deliveredAt: i.deliveredAt === undefined ? at : i.deliveredAt }));

function buildOrders(): OrderSeed[] {
  const today = ymdInZone(runAt, TIME_ZONE);
  const boundaryLastDay = deliveryEndingOn(workingDayOnOrAfter(today));
  const boundaryExpired = deliveryEndingOn(workingDayBefore(today));
  // First Saturday at least two days away: raw deadline lands on a weekend and rolls to Monday.
  let saturday = addDays(today, 2);
  while (weekdayOf(saturday) !== 6) saturday = addDays(saturday, 1);
  const weekendDelivery = noonOn(addDays(saturday, -14));

  const tee = { sku: "TS-BLK-M", title: "Organic cotton T-shirt, black, M", priceCents: 2900 };
  const jeans = { sku: "JN-IND-32", title: "Straight jeans, indigo, 32", priceCents: 7900 };
  const sneakers = { sku: "SN-WHT-42", title: "Leather sneakers, white, 42", priceCents: 11900 };
  const bottle = { sku: "WB-STL-750", title: "Steel water bottle 750 ml", priceCents: 2400 };

  const orders: OrderSeed[] = [
    { key: "inside_recent", status: "delivered", placedAt: ago(5), deliveredAt: ago(2), items: deliveredItems(ago(2), [{ ...tee, quantity: 2 }, jeans]) },
    { key: "inside_one_item", status: "delivered", placedAt: ago(9), deliveredAt: ago(6), items: deliveredItems(ago(6), [sneakers]) },
    { key: "inside_multi", status: "delivered", placedAt: ago(14), deliveredAt: ago(11), items: deliveredItems(ago(11), [tee, jeans, { ...bottle, quantity: 3 }]) },
    { key: "boundary_last_day", status: "delivered", placedAt: new Date(boundaryLastDay.getTime() - 3 * DAY), deliveredAt: boundaryLastDay, items: deliveredItems(boundaryLastDay, [jeans]) },
    { key: "boundary_expired", status: "delivered", placedAt: new Date(boundaryExpired.getTime() - 3 * DAY), deliveredAt: boundaryExpired, items: deliveredItems(boundaryExpired, [sneakers]) },
    { key: "weekend_extended", status: "delivered", placedAt: new Date(weekendDelivery.getTime() - 3 * DAY), deliveredAt: weekendDelivery, items: deliveredItems(weekendDelivery, [tee, bottle]) },
    { key: "outside_20_days", status: "delivered", placedAt: ago(24), deliveredAt: ago(20), items: deliveredItems(ago(20), [jeans]) },
    { key: "outside_45_days", status: "delivered", currency: "SEK", placedAt: ago(49), deliveredAt: ago(45), items: deliveredItems(ago(45), [{ ...sneakers, priceCents: 129900 }]) },
    { key: "outside_90_days", status: "delivered", placedAt: ago(95), deliveredAt: ago(90), items: deliveredItems(ago(90), [tee, bottle]) },
    { key: "undelivered", status: "shipped", currency: "CZK", placedAt: ago(2), deliveredAt: null, items: deliveredItems(null, [{ ...jeans, priceCents: 189000 }, tee]) },
    { key: "partial_delivery", status: "shipped", placedAt: ago(6), deliveredAt: null, items: [{ quantity: 1, ...tee, deliveredAt: ago(3) }, { quantity: 1, ...sneakers, deliveredAt: null }] },
    {
      key: "personalised", status: "delivered", placedAt: ago(9), deliveredAt: ago(4),
      items: deliveredItems(ago(4), [
        { sku: "WT-ENG-01", title: "Watch, engraved “For Mia, 2026”", priceCents: 24900, isPersonalised: true },
        { sku: "WS-LTH-20", title: "Leather watch strap", priceCents: 3900 },
      ]),
    },
    {
      key: "digital_waived", status: "delivered", placedAt: ago(7), deliveredAt: ago(5),
      items: [
        { quantity: 1, sku: "EB-GUIDE", title: "E-book: Sourdough Guide (download)", priceCents: 1500, isDigital: true,
          deliveredAt: ago(7), digitalConsentAt: ago(7), digitalAcknowledgedAt: ago(7), digitalSupplyStartedAt: ago(7) },
        { quantity: 1, ...bottle, deliveredAt: ago(5) },
      ],
    },
    {
      key: "digital_partial", status: "delivered", currency: "PLN", placedAt: ago(7), deliveredAt: ago(6),
      items: [
        // Consent and supply start are recorded but the acknowledgement of losing the right is not:
        // the digital-content exclusion does NOT apply, so the item can still be withdrawn from.
        { quantity: 1, sku: "SW-PRO-1Y", title: "Photo software, 1-year licence (download)", priceCents: 9900, isDigital: true,
          deliveredAt: ago(7), digitalConsentAt: ago(7), digitalAcknowledgedAt: null, digitalSupplyStartedAt: ago(7) },
        { quantity: 1, ...tee, priceCents: 12900, deliveredAt: ago(6) },
      ],
    },
    {
      key: "final_sale", status: "delivered", placedAt: ago(8), deliveredAt: ago(5),
      items: deliveredItems(ago(5), [
        { sku: "JK-CLR-L", title: "Winter jacket, clearance, L", priceCents: 4900, isFinalSale: true,
          finalSaleNote: "Clearance item marked “final sale” at checkout. Merchant policy only: the statutory right of withdrawal still applies." },
        tee,
      ]),
    },
    { key: "multi_quantity", status: "delivered", placedAt: ago(8), deliveredAt: ago(4), items: deliveredItems(ago(4), [{ ...bottle, quantity: 4 }, tee]) },
    { key: "withdrawn_email_failed", status: "delivered", placedAt: ago(6), deliveredAt: ago(3), items: deliveredItems(ago(3), [sneakers, tee]) },
    { key: "withdrawn_return_created", status: "delivered", placedAt: ago(9), deliveredAt: ago(6), items: deliveredItems(ago(6), [{ ...tee, quantity: 2 }, jeans]) },
    { key: "withdrawn_received", status: "delivered", placedAt: ago(12), deliveredAt: ago(8), items: deliveredItems(ago(8), [jeans, bottle]) },
    { key: "delivered_today", status: "delivered", placedAt: ago(3), deliveredAt: ago(0, 2), items: deliveredItems(ago(0, 2), [sneakers]) },
  ];
  return orders;
}

const okEmail: EmailSender = { async send() {} };
const failingEmail: EmailSender = {
  async send() {
    throw new Error("Resend: 503 Service Unavailable (simulated outage)");
  },
};

async function main(): Promise<void> {
  // `--if-empty`: used by `npm run local` so restarting the app never wipes data.
  if (process.argv.includes("--if-empty") && (await db.order.count()) > 0) {
    console.log("Database already has data: skipping seed (run `npm run db:seed` to reset it).");
    return;
  }
  await db.$executeRawUnsafe(
    'TRUNCATE TABLE "status_events", "returns", "withdrawal_items", "withdrawals", "order_items", "orders" CASCADE',
  );

  for (const o of buildOrders()) {
    const s = SCENARIOS[o.key];
    const total = o.items.reduce((sum, i) => sum + i.priceCents * (i.quantity ?? 1), 0);
    await db.order.create({
      data: {
        orderNumber: s.orderNumber,
        email: s.email,
        customerName: s.name,
        placedAt: o.placedAt,
        deliveredAt: o.deliveredAt,
        status: o.status,
        currency: o.currency ?? "EUR",
        totalCents: total,
        items: {
          create: o.items.map((i) => ({
            quantity: 1,
            isDigital: false,
            isPersonalised: false,
            isFinalSale: false,
            ...i,
          })),
        },
      },
    });
  }

  // Three withdrawals in different states, created through the real services with a back-dated clock.
  let clock = runAt;
  const deps = (email: EmailSender): Deps => ({
    db,
    now: () => clock,
    email,
    timeZone: TIME_ZONE,
    calendar: EU_COMMON_CALENDAR,
    recordEvent,
  });
  const orderWith = async (key: ScenarioKey) =>
    db.order.findUniqueOrThrow({ where: { orderNumber: SCENARIOS[key].orderNumber }, include: { items: true } });
  const bySku = (items: { id: string; sku: string }[], sku: string): string => {
    const found = items.find((i) => i.sku === sku);
    if (!found) throw new Error(`Seed: missing sku ${sku}`);
    return found.id;
  };
  const base = { locale: "en-GB", timeZone: "Europe/Berlin" };

  // 1) Submitted, but the acknowledgement email failed: the withdrawal stands, retry is available.
  {
    const o = await orderWith("withdrawn_email_failed");
    clock = ago(1, 3);
    const r = await submitWithdrawal(
      { ...base, orderId: o.id, customerName: o.customerName, confirmationEmail: o.email,
        items: [{ orderItemId: bySku(o.items, "SN-WHT-42"), quantity: 1 }], reasonCode: "wrong_size" },
      deps(failingEmail),
    );
    if (r.kind !== "created") throw new Error(`Seed withdrawal 1 failed: ${JSON.stringify(r)}`);
  }

  // 2) Partial withdrawal (1 of 2 T-shirts), confirmed, return label created.
  {
    const o = await orderWith("withdrawn_return_created");
    clock = ago(2, 1);
    const r = await submitWithdrawal(
      { ...base, orderId: o.id, customerName: o.customerName, confirmationEmail: o.email,
        items: [{ orderItemId: bySku(o.items, "TS-BLK-M"), quantity: 1 }] },
      deps(okEmail),
    );
    if (r.kind !== "created") throw new Error(`Seed withdrawal 2 failed: ${JSON.stringify(r)}`);
    clock = ago(1, 20);
    await createReturn(r.withdrawalId, "ops:demo", deps(okEmail));
  }

  // 3) Full withdrawal, confirmed, return received (refund pending).
  {
    const o = await orderWith("withdrawn_received");
    clock = ago(4);
    const r = await submitWithdrawal(
      { ...base, orderId: o.id, customerName: o.customerName, confirmationEmail: o.email,
        items: o.items.map((i) => ({ orderItemId: i.id, quantity: i.quantity })), reasonCode: "changed_mind" },
      deps(okEmail),
    );
    if (r.kind !== "created") throw new Error(`Seed withdrawal 3 failed: ${JSON.stringify(r)}`);
    const d = deps(okEmail);
    clock = ago(3, 20);
    const { returnId } = await createReturn(r.withdrawalId, "ops:demo", d);
    clock = ago(0, 6);
    await advanceReturn(returnId, "received", {}, "ops:demo", d);
  }

  const counts = {
    orders: await db.order.count(),
    withdrawals: await db.withdrawal.count(),
    events: await db.statusEvent.count(),
  };
  console.log(`Seeded ${counts.orders} orders, ${counts.withdrawals} withdrawals, ${counts.events} status events.`);
  console.log("Try: order #1001 with anna.schmidt@example.com");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
