import { useState } from 'react';
import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  BadgeDollarSign,
  Check,
  Coffee,
  Flame,
  Repeat,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatCurrency, formatDateShort } from '../lib/format';
import { useAppStore } from '../store/useAppStore';

export function InsightsView() {
  const [latteThreshold, setLatteThreshold] = useState(20);
  const { appliedRecommendationIds, toggleRecommendationApplied, setActiveTab } = useAppStore();

  const { data, isLoading, isError } = useQuery({
    queryKey: ['insights', latteThreshold],
    queryFn: () => api.insights.get(latteThreshold),
  });

  if (isLoading) {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="h-28 rounded-3xl bg-stone-200/70 dark:bg-zinc-800/70" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="h-72 rounded-3xl bg-stone-200/70 dark:bg-zinc-800/70" />
          <div className="h-72 rounded-3xl bg-stone-200/70 dark:bg-zinc-800/70" />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="rounded-3xl bg-white dark:bg-[#151A17] border border-stone-200 dark:border-zinc-800 p-8 text-center text-sm text-rose-500">
        Could not compute waste insights right now.
      </div>
    );
  }

  const currency = data.currency;
  const appliedMonthly = data.recommendations
    .filter((r) => appliedRecommendationIds.includes(r.id))
    .reduce((s, r) => s + r.monthlySavings, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Waste Detection & Insights</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
            Subscription auditor, Latte Factor opportunity cost, BLS category benchmarks & anomaly radar
          </p>
        </div>

        {appliedMonthly > 0 && (
          <button
            type="button"
            onClick={() => setActiveTab('planning')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer self-start sm:self-auto"
          >
            <span>Simulate +{formatCurrency(appliedMonthly, currency)}/mo in Forecast</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Top KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl bg-emerald-950 text-white p-5 border border-emerald-800/60"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs uppercase tracking-wider text-emerald-300 font-semibold">
              Potential Annual Savings
            </span>
            <Sparkles className="w-4 h-4 text-emerald-300" />
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-num">
            {formatCurrency(data.totalPotentialAnnualSavings, currency)}
          </div>
          <p className="text-xs text-emerald-200/80 mt-1.5 font-num">
            {formatCurrency(data.totalPotentialMonthlySavings, currency)}/mo across {data.recommendations.length} actions
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="rounded-2xl bg-white dark:bg-[#151A17] border border-stone-200/80 dark:border-zinc-800 p-5"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs uppercase tracking-wider text-zinc-500 font-semibold">
              Subscription Burn
            </span>
            <Repeat className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-num">
            {formatCurrency(data.subscriptionTotalMonthly, currency)}
            <span className="text-xs font-normal text-zinc-400">/mo</span>
          </div>
          <p className="text-xs text-zinc-400 mt-1.5 font-num">
            {formatCurrency(data.subscriptionTotalAnnual, currency)}/yr annualized
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="rounded-2xl bg-white dark:bg-[#151A17] border border-stone-200/80 dark:border-zinc-800 p-5"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs uppercase tracking-wider text-zinc-500 font-semibold">
              Latte Factor (10-Yr FV)
            </span>
            <Coffee className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-num">
            {formatCurrency(data.latteFactor.tenYearInvestedAt7Pct, currency, true)}
          </div>
          <p className="text-xs text-zinc-400 mt-1.5 font-num">
            {formatCurrency(data.latteFactor.annualCost, currency)}/yr if invested @ 7%
          </p>
        </motion.div>

        {/* Cash Flow 30-Day Warning */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className={`rounded-2xl p-5 border ${
            data.cashFlowWarning.status === 'HEALTHY'
              ? 'bg-white dark:bg-[#151A17] border-stone-200/80 dark:border-zinc-800'
              : data.cashFlowWarning.status === 'TIGHT'
                ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800'
                : 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs uppercase tracking-wider text-zinc-500 dark:text-zinc-400 font-semibold">
              30-Day Bills Buffer
            </span>
            {data.cashFlowWarning.status === 'HEALTHY' ? (
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            )}
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-num">
            {formatCurrency(data.cashFlowWarning.projectedBuffer, currency)}
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5">
            {formatCurrency(data.cashFlowWarning.liquidCheckingBalance, currency)} checking vs{' '}
            {formatCurrency(data.cashFlowWarning.upcoming30DayBills, currency)} bills
          </p>
        </motion.div>
      </div>

      {/* Actionable Recommendations + Latte Factor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#151A17] border border-stone-200/80 dark:border-zinc-800 p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold">Actionable Savings Recommendations</h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Toggle recommendations to stage them into your Phase 3 Before/After forecast
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {data.recommendations.length === 0 ? (
              <p className="text-xs text-zinc-400 py-4">No immediate waste recommendations flagged.</p>
            ) : (
              data.recommendations.map((rec) => {
                const isApplied = appliedRecommendationIds.includes(rec.id);
                return (
                  <div
                    key={rec.id}
                    className={`rounded-2xl p-4 border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isApplied
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-800'
                        : 'bg-stone-50/60 dark:bg-zinc-900/40 border-stone-200/70 dark:border-zinc-800'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold">{rec.title}</span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-num font-semibold">
                          Save {formatCurrency(rec.annualSavings, currency)}/yr
                        </span>
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">{rec.description}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleRecommendationApplied(rec.id)}
                      className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                        isApplied
                          ? 'bg-emerald-600 text-white'
                          : 'bg-white dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 hover:border-emerald-500'
                      }`}
                    >
                      {isApplied && <Check className="w-3.5 h-3.5" />}
                      {isApplied ? 'Staged in Forecast' : `Apply (+${formatCurrency(rec.monthlySavings, currency)}/mo)`}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Latte Factor Calculator */}
        <div className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#151A17] border border-stone-200/80 dark:border-zinc-800 p-5 sm:p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-base font-bold">"Latte Factor" Calculator</h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Small frequent food & coffee purchases ≤ {formatCurrency(latteThreshold, currency)}
                </p>
              </div>
              <Coffee className="w-5 h-5 text-amber-500" />
            </div>

            <div className="mb-5">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-zinc-500">Purchase size threshold</span>
                <span className="font-num font-bold">{formatCurrency(latteThreshold, currency)}</span>
              </div>
              <input
                type="range"
                min={5}
                max={50}
                step={5}
                value={latteThreshold}
                onChange={(e) => setLatteThreshold(Number(e.target.value))}
                className="w-full accent-emerald-600 cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5 mb-5">
              <div className="rounded-xl bg-stone-50 dark:bg-zinc-900 p-3 text-center">
                <div className="text-[11px] text-zinc-400">Monthly</div>
                <div className="text-sm font-bold font-num mt-0.5">
                  {formatCurrency(data.latteFactor.monthlyCost, currency)}
                </div>
              </div>
              <div className="rounded-xl bg-stone-50 dark:bg-zinc-900 p-3 text-center">
                <div className="text-[11px] text-zinc-400">Annualized</div>
                <div className="text-sm font-bold font-num text-amber-600 dark:text-amber-400 mt-0.5">
                  {formatCurrency(data.latteFactor.annualCost, currency)}
                </div>
              </div>
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 p-3 text-center">
                <div className="text-[11px] text-emerald-700 dark:text-emerald-300">10-Yr @ 7%</div>
                <div className="text-sm font-bold font-num text-emerald-700 dark:text-emerald-300 mt-0.5">
                  {formatCurrency(data.latteFactor.tenYearInvestedAt7Pct, currency, true)}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Top Small-Purchase Spots ({data.latteFactor.monthlyCount}/mo avg)
              </div>
              {data.latteFactor.topMerchants.map((m) => (
                <div key={m.merchant} className="flex items-center justify-between text-xs py-1">
                  <span className="font-medium truncate">{m.merchant}</span>
                  <span className="font-num text-zinc-500">
                    {m.count}x · <strong className="text-zinc-900 dark:text-zinc-100">{formatCurrency(m.total, currency)}</strong>
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-stone-100 dark:border-zinc-800 text-[11px] text-zinc-500">
            {data.cashFlowWarning.message}
          </div>
        </div>
      </div>

      {/* Category Benchmarks vs BLS + Subscription Auditor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 rounded-3xl bg-white dark:bg-[#151A17] border border-stone-200/80 dark:border-zinc-800 p-5 sm:p-6 shadow-xs">
          <div className="mb-4">
            <h2 className="text-base font-bold">Spending vs. US Household Benchmarks (BLS)</h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Your {data.monthsAnalyzed}-month monthly average compared against Bureau of Labor Statistics averages
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.benchmarks}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 10, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(120,113,108,0.15)" horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={(v) => formatCurrency(Number(v), currency, true)}
                  tick={{ fontSize: 11, fill: '#78716C' }}
                  axisLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="category"
                  width={95}
                  tick={{ fontSize: 11, fill: '#78716C' }}
                  axisLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: 'none',
                    backgroundColor: 'rgba(24, 24, 27, 0.94)',
                    color: '#FAF9F6',
                    fontSize: '12px',
                  }}
                  formatter={(v: number) => formatCurrency(v, currency)}
                />
                <Bar dataKey="userMonthlyAvg" name="Your Monthly Avg" fill="#059669" radius={[0, 5, 5, 0]} barSize={11} />
                <Bar dataKey="nationalMonthlyAvg" name="US BLS Avg" fill="#A8A29E" radius={[0, 5, 5, 0]} barSize={11} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Subscription Auditor */}
        <div className="lg:col-span-6 rounded-3xl bg-white dark:bg-[#151A17] border border-stone-200/80 dark:border-zinc-800 p-5 sm:p-6 shadow-xs">
          <div className="mb-4">
            <h2 className="text-base font-bold">Subscription & Recurring Charge Auditor</h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Flags overlapping services, high-cost tiers, and annual billing opportunities
            </p>
          </div>
          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {data.subscriptions.map((sub) => (
              <div
                key={sub.normalizedMerchant}
                className="rounded-xl bg-stone-50/70 dark:bg-zinc-900/50 border border-stone-200/60 dark:border-zinc-800 p-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold truncate">{sub.merchant}</span>
                    {sub.flag !== 'OK' && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          sub.flag === 'OVERLAPPING'
                            ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            : sub.flag === 'HIGH_COST'
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {sub.flag === 'OVERLAPPING'
                          ? 'Overlapping'
                          : sub.flag === 'HIGH_COST'
                            ? 'High Cost'
                            : 'Annual Discount'}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                    {sub.flagReason || `${sub.subCategory} · Day ~${sub.typicalDay}`}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs font-bold font-num">
                    {formatCurrency(sub.monthlyAmount, currency)}/mo
                  </div>
                  <div className="text-[10px] text-zinc-400 font-num">
                    {formatCurrency(sub.annualAmount, currency)}/yr
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Anomaly Detection & Bill Negotiation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-3xl bg-white dark:bg-[#151A17] border border-stone-200/80 dark:border-zinc-800 p-5 sm:p-6 shadow-xs">
          <div className="flex items-center gap-2 mb-4">
            <Flame className="w-4 h-4 text-rose-500" />
            <h2 className="text-base font-bold">Spending Spike & Anomaly Radar</h2>
          </div>
          {data.anomalies.length === 0 ? (
            <p className="text-xs text-zinc-400 py-4">No anomalous spending spikes detected.</p>
          ) : (
            <div className="space-y-2.5">
              {data.anomalies.map((a) => (
                <div
                  key={a.id}
                  className="rounded-xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200/70 dark:border-rose-900/50 p-3 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-xs font-bold flex items-center gap-2">
                      <span>{a.merchant}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300 font-num">
                        {a.ratio}x avg
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {formatDateShort(a.date)} · {a.reason}
                    </p>
                  </div>
                  <span className="font-num font-bold text-sm text-rose-700 dark:text-rose-300">
                    {formatCurrency(a.amount, currency)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-3xl bg-white dark:bg-[#151A17] border border-stone-200/80 dark:border-zinc-800 p-5 sm:p-6 shadow-xs">
          <div className="flex items-center gap-2 mb-4">
            <BadgeDollarSign className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-base font-bold">Bill Negotiation Opportunities</h2>
          </div>
          {data.billNegotiations.length === 0 ? (
            <p className="text-xs text-zinc-400 py-4">No negotiable utility/telecom bills detected yet.</p>
          ) : (
            <div className="space-y-2.5">
              {data.billNegotiations.map((b) => (
                <div
                  key={b.merchant}
                  className="rounded-xl bg-stone-50/70 dark:bg-zinc-900/50 border border-stone-200/60 dark:border-zinc-800 p-3 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-xs font-bold">{b.merchant}</div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">{b.suggestion}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-bold font-num text-emerald-600 dark:text-emerald-400">
                      Save ~{formatCurrency(b.estimatedSavingsAnnual, currency)}/yr
                    </div>
                    <div className="text-[10px] text-zinc-400 font-num">
                      Now {formatCurrency(b.currentMonthly, currency)}/mo
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {data.cashFlowWarning.status !== 'HEALTHY' && (
        <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-4 flex items-center gap-3 text-xs text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{data.cashFlowWarning.message}</span>
        </div>
      )}
    </div>
  );
}
