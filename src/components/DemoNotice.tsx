import { SCENARIOS, type ScenarioKey } from "../../prisma/seed-data";

const EXAMPLES: { key: ScenarioKey; what: string }[] = [
  { key: "inside_recent", what: "Delivered recently, can withdraw" },
  { key: "inside_multi", what: "Several items, can withdraw" },
  { key: "boundary_last_day", what: "Last day of the 14-day window" },
  { key: "weekend_extended", what: "Window extended past a weekend" },
  { key: "outside_45_days", what: "Window has ended" },
  { key: "undelivered", what: "Not delivered yet, can still withdraw" },
  { key: "personalised", what: "Personalised item (excluded)" },
  { key: "withdrawn_return_created", what: "Already withdrawn, return created" },
];

/** Shown on the lookup page: what this is, and data to try it with. */
export function DemoNotice() {
  return (
    <aside className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-5 text-sm text-indigo-950" aria-label="Demo information">
      <p className="font-semibold">Demo only</p>
      <p className="mt-1 text-indigo-900/80">
        This is a demonstration project, not a real shop. All orders and customers are made-up sample data, and no real
        emails are sent. To try it, use one of these orders:
      </p>
      <div className="mt-3 overflow-x-auto rounded-lg border border-indigo-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="bg-indigo-50 uppercase tracking-wide text-indigo-800">
            <tr>
              <th className="px-3 py-2">Order</th>
              <th className="px-3 py-2">Email</th>
              <th className="px-3 py-2">Shows</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-indigo-100 text-zinc-700">
            {EXAMPLES.map(({ key, what }) => (
              <tr key={key}>
                <td className="px-3 py-2 font-mono">{SCENARIOS[key].orderNumber}</td>
                <td className="px-3 py-2 font-mono">{SCENARIOS[key].email}</td>
                <td className="px-3 py-2">{what}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </aside>
  );
}
