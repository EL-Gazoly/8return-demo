import { prisma } from "@/lib/db";
import { Card, STATUS_LABELS, buttonClass, inputClass } from "@/components/ui";
import { LocalTime } from "@/components/LocalTime";
import { normalizeOrderNumber } from "@/domain/schemas";

export const dynamic = "force-dynamic";

export default async function AuditPage({ searchParams }: PageProps<"/ops/audit">) {
  const sp = await searchParams;
  const q = typeof sp.order === "string" ? sp.order.trim() : "";
  const order = q ? await prisma.order.findUnique({ where: { orderNumber: normalizeOrderNumber(q) } }) : null;

  const events = q
    ? order
      ? await prisma.statusEvent.findMany({ where: { orderId: order.id }, orderBy: { createdAt: "desc" } })
      : []
    : await prisma.statusEvent.findMany({ orderBy: { createdAt: "desc" }, take: 200 });

  const orderIds = [...new Set(events.map((e) => e.orderId))];
  const orders = await prisma.order.findMany({ where: { id: { in: orderIds } }, select: { id: true, orderNumber: true } });
  const numberOf = new Map(orders.map((o) => [o.id, o.orderNumber]));

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Audit log</h1>
        <p className="mt-1 text-sm text-zinc-600">Every status change, who made it and when (shown in your local time; hover for UTC).</p>
      </div>
      <form method="get" className="flex items-end gap-3">
        <div>
          <label htmlFor="order" className="mb-1 block text-sm font-medium">Filter by order number</label>
          <input id="order" name="order" defaultValue={q} placeholder="#1018" className={`${inputClass} w-48`} />
        </div>
        <button type="submit" className={buttonClass}>Filter</button>
        {q && <a href="/ops/audit" className="text-sm underline">Clear</a>}
      </form>
      {q && !order && <p className="text-sm text-zinc-600" data-testid="audit-empty">No order {normalizeOrderNumber(q)}.</p>}
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm" data-testid="audit-table">
          <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase tracking-wide text-zinc-500">
            <tr>
              <th className="px-3 py-3">When</th>
              <th className="px-3 py-3">Order</th>
              <th className="px-3 py-3">Entity</th>
              <th className="px-3 py-3">Change</th>
              <th className="px-3 py-3">Actor</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {events.length === 0 && (
              <tr><td colSpan={5} className="px-3 py-6 text-center text-zinc-500">No events.</td></tr>
            )}
            {events.map((e) => (
              <tr key={e.id} data-testid="audit-row">
                <td className="px-3 py-2 whitespace-nowrap"><LocalTime iso={e.createdAt.toISOString()} long /></td>
                <td className="px-3 py-2">{numberOf.get(e.orderId)}</td>
                <td className="px-3 py-2">{e.entityType} <span className="font-mono text-xs text-zinc-500">{e.entityId.slice(0, 8)}</span></td>
                <td className="px-3 py-2">
                  {e.fromStatus ? STATUS_LABELS[e.fromStatus] : "(new)"} → <strong>{STATUS_LABELS[e.toStatus]}</strong>
                </td>
                <td className="px-3 py-2 font-mono text-xs">{e.actor}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
