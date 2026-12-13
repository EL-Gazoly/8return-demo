"use server";

import { revalidatePath } from "next/cache";
import { DomainError, type ReturnStatus } from "@/domain/return-status";
import { defaultDeps } from "@/server/deps";
import { advanceReturn, createReturn } from "@/server/returns";
import { sendAcknowledgement } from "@/server/withdrawals";
import type { RetryState } from "@/app/status/actions";

export interface OpsState {
  error?: string;
}

function toState(err: unknown): OpsState {
  if (err instanceof DomainError) return { error: err.message };
  console.error("[ops action]", err);
  return { error: "Something went wrong. Please try again." };
}

/** The demo has no ops login, so every ops action is recorded under this one actor. */
const OPS_ACTOR = "ops:demo";

export async function createReturnAction(_prev: OpsState, formData: FormData): Promise<OpsState> {
  const actor = OPS_ACTOR;
  try {
    await createReturn(String(formData.get("withdrawalId") ?? ""), actor, defaultDeps());
  } catch (err) {
    // Double click / another operator got there first: not an error worth showing.
    if (!(err instanceof DomainError && err.code === "return_exists")) return toState(err);
  }
  revalidatePath("/ops");
  revalidatePath("/ops/audit");
  return {};
}

const TARGETS: ReadonlySet<string> = new Set<ReturnStatus>(["received", "refunded", "rejected"]);

export async function advanceReturnAction(_prev: OpsState, formData: FormData): Promise<OpsState> {
  const actor = OPS_ACTOR;
  const to = String(formData.get("to") ?? "");
  if (!TARGETS.has(to)) return { error: "Unknown status." };
  try {
    await advanceReturn(
      String(formData.get("returnId") ?? ""),
      to as ReturnStatus,
      { rejectionReason: String(formData.get("rejectionReason") ?? "") },
      actor,
      defaultDeps(),
    );
  } catch (err) {
    return toState(err);
  }
  revalidatePath("/ops");
  revalidatePath("/ops/audit");
  return {};
}

export async function retryEmailOpsAction(_prev: RetryState, formData: FormData): Promise<RetryState> {
  const actor = OPS_ACTOR;
  try {
    const outcome = await sendAcknowledgement(String(formData.get("withdrawalId") ?? ""), actor, defaultDeps());
    revalidatePath("/ops");
    revalidatePath("/ops/audit");
    if (outcome.kind === "failed") return { error: outcome.error };
    return { message: outcome.kind === "sent" ? "Email sent." : "Already sent." };
  } catch (err) {
    const s = toState(err);
    return { error: s.error };
  }
}
