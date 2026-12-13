"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { defaultDeps } from "@/server/deps";
import { getSessionOrderId } from "@/server/session";
import { sendAcknowledgement } from "@/server/withdrawals";

export interface RetryState {
  message?: string;
  error?: string;
}

/** Shopper-side retry of the acknowledgement email. Only for a withdrawal of the session's own order. */
export async function retryMyConfirmationAction(_prev: RetryState, formData: FormData): Promise<RetryState> {
  const orderId = await getSessionOrderId();
  const id = String(formData.get("withdrawalId") ?? "");
  if (!orderId) return { error: "Your session expired. Please look up your order again." };
  const w = await prisma.withdrawal.findFirst({ where: { id, orderId }, select: { id: true } });
  if (!w) return { error: "Withdrawal not found." };
  const outcome = await sendAcknowledgement(w.id, "shopper", defaultDeps());
  revalidatePath("/status");
  revalidatePath("/ops");
  if (outcome.kind === "failed") return { error: "We still could not send the email. Your withdrawal is valid; we will keep trying." };
  return { message: "Confirmation email sent." };
}
