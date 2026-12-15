import { CheckCircle2, Compass, Layers, Sparkles, TrendingUp } from 'lucide-react';

const PHASES = [
  {
    phase: 'Phase 1 · Active Now',
    title: 'Core Foundation, Multi-Bank Upload & Expenditure Overview',
    status: 'complete',
    icon: CheckCircle2,
    items: [
      'JWT httpOnly cookie auth + instant Demo Workspace',
      'Drag-drop parser for CSV, Excel (.xlsx), OFX/QFX & PDF across Chase, BoA, Wells Fargo, Citi, Capital One',
      'SHA-256 duplicate detection + interactive pre-import review',
      'Merchant intelligence with auto-categorization, sub-categories, #tags, and user correction rule learning',
      'Complete Overview Dashboard: Net Cash Flow, Waterfall, Donut Drilldown, Top Merchants, Spending Heatmap & Period Compare',
    ],
  },
  {
    phase: 'Phase 2 · Next',
    title: 'Waste Detection & Money-Saving Insights',
    status: 'upcoming',
    icon: Sparkles,
    items: [
      'Subscription Auditor: detect recurring charges & flag unused or overlapping plans',
      '"Latte Factor" annualized small-purchase calculator',
      'Category Benchmarks against BLS national consumer expenditure averages',
      'Spending Spike Anomaly Detection & Bill Negotiation opportunities',
    ],
  },
  {
    phase: 'Phase 3 · Planned',
    title: 'Wishlist Purchase Simulator & Before/After Forecasting',
    status: 'upcoming',
    icon: TrendingUp,
    items: [
      'Wishlist & Purchase Planner with Affordability Score (Green / Yellow / Red)',
      'Impact Simulator ("If I buy this $2,000 laptop in 3 months...") + optimal timing',
      '3 / 6 / 12 / 24-month Before/After scenario modeling with confidence intervals',
      'Emergency Fund progress & Debt Payoff Simulator (Avalanche vs. Snowball)',
    ],
  },
];

export function RoadmapView() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Phased Architecture & Roadmap</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
          Built incrementally on a unified SQLite/Prisma + Express + React Query foundation
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {PHASES.map((p) => {
          const isComplete = p.status === 'complete';
          return (
            <div
              key={p.phase}
              className={`rounded-3xl p-6 border ${
                isComplete
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70'
                  : 'bg-white dark:bg-[#151A17] border-stone-200/80 dark:border-zinc-800'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <span
                  className={`text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-full ${
                    isComplete
                      ? 'bg-emerald-600 text-white'
                      : 'bg-stone-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  {p.phase}
                </span>
                <p.icon
                  className={`w-5 h-5 ${
                    isComplete ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-400'
                  }`}
                />
              </div>
              <h2 className="text-base font-bold mb-3">{p.title}</h2>
              <ul className="space-y-2.5 text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                {p.items.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Layers className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      <div className="rounded-2xl bg-stone-100/80 dark:bg-zinc-900/60 border border-stone-200 dark:border-zinc-800 p-4 flex items-center gap-3 text-xs text-zinc-600 dark:text-zinc-300">
        <Compass className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
        <span>
          Ready for Phase 2 or Phase 3? Ask to build the <strong>Waste Detection & Subscription Auditor</strong> or{' '}
          <strong>Wishlist Impact Simulator & Scenario Forecasting</strong> next.
        </span>
      </div>
    </div>
  );
}
