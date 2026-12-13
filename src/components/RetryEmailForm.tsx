"use client";

import { useActionState } from "react";
import type { RetryState } from "@/app/status/actions";
import { secondaryButtonClass } from "@/components/ui";

type Action = (prev: RetryState, formData: FormData) => Promise<RetryState>;

export function RetryEmailForm({ action, withdrawalId, label }: { action: Action; withdrawalId: string; label: string }) {
  const [state, formAction, pending] = useActionState<RetryState, FormData>(action, {});
  return (
    <form action={formAction} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="withdrawalId" value={withdrawalId} />
      <button type="submit" className={secondaryButtonClass} disabled={pending}>{pending ? "Sending…" : label}</button>
      {state.error && <span role="alert" className="text-sm text-red-700">{state.error}</span>}
      {state.message && <span role="status" className="text-sm text-emerald-700">{state.message}</span>}
    </form>
  );
}
