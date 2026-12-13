import type { ReactNode } from "react";

const TONES = {
  green: "bg-lime/50 text-navy ring-navy/15",
  amber: "bg-amber-50 text-amber-900 ring-amber-600/30",
  red: "bg-red-50 text-red-800 ring-red-600/20",
  blue: "bg-teal/10 text-teal ring-teal/25",
  grey: "bg-mist text-navy/70 ring-navy/15",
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
  return <section className={`rounded-2xl bg-white p-6 ${className}`}>{children}</section>;
}

export function Callout({ tone, children }: { tone: "green" | "amber" | "blue" | "red"; children: ReactNode }) {
  const styles = {
    green: "border-lime bg-lime/30 text-navy",
    amber: "border-amber-300 bg-amber-50 text-amber-900",
    blue: "border-teal bg-teal/10 text-navy",
    red: "border-red-300 bg-red-50 text-red-900",
  } as const;
  return (
    <div role={tone === "red" ? "alert" : "status"} className={`rounded-lg border-l-4 border-y border-r px-4 py-3 text-sm leading-relaxed ${styles[tone]}`}>
      {children}
    </div>
  );
}

export const buttonClass =
  "inline-flex items-center justify-center whitespace-nowrap rounded-full bg-lime px-6 py-3 text-base font-medium text-navy transition-colors hover:bg-[#bff04f] active:bg-[#b0e03f] disabled:opacity-50";
export const secondaryButtonClass =
  "inline-flex items-center justify-center whitespace-nowrap rounded-full bg-navy px-6 py-3 text-base font-medium text-white transition-colors hover:bg-teal disabled:opacity-50";
export const inputClass =
  "w-full rounded-xl border border-navy/20 bg-white px-4 py-3 text-base transition-colors placeholder:text-navy/35 hover:border-navy/40 focus:border-teal";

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
