import Link from "next/link";

export default function OpsLayout({ children }: LayoutProps<"/ops">) {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-1 border-b border-zinc-200 text-sm">
        <Link href="/ops" className="rounded-t-md px-4 py-2 font-medium hover:bg-zinc-100">Withdrawals queue</Link>
        <Link href="/ops/audit" className="rounded-t-md px-4 py-2 font-medium hover:bg-zinc-100">Audit log</Link>
      </div>
      {children}
    </div>
  );
}
