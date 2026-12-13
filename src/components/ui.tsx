import type { ReactNode } from "react";

const TONES = {
  green: "bg-emerald-50 text-emerald-800 ring-emerald-600/20",
  amber: "bg-amber-50 text-amber-900 ring-amber-600/30",
  red: "bg-red-50 text-red-800 ring-red-600/20",
  blue: "bg-sky-50 text-sky-800 ring-sky-600/20",
  grey: "bg-zinc-100 text-zinc-700 ring-zinc-500/20",
} as const;

export type Tone = keyof typeof TONES;

export function Badge({ tone = "grey", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${TONES[tone]}`}>
      {children}
    </span>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-zinc-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.05),0_1px_3px_rgba(16,24,40,0.04)] ${className}`}>{children}</section>;
}

export function Callout({ tone, children }: { tone: "green" | "amber" | "blue" | "red"; children: ReactNode }) {
  const styles = {
    green: "border-emerald-300 bg-emerald-50 text-emerald-900",
    amber: "border-amber-300 bg-amber-50 text-amber-900",
    blue: "border-sky-300 bg-sky-50 text-sky-900",
    red: "border-red-300 bg-red-50 text-red-900",
  } as const;
  return (
    <div role={tone === "red" ? "alert" : "status"} className={`rounded-lg border-l-4 border-y border-r px-4 py-3 text-sm leading-relaxed ${styles[tone]}`}>
      {children}
    </div>
  );
}

export const buttonClass =
  "inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-500 active:bg-indigo-700 disabled:opacity-50";
export const secondaryButtonClass =
  "inline-flex items-center justify-center rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-900 shadow-sm transition-colors hover:bg-zinc-50 disabled:opacity-50";
export const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm shadow-sm transition-colors placeholder:text-zinc-400 hover:border-zinc-400 focus:border-indigo-500";

export function withdrawalTone(status: string): Tone {
  return status === "confirmation_sent" ? "green" : "amber";
}

export function returnTone(status: string): Tone {
  switch (status) {
    case "refunded":
      return "green";
    case "rejected":
      return "red";
    case "received":
      return "blue";
    default:
      return "amber";
  }
}

export const STATUS_LABELS: Record<string, string> = {
  submitted: "Submitted",
  confirmation_sent: "Confirmation sent",
  return_created: "Return created",
  received: "Received",
  refunded: "Refunded",
  rejected: "Rejected",
};
