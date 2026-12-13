import { redirect } from "next/navigation";
import { WithdrawalWizard } from "@/components/WithdrawalWizard";
import { formatMoney } from "@/lib/format";
import { loadSessionOrder } from "@/server/page-data";

export const dynamic = "force-dynamic";

export default async function WithdrawPage() {
  const { order, assessment } = await loadSessionOrder();
  if (!assessment.anyEligible) redirect("/order");
  const byId = new Map(assessment.items.map((a) => [a.itemId, a]));

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">Withdraw from contract</h1>
      <WithdrawalWizard
        orderNumber={order.orderNumber}
        defaultName={order.customerName}
        defaultEmail={order.email}
        items={order.items.map((item) => {
          const a = byId.get(item.id)!;
          return {
            id: item.id,
            sku: item.sku,
            title: item.title,
            remaining: a.remainingQuantity,
            priceLabel: formatMoney(item.priceCents, order.currency),
            eligible: a.eligible,
            explanation: a.explanation,
          };
        })}
      />
    </div>
  );
}
