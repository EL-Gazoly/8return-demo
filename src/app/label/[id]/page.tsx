import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { createMockLabel } from "@/server/mock-carrier";
import { verifyBasicAuth } from "@/server/ops-auth";
import { getSessionOrderId } from "@/server/session";

export const dynamic = "force-dynamic";

/** Printable mock carrier label. Visible to the shopper who owns the order, and to ops. */
export default async function LabelPage({ params }: PageProps<"/label/[id]">) {
  const { id } = await params;
  const ret = await prisma.return.findUnique({
    where: { id },
    include: { withdrawal: { include: { order: true, items: { include: { orderItem: true } } } } },
  });
  if (!ret) notFound();

  const env = getEnv();
  const isOps = verifyBasicAuth((await headers()).get("authorization"), { user: env.OPS_USER, password: env.OPS_PASSWORD }) !== null;
  const sessionOrder = await getSessionOrderId();
  if (!isOps && sessionOrder !== ret.withdrawal.orderId) notFound();

  const { trackingCode } = createMockLabel(ret.id);
  return (
    <div className="mx-auto max-w-md rounded-lg border-2 border-dashed border-zinc-400 bg-white p-6 font-mono text-sm">
      <p className="text-xs uppercase text-zinc-500">MockCarrier · return label (demo, not a real shipment)</p>
      <p className="mt-3 text-2xl font-bold tracking-widest" data-testid="tracking-code">{trackingCode}</p>
      <div className="mt-4 h-12 bg-[repeating-linear-gradient(90deg,#111_0_2px,#fff_2px_5px)]" aria-hidden />
      <dl className="mt-4 space-y-1">
        <div><dt className="inline text-zinc-500">Order: </dt><dd className="inline">{ret.withdrawal.order.orderNumber}</dd></div>
        <div><dt className="inline text-zinc-500">From: </dt><dd className="inline">{ret.withdrawal.customerName}</dd></div>
        <div><dt className="inline text-zinc-500">To: </dt><dd className="inline">Returns Dept., 12 Warehouse Road, 1000 Brussels, BE</dd></div>
      </dl>
      <ul className="mt-4 border-t border-zinc-300 pt-3">
        {ret.withdrawal.items.map((i) => (
          <li key={i.id}>{i.quantity} × {i.orderItem.title}</li>
        ))}
      </ul>
    </div>
  );
}
