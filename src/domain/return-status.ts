export type ReturnStatus = "return_created" | "received" | "refunded" | "rejected";

/**
 * Forward-only return lifecycle: return_created -> received -> refunded, or rejected (with a
 * mandatory reason) from return_created or received. `refunded` and `rejected` are terminal.
 * Rejecting a return never touches the withdrawal: the consumer's declaration stands.
 */
const TRANSITIONS: Record<ReturnStatus, ReadonlyArray<ReturnStatus>> = {
  return_created: ["received", "rejected"],
  received: ["refunded", "rejected"],
  refunded: [],
  rejected: [],
};

export function allowedNextStatuses(from: ReturnStatus): ReadonlyArray<ReturnStatus> {
  return TRANSITIONS[from];
}

export function canTransition(from: ReturnStatus, to: ReturnStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export class DomainError extends Error {
  constructor(
    readonly code:
      | "invalid_transition"
      | "rejection_reason_required"
      | "not_found"
      | "return_exists"
      | "state_conflict",
    message: string,
  ) {
    super(message);
    this.name = "DomainError";
  }
}

export const MIN_REJECTION_REASON_LENGTH = 3;

export function assertTransition(from: ReturnStatus, to: ReturnStatus, rejectionReason?: string): void {
  if (!canTransition(from, to)) {
    throw new DomainError("invalid_transition", `A return cannot move from "${from}" to "${to}".`);
  }
  if (to === "rejected" && (rejectionReason ?? "").trim().length < MIN_REJECTION_REASON_LENGTH) {
    throw new DomainError("rejection_reason_required", "A rejection reason is mandatory.");
  }
}
