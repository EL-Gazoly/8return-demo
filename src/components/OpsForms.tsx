"use client";

import { useActionState } from "react";
import type { OpsState } from "@/app/ops/actions";
import { buttonClass, inputClass, secondaryButtonClass } from "@/components/ui";

type Action = (prev: OpsState, formData: FormData) => Promise<OpsState>;

/** A one-button form that posts hidden fields to a server action and shows its error. */
export function OpsButton({
  action,
  fields,
  label,
  variant = "primary",
}: {
  action: Action;
  fields: Record<string, string>;
  label: string;
  variant?: "primary" | "secondary";
}) {
  const [state, formAction, pending] = useActionState<OpsState, FormData>(action, {});
  return (
    <form action={formAction} className="inline-flex flex-col gap-1">
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <button type="submit" disabled={pending} className={`${variant === "primary" ? buttonClass : secondaryButtonClass} !px-3 !py-1.5 !text-xs`}>
        {pending ? "…" : label}
      </button>
      {state.error && <span role="alert" className="max-w-48 text-xs text-red-700">{state.error}</span>}
    </form>
  );
}

/** Rejecting a return needs a reason; the field is required in the browser and on the server. */
export function RejectForm({ action, returnId }: { action: Action; returnId: string }) {
  const [state, formAction, pending] = useActionState<OpsState, FormData>(action, {});
  return (
    <details className="text-xs">
      <summary className="cursor-pointer text-red-700 underline">Reject return…</summary>
      <form action={formAction} className="mt-2 flex w-56 flex-col gap-2">
        <input type="hidden" name="returnId" value={returnId} />
        <input type="hidden" name="to" value="rejected" />
        <label htmlFor={`reason-${returnId}`} className="font-medium">Reason (required)</label>
        <input id={`reason-${returnId}`} name="rejectionReason" required minLength={3} className={`${inputClass} !py-1 !text-xs`} placeholder="e.g. item used, not just inspected" />
        <button type="submit" disabled={pending} className="rounded-full bg-brand-red px-4 py-1.5 text-xs font-medium text-white hover:bg-red-800 disabled:opacity-50">
          Reject return
        </button>
        {state.error && <span role="alert" className="text-red-700">{state.error}</span>}
      </form>
    </details>
  );
}
