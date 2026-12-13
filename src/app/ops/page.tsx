import { prisma } from "@/lib/db";
import { Badge, Card, STATUS_LABELS, returnTone, withdrawalTone } from "@/components/ui";
import { LocalTime } from "@/components/LocalTime";
import { OpsButton, RejectForm } from "@/components/OpsForms";
import { RetryEmailForm } from "@/components/RetryEmailForm";
import { allowedNextStatuses, type ReturnStatus } from "@/domain/return-status";
import { REASON_LABELS, type ReasonCodeValue } from "@/domain/schemas";
import { refundDeadline } from "@/domain/window";
import { formatDate } from "@/lib/format";
import { nowMs } from "@/lib/clock";
import { advanceReturnAction, createReturnAction, retryEmailOpsAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function OpsQueuePage() {
  const withdrawals = await prisma.withdrawal.findMany({
    orderBy: { submittedAt: "desc" },
    include: { order: true, items: { include: { orderItem: true } }, return: true },
  });
  const now = nowMs();

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Withdrawals queue</h1>
        <p className="mt-1 text-sm text-zinc-600">
          A withdrawal is the customer&apos;s legal declaration; a return is the logistics that follows. Rejecting a
          return never undoes the withdrawal.
        </p>
      </div>

      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[64rem] text-left text-sm" data-testid="ops-queue">
          <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase tracking-wide text-zinc-500">
            <tr>
              <th className="px-3 py-3">Submitted</th>
              <th className="px-3 py-3">Order</th>
              <th className="px-3 py-3">Items</th>
              <th className="px-3 py-3">Reason</th>
              <th className="px-3 py-3">Status</th>
              <th className="px-3 py-3">Refund due</th>
              <th className="px-3 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 align-top">
            {withdrawals.length === 0 && (
              <tr><td colSpan={7} className="px-3 py-6 text-center text-zinc-500">No withdrawals yet.</td></tr>
            )}
            {withdrawals.map((w) => {
              const ret = w.return;
              const due = refundDeadline(w.submittedAt);
              const settled = ret?.status === "refunded" || ret?.status === "rejected";
              const overdue = !settled && due.getTime() < now;
              const next: ReadonlyArray<ReturnStatus> = ret ? allowedNextStatuses(ret.status) : [];
              return (
                <tr key={w.id} data-testid="ops-row" data-order={w.order.orderNumber} data-withdrawal-id={w.id}>
                  <td className="px-3 py-3 whitespace-nowrap"><LocalTime iso={w.submittedAt.toISOString()} /></td>
                  <td className="px-3 py-3">
                    <div className="font-medium">{w.order.orderNumber}</div>
                    <div className="text-xs text-zinc-500">{w.customerName}</div>
                  </td>
                  <td className="px-3 py-3">
                    <ul className="space-y-2">
                      {w.items.map((i) => (
                        <li key={i.id}>
                          {i.quantity} × {i.orderItem.title}
                          <div className="mt-0.5 flex flex-wrap gap-1">
                            {i.orderItem.isFinalSale && (
                              <span data-testid="final-sale-flag"><Badge tone="amber">Final sale (right still applies)</Badge></span>
                            )}
                            {i.orderItem.isDigital && <Badge tone="blue">Digital</Badge>}
                          </div>
                          {i.orderItem.isFinalSale && i.orderItem.finalSaleNote && (
                            <p className="mt-1 max-w-xs text-xs text-amber-800" data-testid="final-sale-note">{i.orderItem.finalSaleNote}</p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td className="px-3 py-3 text-zinc-700">{w.reasonCode ? REASON_LABELS[w.reasonCode as ReasonCodeValue] : <span className="text-zinc-400">none given</span>}</td>
                  <td className="px-3 py-3">
                    <div className="flex flex-col items-start gap-1">
                      <Badge tone={withdrawalTone(w.status)}>Withdrawal: {STATUS_LABELS[w.status]}</Badge>
                      {ret ? <Badge tone={returnTone(ret.status)}>Return: {STATUS_LABELS[ret.status]}</Badge> : <Badge>No return yet</Badge>}
                      {ret?.status === "rejected" && (
                        <p className="max-w-xs text-xs text-red-800" data-testid="rejection-reason">Rejected: {ret.rejectionReason}</p>
                      )}
                      {w.status === "submitted" && w.confirmationError && (
                        <p className="max-w-xs text-xs text-red-800" data-testid="email-error">Email failed: {w.confirmationError}</p>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    {ret?.status === "refunded" ? (
                      <span className="text-xs text-zinc-500">Refunded</span>
                    ) : (
                      <div>
                        <div className={overdue ? "font-semibold text-red-700" : ""} data-testid="refund-due">
                          {formatDate(due, "en-GB", "UTC")}
                          {overdue && " (overdue)"}
                        </div>
                        <p className="mt-0.5 max-w-[11rem] text-xs text-zinc-500">
                          14 days from withdrawal. May be withheld until the goods arrive or proof of dispatch is shown.
                        </p>
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-col items-start gap-2">
                      {w.status === "submitted" && (
                        <RetryEmailForm action={retryEmailOpsAction} withdrawalId={w.id} label="Retry email" />
                      )}
                      {!ret && <OpsButton action={createReturnAction} fields={{ withdrawalId: w.id }} label="Create return label" />}
                      {ret?.labelUrl && <a href={ret.labelUrl} className="text-xs underline">View label</a>}
                      {ret && next.includes("received") && (
                        <OpsButton action={advanceReturnAction} fields={{ returnId: ret.id, to: "received" }} label="Mark received" />
                      )}
                      {ret && next.includes("refunded") && (
                        <OpsButton action={advanceReturnAction} fields={{ returnId: ret.id, to: "refunded" }} label="Mark refunded" />
                      )}
                      {ret && next.includes("rejected") && <RejectForm action={advanceReturnAction} returnId={ret.id} />}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
