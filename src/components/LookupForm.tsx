"use client";

import { useActionState } from "react";
import { type LookupState, lookupAction } from "@/app/actions";
import { buttonClass, inputClass } from "@/components/ui";

export function LookupForm() {
  const [state, action, pending] = useActionState<LookupState, FormData>(lookupAction, {});
  return (
    <form action={action} className="space-y-4" noValidate>
      {state.error && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">
          {state.error}
        </p>
      )}
      <div>
        <label htmlFor="orderNumber" className="mb-1 block text-sm font-medium">Order number</label>
        <input id="orderNumber" name="orderNumber" className={inputClass} placeholder="#1001" autoComplete="off" required aria-describedby="orderNumber-err" />
        <p id="orderNumber-err" className="mt-1 text-xs text-red-700">{state.fieldErrors?.orderNumber}</p>
      </div>
      <div>
        <label htmlFor="email" className="mb-1 block text-sm font-medium">Email address used for the order</label>
        <input id="email" name="email" type="email" className={inputClass} placeholder="you@example.com" autoComplete="email" required aria-describedby="email-err" />
        <p id="email-err" className="mt-1 text-xs text-red-700">{state.fieldErrors?.email}</p>
      </div>
      <button type="submit" className={buttonClass} disabled={pending}>
        {pending ? "Looking up…" : "Find my order"}
      </button>
    </form>
  );
}
