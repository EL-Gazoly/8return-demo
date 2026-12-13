"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { confirmWithdrawalAction } from "@/app/withdraw/actions";
import { Badge, Callout, Card, buttonClass, inputClass, secondaryButtonClass } from "@/components/ui";
import { REASON_CODES, REASON_LABELS, type ReasonCodeValue } from "@/domain/schemas";

export interface WizardItem {
  id: string;
  sku: string;
  title: string;
  remaining: number;
  priceLabel: string;
  eligible: boolean;
  explanation: string;
}

interface Props {
  orderNumber: string;
  defaultName: string;
  defaultEmail: string;
  items: WizardItem[];
}

export function WithdrawalWizard({ orderNumber, defaultName, defaultEmail, items }: Props) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [reason, setReason] = useState<ReasonCodeValue | "">("");
  const [qty, setQty] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const eligible = items.filter((i) => i.eligible);
  const selected = eligible.filter((i) => (qty[i.id] ?? 0) > 0);

  function setQuantity(item: WizardItem, value: number) {
    const clamped = Number.isFinite(value) ? Math.max(0, Math.min(item.remaining, Math.trunc(value))) : 0;
    setQty((q) => ({ ...q, [item.id]: clamped }));
  }

  function review(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError("Enter your name.");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter a valid email address.");
    if (selected.length === 0) return setError("Choose at least one item to withdraw from.");
    setError(null);
    setStep(2);
  }

  function confirm() {
    setError(null);
    startTransition(async () => {
      const result = await confirmWithdrawalAction({
        customerName: name,
        confirmationEmail: email,
        items: selected.map((i) => ({ orderItemId: i.id, quantity: qty[i.id] })),
        reasonCode: reason,
        locale: navigator.language,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      if (result.kind === "created") router.push(`/status?submitted=${result.withdrawalId}`);
      else if (result.kind === "duplicate") router.push(`/status?existing=${result.withdrawalId}`);
      else {
        setError(result.message);
        setStep(1);
      }
    });
  }

  return (
    <div className="space-y-5">
      <ol className="flex items-center gap-3 text-sm" aria-label="Progress">
        <li className={`rounded-full px-3 py-1 ${step === 1 ? "bg-indigo-600 font-semibold text-white" : "bg-indigo-100 text-indigo-700"}`}>1. Your withdrawal</li>
        <li aria-hidden className="h-px w-8 bg-zinc-300" />
        <li className={`rounded-full px-3 py-1 ${step === 2 ? "bg-indigo-600 font-semibold text-white" : "bg-zinc-200 text-zinc-500"}`}>2. Confirm</li>
      </ol>

      {error && <Callout tone="red">{error}</Callout>}

      {step === 1 ? (
        <form onSubmit={review} className="space-y-5" noValidate>
          <Card className="space-y-4">
            <h2 className="font-semibold">Your details</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="name" className="mb-1 block text-sm font-medium">Your name</label>
                <input id="name" className={inputClass} value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
              </div>
              <div>
                <label htmlFor="confirmEmail" className="mb-1 block text-sm font-medium">Send the confirmation to</label>
                <input id="confirmEmail" type="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
              </div>
            </div>
            <p className="text-sm text-zinc-600">Contract: order <strong>{orderNumber}</strong></p>
          </Card>

          <Card className="space-y-3">
            <h2 className="font-semibold">What do you withdraw from?</h2>
            <ul className="divide-y divide-zinc-100">
              {items.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3" data-testid={`wizard-item-${item.sku}`}>
                  <div>
                    <div className="font-medium">{item.title}</div>
                    <div className="text-xs text-zinc-500">{item.sku} · {item.priceLabel}</div>
                    {!item.eligible && <p className="mt-1 text-xs text-zinc-600">{item.explanation}</p>}
                  </div>
                  {item.eligible ? (
                    <div className="flex items-center gap-2">
                      <label htmlFor={`qty-${item.id}`} className="text-sm text-zinc-600">Quantity (up to {item.remaining})</label>
                      <input
                        id={`qty-${item.id}`}
                        type="number"
                        min={0}
                        max={item.remaining}
                        step={1}
                        className="w-20 rounded-md border border-zinc-300 px-2 py-1 text-sm"
                        value={qty[item.id] ?? 0}
                        onChange={(e) => setQuantity(item, Number(e.target.value))}
                      />
                      {item.remaining === 1 && (
                        <button type="button" className="text-xs underline" onClick={() => setQuantity(item, (qty[item.id] ?? 0) > 0 ? 0 : 1)}>
                          {(qty[item.id] ?? 0) > 0 ? "Deselect" : "Select"}
                        </button>
                      )}
                    </div>
                  ) : (
                    <Badge tone="red">Not available</Badge>
                  )}
                </li>
              ))}
            </ul>
          </Card>

          <Card className="space-y-2">
            <label htmlFor="reason" className="block font-semibold">Reason <span className="font-normal text-zinc-500">(optional)</span></label>
            <select id="reason" className={inputClass} value={reason} onChange={(e) => setReason(e.target.value as ReasonCodeValue | "")}>
              <option value="">I would rather not say</option>
              {REASON_CODES.map((c) => (
                <option key={c} value={c}>{REASON_LABELS[c]}</option>
              ))}
            </select>
            <p className="text-xs text-zinc-500">You do not need to give a reason.</p>
          </Card>

          <button type="submit" className={buttonClass}>Review your withdrawal</button>
        </form>
      ) : (
        <div className="space-y-5">
          <Card className="space-y-3" >
            <h2 className="font-semibold">Check your withdrawal statement</h2>
            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
              <dt className="text-zinc-500">Name</dt><dd data-testid="review-name">{name}</dd>
              <dt className="text-zinc-500">Contract</dt><dd>Order {orderNumber}</dd>
              <dt className="text-zinc-500">Withdrawing from</dt>
              <dd>
                <ul>
                  {selected.map((i) => (
                    <li key={i.id}>{qty[i.id]} × {i.title} <span className="text-zinc-500">({i.sku})</span></li>
                  ))}
                </ul>
              </dd>
              <dt className="text-zinc-500">Confirmation sent to</dt><dd data-testid="review-email">{email}</dd>
              <dt className="text-zinc-500">Reason</dt><dd>{reason ? REASON_LABELS[reason] : "None given"}</dd>
            </dl>
          </Card>
          <p className="text-sm text-zinc-600">
            Your withdrawal is only sent once you choose <strong>Confirm withdrawal</strong>. We will then email you an
            acknowledgement with the date and time.
          </p>
          <div className="flex gap-3">
            <button type="button" className={buttonClass} onClick={confirm} disabled={pending}>Confirm withdrawal</button>
            <button type="button" className={secondaryButtonClass} onClick={() => setStep(1)} disabled={pending}>Back</button>
          </div>
        </div>
      )}
    </div>
  );
}
