import { LookupForm } from "@/components/LookupForm";
import { DemoNotice } from "@/components/DemoNotice";
import { Card } from "@/components/ui";

export default function LookupPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <span aria-hidden className="mb-4 grid h-11 w-11 place-items-center rounded-xl bg-indigo-100 text-indigo-700">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m7.5 4.3 9 5.2" /><path d="M21 8v8a2 2 0 0 1-1 1.7l-7 4a2 2 0 0 1-2 0l-7-4A2 2 0 0 1 3 16V8a2 2 0 0 1 1-1.7l7-4a2 2 0 0 1 2 0l7 4A2 2 0 0 1 21 8Z" /><path d="m3.3 7 8.7 5 8.7-5" /><path d="M12 22V12" /></svg>
        </span>
        <h1 className="text-3xl font-semibold tracking-tight">Withdraw from your purchase</h1>
        <p className="mt-2 text-sm text-zinc-600">
          Find your order to see what you can withdraw from, or to check on a withdrawal you have already made. No
          account or login needed.
        </p>
      </div>
      <Card>
        <LookupForm />
      </Card>
      <p className="text-xs text-zinc-500">
        You have the right to withdraw from an online purchase within 14 days of receiving it, without giving a reason.
      </p>
      <DemoNotice />
    </div>
  );
}
