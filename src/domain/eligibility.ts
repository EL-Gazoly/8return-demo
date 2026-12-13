import { type WindowOptions, type WithdrawalWindow, computeWindow, isTimely } from "./window";

export type IneligibleReason =
  | "order_cancelled"
  | "personalised"
  | "digital_content_waived"
  | "fully_withdrawn"
  | "window_expired";

export interface AssessableItem {
  id: string;
  quantity: number;
  deliveredAt: Date | null;
  isDigital: boolean;
  digitalConsentAt: Date | null;
  digitalAcknowledgedAt: Date | null;
  digitalSupplyStartedAt: Date | null;
  isPersonalised: boolean;
  isFinalSale: boolean;
  finalSaleNote: string | null;
}

export interface AssessableOrder {
  status: "processing" | "shipped" | "delivered" | "cancelled";
  items: ReadonlyArray<AssessableItem>;
}

export interface ItemAssessment {
  itemId: string;
  eligible: boolean;
  reason: IneligibleReason | null;
  /** Shopper-facing explanation. Always set. */
  explanation: string;
  withdrawnQuantity: number;
  remainingQuantity: number;
  /** Ops-only information. A final-sale flag NEVER removes the right of withdrawal on its own. */
  isFinalSale: boolean;
  finalSaleNote: string | null;
  /** Digital item whose exclusion conditions are NOT all met, so the right still applies. */
  digitalExclusionNotApplicable: boolean;
}

export interface OrderAssessment {
  window: WithdrawalWindow;
  items: ItemAssessment[];
  anyEligible: boolean;
}

/**
 * Digital content not on a tangible medium is excluded only if ALL of these are recorded:
 * the consumer's prior express consent, their acknowledgement that they lose the right of
 * withdrawal, and that supply has actually started (Directive 2011/83/EU, Art. 16(m)).
 */
export function isDigitalWaived(item: AssessableItem): boolean {
  return (
    item.isDigital &&
    item.digitalConsentAt !== null &&
    item.digitalAcknowledgedAt !== null &&
    item.digitalSupplyStartedAt !== null
  );
}

const EXPLANATIONS: Record<IneligibleReason, string> = {
  order_cancelled: "This order was cancelled, so there is no contract left to withdraw from.",
  personalised:
    "Made to your specifications or clearly personalised, so the right of withdrawal does not apply to it.",
  digital_content_waived:
    "Digital content whose supply started after you gave your consent and acknowledged that you lose the right of withdrawal.",
  fully_withdrawn: "Already withdrawn from in full.",
  window_expired: "The 14-day withdrawal period for this order has ended.",
};

export function explain(reason: IneligibleReason): string {
  return EXPLANATIONS[reason];
}

/**
 * @param withdrawnByItem quantity already covered by earlier withdrawals, per order item id.
 *        A rejected return does NOT give quantity back: the withdrawal itself still stands.
 * @param now the time of the (attempted) submission; timeliness is judged against it.
 */
export function assessOrder(
  order: AssessableOrder,
  withdrawnByItem: ReadonlyMap<string, number>,
  now: Date,
  options: WindowOptions,
): OrderAssessment {
  const window = computeWindow(
    order.items.map((i) => i.deliveredAt),
    options,
  );
  const timely = isTimely(window, now);

  const items = order.items.map((item): ItemAssessment => {
    const withdrawnQuantity = withdrawnByItem.get(item.id) ?? 0;
    const remainingQuantity = Math.max(item.quantity - withdrawnQuantity, 0);

    let reason: IneligibleReason | null = null;
    if (order.status === "cancelled") reason = "order_cancelled";
    else if (item.isPersonalised) reason = "personalised";
    else if (isDigitalWaived(item)) reason = "digital_content_waived";
    else if (remainingQuantity === 0) reason = "fully_withdrawn";
    else if (!timely) reason = "window_expired";

    return {
      itemId: item.id,
      eligible: reason === null,
      reason,
      explanation: reason ? explain(reason) : "You can withdraw from this item.",
      withdrawnQuantity,
      remainingQuantity: reason === "fully_withdrawn" ? 0 : remainingQuantity,
      isFinalSale: item.isFinalSale,
      finalSaleNote: item.finalSaleNote,
      digitalExclusionNotApplicable: item.isDigital && !isDigitalWaived(item),
    };
  });

  return { window, items, anyEligible: items.some((i) => i.eligible) };
}
