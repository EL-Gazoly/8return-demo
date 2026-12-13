"use server";

import { revalidatePath } from "next/cache";
import { defaultDeps } from "@/server/deps";
import { getSessionOrderId } from "@/server/session";
import { submitWithdrawal } from "@/server/withdrawals";
import type { SubmitWithdrawalInput } from "@/domain/schemas";

export type WithdrawalActionResult =
  | { kind: "created"; withdrawalId: string }
  | { kind: "duplicate"; withdrawalId: string }
  | { kind: "rejected"; message: string };

/** Step 2 ("Confirm withdrawal"). The order comes from the session, never from the client. */
export async function confirmWithdrawalAction(
  input: Omit<SubmitWithdrawalInput, "orderId">,
): Promise<WithdrawalActionResult> {
  const orderId = await getSessionOrderId();
  if (!orderId) return { kind: "rejected", message: "Your session expired. Please look up your order again." };

  const result = await submitWithdrawal({ ...input, orderId }, defaultDeps());
  revalidatePath("/status");
  revalidatePath("/ops");
  if (result.kind === "created") return { kind: "created", withdrawalId: result.withdrawalId };
  if (result.kind === "duplicate") return { kind: "duplicate", withdrawalId: result.withdrawalId };
  return { kind: "rejected", message: result.message };
}
