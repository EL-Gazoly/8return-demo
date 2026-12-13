import Link from "next/link";
import { prisma } from "@/lib/db";
import { endSessionAction } from "@/app/actions";
import { Badge, Callout, Card, buttonClass, secondaryButtonClass } from "@/components/ui";
import { LocalTime } from "@/components/LocalTime";
import { formatMoney } from "@/lib/format";
import { formatYmd } from "@/lib/ymd";
import { ymdKey } from "@/domain/dates";
import { loadSessionOrder } from "@/server/page-data";

export const dynamic = "force-dynamic";

export default async function OrderPage() {
  const { order, assessment, timeZone } = await loadSessionOrder();
  const withdrawals = await prisma.withdrawal.count({ where: { orderId: order.id } });
  const byId = new Map(assessment.items.map((a) => [a.itemId, a]));
  const w = assessment.window;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Order {order.orderNumber}</h1>
          <p className="mt-1 text-sm text-zinc-600">
            {order.customerName} · placed <LocalTime iso={order.placedAt.toISOString()} /> ·{" "}
            {formatMoney(order.totalCents, order.currency)}
          </p>
        </div>
        <form action={endSessionAction}>
          <button className="text-sm text-zinc-500 underline hover:text-zinc-800" type="submit">Not your order? Start over</button>
        </form>
      </div>

      {w.state === "not_started" ? (
        <Callout tone="blue">
          Your order has not been fully delivered yet. You can withdraw already now. Your 14-day withdrawal period starts
          when the last item arrives.
        </Callout>
      ) : (
        <Callout tone={assessment.anyEligible ? "green" : "amber"}>
          <strong data-testid="window-end">
            {assessment.anyEligible ? "You can withdraw until the end of " : "The withdrawal period ended at the end of "}
            {formatYmd(w.endsOn)}
          </strong>{" "}
          ({timeZone} time).
          {ymdKey(w.rawEndsOn) !== ymdKey(w.endsOn) && (
            <> The 14th day, {formatYmd(w.rawEndsOn)}, is a weekend or public holiday, so the period runs to the next working day.</>
          )}
        </Callout>
      )}

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase tracking-wide text-zinc-500">
            <tr>
              <th className="px-4 py-3">Item</th>
              <th className="px-4 py-3">Qty</th>
              <th className="px-4 py-3">Price</th>
              <th className="px-4 py-3">Can you withdraw?</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {order.items.map((item) => {
              const a = byId.get(item.id)!;
              return (
                <tr key={item.id} data-testid={`item-${item.sku}`}>
                  <td className="px-4 py-3">
                    <div className="font-medium">{item.title}</div>
                    <div className="text-xs text-zinc-500">{item.sku}</div>
                  </td>
                  <td className="px-4 py-3">
                    {item.quantity}
                    {a.withdrawnQuantity > 0 && (
                      <div className="text-xs text-zinc-500">{a.withdrawnQuantity} already withdrawn</div>
                    )}
                  </td>
                  <td className="px-4 py-3">{formatMoney(item.priceCents, order.currency)}</td>
                  <td className="px-4 py-3">
                    {a.eligible ? (
                      <Badge tone="green">Yes{a.withdrawnQuantity > 0 ? `: ${a.remainingQuantity} left` : ""}</Badge>
                    ) : (
                      <div>
                        <Badge tone="red">No</Badge>
                        <p className="mt-1 max-w-xs text-xs text-zinc-600">{a.explanation}</p>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        {assessment.anyEligible && (
          <Link href="/withdraw" className={buttonClass}>Withdraw from contract here</Link>
        )}
        {withdrawals > 0 && (
          <Link href="/status" className={secondaryButtonClass}>
            Track your withdrawal{withdrawals > 1 ? "s" : ""} ({withdrawals})
          </Link>
        )}
      </div>
      {!assessment.anyEligible && (
        <p className="text-sm text-zinc-600">
          Nothing in this order can be withdrawn from online. If you think this is wrong, contact the shop and mention
          your order number.
        </p>
      )}
    </div>
  );
}
