import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { Badge, Callout, Card, STATUS_LABELS, buttonClass, returnTone, withdrawalTone } from "@/components/ui";
import { LocalTime } from "@/components/LocalTime";
import { RetryEmailForm } from "@/components/RetryEmailForm";
import { REASON_LABELS, type ReasonCodeValue } from "@/domain/schemas";
import { getSessionOrderId } from "@/server/session";
import { retryMyConfirmationAction } from "./actions";

export const dynamic = "force-dynamic";

const EVENT_LABELS: Record<string, string> = {
  "withdrawal:submitted": "Withdrawal submitted",
  "withdrawal:confirmation_sent": "Confirmation email sent",
  "return:return_created": "Return label created",
  "return:received": "Return received by the shop",
  "return:refunded": "Refund issued",
  "return:rejected": "Return rejected",
};

export default async function StatusPage({ searchParams }: PageProps<"/status">) {
  const orderId = await getSessionOrderId();
  if (!orderId) redirect("/");
  const sp = await searchParams;
  const submitted = typeof sp.submitted === "string" ? sp.submitted : undefined;
  const existing = typeof sp.existing === "string" ? sp.existing : undefined;

  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) redirect("/");
  const withdrawals = await prisma.withdrawal.findMany({
    where: { orderId },
    orderBy: { submittedAt: "desc" },
    include: { items: { include: { orderItem: true } }, return: true },
  });
  const events = await prisma.statusEvent.findMany({ where: { orderId }, orderBy: { createdAt: "asc" } });
  const eventsFor = (id: string) => events.filter((e) => e.entityId === id);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Your withdrawals</h1>
          <p className="mt-1 text-sm text-zinc-600">Order {order.orderNumber}</p>
        </div>
        <Link href="/order" className="text-sm underline">Back to your order</Link>
      </div>

      {submitted && withdrawals.some((w) => w.id === submitted) && (
        <Callout tone="green">
          <p className="font-semibold">Your withdrawal was received.</p>
          <p data-testid="submitted-at">
            Submitted on{" "}
            <LocalTime iso={withdrawals.find((w) => w.id === submitted)!.submittedAt.toISOString()} long />.
          </p>
        </Callout>
      )}
      {existing && (
        <Callout tone="amber">
          <span data-testid="existing-banner">
            You have already withdrawn from these items. Nothing new was submitted. Your existing withdrawal is shown below.
          </span>
        </Callout>
      )}

      {withdrawals.length === 0 && (
        <Card>
          <p className="text-sm text-zinc-600">You have not made a withdrawal for this order.</p>
        </Card>
      )}

      {withdrawals.map((w) => {
        const highlight = w.id === submitted || w.id === existing;
        return (
          <Card key={w.id} className={highlight ? "ring-2 ring-emerald-500" : ""}>
            <div data-testid="withdrawal-card" data-withdrawal-id={w.id} className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">Withdrawal {w.id.slice(0, 8).toUpperCase()}</h2>
                  <p className="text-sm text-zinc-600">
                    Submitted <LocalTime iso={w.submittedAt.toISOString()} long />
                  </p>
                </div>
                <div className="flex gap-2">
                  <Badge tone={withdrawalTone(w.status)}>{STATUS_LABELS[w.status]}</Badge>
                  {w.return && <Badge tone={returnTone(w.return.status)}>Return: {STATUS_LABELS[w.return.status]}</Badge>}
                </div>
              </div>

              <ul className="text-sm">
                {w.items.map((i) => (
                  <li key={i.id}>{i.quantity} × {i.orderItem.title} <span className="text-zinc-500">({i.orderItem.sku})</span></li>
                ))}
              </ul>
              <p className="text-sm text-zinc-600">
                Confirmation email: {w.confirmationEmail}
                {w.reasonCode && <> · Reason: {REASON_LABELS[w.reasonCode as ReasonCodeValue]}</>}
              </p>

              {w.status === "submitted" && (
                <Callout tone="amber">
                  <p>
                    We could not send your confirmation email yet. <strong>Your withdrawal is valid</strong>, and it was
                    recorded at the time shown above.
                  </p>
                  <div className="mt-2">
                    <RetryEmailForm action={retryMyConfirmationAction} withdrawalId={w.id} label="Send the confirmation email again" />
                  </div>
                </Callout>
              )}

              {w.return?.status === "return_created" && w.return.labelUrl && (
                <div className="flex items-center gap-3 text-sm">
                  <span>Next step: send the goods back.</span>
                  <Link href={w.return.labelUrl} className={buttonClass}>Open your return label</Link>
                </div>
              )}
              {w.return?.status === "rejected" && (
                <Callout tone="red">
                  <p className="font-semibold">The shop rejected the return of the goods.</p>
                  <p>Reason: {w.return.rejectionReason}</p>
                  <p className="mt-1">Your withdrawal itself is unaffected and remains on record.</p>
                </Callout>
              )}

              <div>
                <h3 className="mb-2 text-sm font-medium">History</h3>
                <ol className="space-y-1 border-l border-zinc-200 pl-4 text-sm">
                  {[...eventsFor(w.id), ...(w.return ? eventsFor(w.return.id) : [])]
                    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
                    .map((e) => (
                      <li key={e.id}>
                        <span className="font-medium">{EVENT_LABELS[`${e.entityType}:${e.toStatus}`] ?? e.toStatus}</span>{" "}
                        <span className="text-zinc-500"><LocalTime iso={e.createdAt.toISOString()} /></span>
                      </li>
                    ))}
                </ol>
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
