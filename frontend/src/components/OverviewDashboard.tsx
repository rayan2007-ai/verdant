import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  ChevronRight,
  Repeat,
  Target,
  TrendingDown,
  TrendingUp,
  UploadCloud,
  Wallet,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatCurrency, formatMonthLabel, getCategoryColor, getDateRangeForPreset } from '../lib/format';
import { DatePreset, useAppStore } from '../store/useAppStore';
import { SpendingHeatmap } from './SpendingHeatmap';

const PRESETS: Array<{ id: DatePreset; label: string }> = [
  { id: 'this_month', label: 'This Month' },
  { id: 'last_month', label: 'Last Month' },
  { id: 'quarter', label: 'Quarter' },
  { id: 'six_months', label: '6 Months' },
  { id: 'year', label: 'YTD' },
  { id: 'custom', label: 'Custom' },
];

export function OverviewDashboard() {
  const {
    selectedAccountId,
    datePreset,
    setDatePreset,
    customRange,
    setCustomRange,
    comparePrevious,
    setComparePrevious,
    setActiveTab,
  } = useAppStore();

  const [activeCategory, setActiveCategory] = useState<string | null>(null);

  const range = useMemo(
    () => getDateRangeForPreset(datePreset, customRange),
    [datePreset, customRange]
  );

  const { data, isLoading, isError } = useQuery({
    queryKey: ['analytics', 'overview', range.startDate, range.endDate, selectedAccountId, comparePrevious],
    queryFn: () =>
      api.analytics.overview({
        startDate: range.startDate,
        endDate: range.endDate,
        accountId: selectedAccountId,
        compare: comparePrevious,
      }),
  });

  const currency = data?.currency || 'USD';

  const selectedCatObj = useMemo(() => {
    if (!data?.categoryBreakdown.length) return null;
    return (
      data.categoryBreakdown.find((c) => c.category === activeCategory) ||
      data.categoryBreakdown[0]
    );
  }, [data, activeCategory]);

  // Recharts waterfall data: invisible spacer `base` + visible `bar`
  const waterfallData = useMemo(() => {
    if (!data?.waterfall) return [];
    return data.waterfall.map((w) => ({
      name: w.name,
      base: w.start,
      bar: Math.max(0.01, w.end - w.start),
      actual: w.value,
      kind: w.kind,
    }));
  }, [data]);

  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-12 rounded-2xl bg-stone-200/70 dark:bg-zinc-800/70" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-32 rounded-2xl bg-stone-200/70 dark:bg-zinc-800/70" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 h-80 rounded-2xl bg-stone-200/70 dark:bg-zinc-800/70" />
          <div className="lg:col-span-5 h-80 rounded-2xl bg-stone-200/70 dark:bg-zinc-800/70" />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="rounded-3xl bg-white dark:bg-[#151A17] border border-stone-200 dark:border-zinc-800 p-8 text-center">
        <p className="text-sm text-rose-600 dark:text-rose-400">
          Unable to load financial analytics right now.
        </p>
      </div>
    );
  }

  const { summary, comparison, netWorth, savingsGoalPct } = data;
  const savingsProgress = Math.max(0, Math.min(100, (summary.savingsRate / Math.max(1, savingsGoalPct)) * 100));

  const renderDelta = (val: number | null | undefined, invertGood = false, suffix = '%') => {
    if (val === null || val === undefined) return null;
    const isPositive = val >= 0;
    const isGood = invertGood ? !isPositive : isPositive;
    return (
      <span
        className={`inline-flex items-center gap-0.5 text-xs font-num font-medium px-2 py-0.5 rounded-full ${
          isGood
            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
            : 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
        }`}
      >
        {isPositive ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
        {isPositive ? '+' : ''}
        {val.toFixed(1)}
        {suffix}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Time Navigation */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Expenditure Overview</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
            Net worth{' '}
            <span className="font-num font-semibold text-zinc-800 dark:text-zinc-200">
              {formatCurrency(netWorth.netWorth, currency)}
            </span>{' '}
            · {summary.transactionCount} transactions in period
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Date range presets"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-stone-200/70 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800"
          >
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setDatePreset(p.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  datePreset === p.id
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {datePreset === 'custom' && (
            <div className="flex items-center gap-1.5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl px-2.5 py-1">
              <Calendar className="w-3.5 h-3.5 text-zinc-400" />
              <input
                type="date"
                aria-label="Start date"
                value={customRange.startDate}
                onChange={(e) => setCustomRange({ ...customRange, startDate: e.target.value })}
                className="bg-transparent text-xs font-num focus:outline-none"
              />
              <span className="text-zinc-400 text-xs">→</span>
              <input
                type="date"
                aria-label="End date"
                value={customRange.endDate}
                onChange={(e) => setCustomRange({ ...customRange, endDate: e.target.value })}
                className="bg-transparent text-xs font-num focus:outline-none"
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => setComparePrevious(!comparePrevious)}
            className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
              comparePrevious
                ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                : 'bg-white dark:bg-zinc-900 border-stone-200 dark:border-zinc-800 text-zinc-500'
            }`}
          >
            Compare Period
          </button>
        </div>
      </div>

      {/* Empty state if user has zero transactions */}
      {summary.transactionCount === 0 ? (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-3xl bg-white dark:bg-[#151A17] border border-dashed border-stone-300 dark:border-zinc-700 p-10 text-center"
        >
          <div className="mx-auto w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-4">
            <UploadCloud className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold mb-1">No transactions in this period</h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto mb-5">
            Upload a bank statement (CSV, Excel, OFX/QFX, or PDF) or widen your date range to visualize cash flow and spending categories.
          </p>
          <button
            type="button"
            onClick={() => setActiveTab('upload')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            <UploadCloud className="w-4 h-4" />
            Upload Statement
          </button>
        </motion.div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {[
              {
                label: 'Net Cash Flow',
                value: formatCurrency(summary.netCashFlow, currency),
                delta: renderDelta(comparison?.netDeltaPct),
                icon: Wallet,
                accent: summary.netCashFlow >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600',
                sub: 'Income minus expenses',
              },
              {
                label: 'Total Income',
                value: formatCurrency(summary.totalIncome, currency),
                delta: renderDelta(comparison?.incomeDeltaPct),
                icon: TrendingUp,
                accent: 'text-emerald-600 dark:text-emerald-400',
                sub: 'Excluding internal transfers',
              },
              {
                label: 'Total Expenses',
                value: formatCurrency(summary.totalExpenses, currency),
                delta: renderDelta(comparison?.expensesDeltaPct, true),
                icon: TrendingDown,
                accent: 'text-amber-600 dark:text-amber-400',
                sub: `${data.categoryBreakdown.length} active categories`,
              },
            ].map((card, i) => (
              <motion.div
                key={card.label}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: i * 0.05 }}
                className="rounded-2xl bg-white dark:bg-[#151A17] border border-stone-200/80 dark:border-zinc-800/90 p-5 shadow-xs"
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    {card.label}
                  </span>
                  <card.icon className={`w-4 h-4 ${card.accent}`} />
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-2xl sm:text-3xl font-bold font-num tracking-tight">{card.value}</span>
                  {card.delta}
                </div>
                <p className="text-xs text-zinc-400 dark:text-zinc-500 mt-2">{card.sub}</p>
              </motion.div>
            ))}

            {/* Savings Rate Goal Card */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.15 }}
              className="rounded-2xl bg-white dark:bg-[#151A17] border border-stone-200/80 dark:border-zinc-800/90 p-5 shadow-xs"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Savings Rate
                </span>
                <Target className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-2xl sm:text-3xl font-bold font-num tracking-tight">
                  {summary.savingsRate.toFixed(1)}%
                </span>
                {renderDelta(comparison?.savingsRateDeltaPts, false, ' pts')}
              </div>
              <div className="mt-3">
                <div className="flex justify-between text-[11px] text-zinc-500 dark:text-zinc-400 mb-1">
                  <span>Goal: {savingsGoalPct}%</span>
                  <span className="font-num">{Math.round(savingsProgress)}% achieved</span>
                </div>
                <div className="h-2 rounded-full bg-stone-100 dark:bg-zinc-800 overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${savingsProgress}%` }}
                    transition={{ duration: 0.6, ease: 'easeOut' }}
                    className={`h-full rounded-full ${
                      summary.savingsRate >= savingsGoalPct ? 'bg-emerald-500' : 'bg-amber-500'
                    }`}
                  />
                </div>
              </div>
            </motion.div>
          </div>

          {/* Cash Flow Trend & Income-to-Expense Waterfall */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.1 }}
              className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#151A17] border border-stone-200/80 dark:border-zinc-800/90 p-5 sm:p-6 shadow-xs"
            >
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h2 className="text-base font-bold">Cash Flow Trajectory</h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Monthly income vs. expenses with net surplus line
                  </p>
                </div>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={data.cashFlowSeries} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(120,113,108,0.16)" vertical={false} />
                    <XAxis
                      dataKey="month"
                      tickFormatter={formatMonthLabel}
                      tick={{ fontSize: 11, fill: '#78716C' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={(v) => formatCurrency(Number(v), currency, true)}
                      tick={{ fontSize: 11, fill: '#78716C' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '14px',
                        border: '1px solid rgba(120,113,108,0.2)',
                        backgroundColor: 'rgba(24, 24, 27, 0.94)',
                        color: '#FAF9F6',
                        fontSize: '12px',
                      }}
                      labelFormatter={(lbl) => formatMonthLabel(String(lbl))}
                      formatter={(val: number, name: string) => [
                        formatCurrency(val, currency),
                        name.charAt(0).toUpperCase() + name.slice(1),
                      ]}
                    />
                    <Bar dataKey="income" name="Income" fill="#10B981" radius={[6, 6, 0, 0]} maxBarSize={26} />
                    <Bar dataKey="expenses" name="Expenses" fill="#F59E0B" radius={[6, 6, 0, 0]} maxBarSize={26} />
                    <Line
                      type="monotone"
                      dataKey="net"
                      name="Net Cash Flow"
                      stroke="#059669"
                      strokeWidth={2.5}
                      dot={{ r: 3.5, fill: '#059669' }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </motion.div>

            {/* Waterfall Chart */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.15 }}
              className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#151A17] border border-stone-200/80 dark:border-zinc-800/90 p-5 sm:p-6 shadow-xs"
            >
              <div className="mb-5">
                <h2 className="text-base font-bold">Income → Expenses Waterfall</h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  How your inflow cascades across top spending buckets
                </p>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={waterfallData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(120,113,108,0.16)" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 10, fill: '#78716C' }}
                      axisLine={false}
                      tickLine={false}
                      interval={0}
                      angle={-18}
                      textAnchor="end"
                      height={46}
                    />
                    <YAxis
                      tickFormatter={(v) => formatCurrency(Number(v), currency, true)}
                      tick={{ fontSize: 11, fill: '#78716C' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '14px',
                        border: '1px solid rgba(120,113,108,0.2)',
                        backgroundColor: 'rgba(24, 24, 27, 0.94)',
                        color: '#FAF9F6',
                        fontSize: '12px',
                      }}
                      formatter={(_val: number, _name: string, props: { payload?: { actual: number } }) => [
                        formatCurrency(props?.payload?.actual ?? 0, currency),
                        'Impact',
                      ]}
                    />
                    <Bar dataKey="base" stackId="wf" fill="transparent" />
                    <Bar dataKey="bar" stackId="wf" radius={[6, 6, 6, 6]} maxBarSize={32}>
                      {waterfallData.map((entry, idx) => (
                        <Cell
                          key={`wf-${idx}`}
                          fill={
                            entry.kind === 'income'
                              ? '#10B981'
                              : entry.kind === 'net'
                                ? entry.actual >= 0
                                  ? '#059669'
                                  : '#E11D48'
                                : '#D97706'
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </motion.div>
          </div>

          {/* Category Breakdown + Subcategory Drilldown + Top Merchants */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.2 }}
              className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#151A17] border border-stone-200/80 dark:border-zinc-800/90 p-5 sm:p-6 shadow-xs"
            >
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-bold">Spending by Category</h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Select any category to inspect sub-category breakdown
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                <div className="md:col-span-5 h-60 relative">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data.categoryBreakdown}
                        dataKey="amount"
                        nameKey="category"
                        cx="50%"
                        cy="50%"
                        innerRadius={56}
                        outerRadius={88}
                        paddingAngle={2.5}
                        onClick={(entry) => setActiveCategory(entry.category)}
                      >
                        {data.categoryBreakdown.map((c) => (
                          <Cell
                            key={c.category}
                            fill={getCategoryColor(c.category)}
                            stroke="transparent"
                            className="cursor-pointer outline-none"
                            opacity={
                              selectedCatObj && selectedCatObj.category !== c.category ? 0.45 : 1
                            }
                          />
                        ))}
                      </Pie>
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
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-[11px] uppercase tracking-wider text-zinc-400">Expenses</span>
                    <span className="text-sm font-bold font-num">
                      {formatCurrency(summary.totalExpenses, currency, true)}
                    </span>
                  </div>
                </div>

                <div className="md:col-span-7 space-y-2 max-h-64 overflow-y-auto pr-1">
                  {data.categoryBreakdown.map((cat) => {
                    const isSelected = selectedCatObj?.category === cat.category;
                    return (
                      <button
                        key={cat.category}
                        type="button"
                        onClick={() => setActiveCategory(cat.category)}
                        className={`w-full text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-stone-50 dark:bg-zinc-900 border-emerald-500/50 shadow-2xs'
                            : 'border-transparent hover:bg-stone-50/70 dark:hover:bg-zinc-900/50'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="flex items-center gap-2 font-semibold">
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: getCategoryColor(cat.category) }}
                            />
                            {cat.category}
                            <span className="text-zinc-400 font-normal">({cat.count})</span>
                          </span>
                          <span className="font-num font-semibold">
                            {formatCurrency(cat.amount, currency)}{' '}
                            <span className="text-zinc-400 font-normal">({cat.percentage}%)</span>
                          </span>
                        </div>
                        {isSelected && cat.subCategories.length > 0 && (
                          <div className="mt-2 pt-2 border-t border-stone-200/70 dark:border-zinc-800 flex flex-wrap gap-1.5">
                            {cat.subCategories.map((sub) => (
                              <span
                                key={sub.name}
                                className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md bg-white dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300"
                              >
                                <ChevronRight className="w-2.5 h-2.5 text-emerald-500" />
                                {sub.name}:{' '}
                                <span className="font-num font-semibold">
                                  {formatCurrency(sub.amount, currency)}
                                </span>
                              </span>
                            ))}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </motion.div>

            {/* Top Merchants */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.25 }}
              className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#151A17] border border-stone-200/80 dark:border-zinc-800/90 p-5 sm:p-6 shadow-xs"
            >
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-bold">Top Merchants by Spend</h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Highest cumulative outflow destinations
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('transactions')}
                  className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  View all
                </button>
              </div>

              <div className="space-y-3">
                {data.topMerchants.map((m) => {
                  const maxAmt = data.topMerchants[0]?.amount || 1;
                  const pct = Math.min(100, (m.amount / maxAmt) * 100);
                  return (
                    <div key={m.merchant} className="group">
                      <div className="flex items-center justify-between text-xs mb-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-semibold truncate">{m.merchant}</span>
                          {m.isRecurring && (
                            <span
                              title="Recurring charge"
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[10px] font-medium"
                            >
                              <Repeat className="w-2.5 h-2.5" />
                              Recurring
                            </span>
                          )}
                        </div>
                        <span className="font-num font-semibold shrink-0">
                          {formatCurrency(m.amount, currency)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1.5 rounded-full bg-stone-100 dark:bg-zinc-800 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: getCategoryColor(m.category),
                            }}
                          />
                        </div>
                        <span className="text-[11px] text-zinc-400 font-num shrink-0">
                          {m.count}x · avg {formatCurrency(m.avgAmount, currency)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          </div>

          {/* Monthly Spending Heatmap Calendar */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.3 }}
            className="rounded-3xl bg-white dark:bg-[#151A17] border border-stone-200/80 dark:border-zinc-800/90 p-5 sm:p-6 shadow-xs"
          >
            <div className="mb-4">
              <h2 className="text-base font-bold">Daily Spending Heatmap</h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Spot weekend spikes, payday patterns, and zero-spend days at a glance
              </p>
            </div>
            <SpendingHeatmap data={data.heatmap} endDate={range.endDate} currency={currency} />
          </motion.div>
        </>
      )}
    </div>
  );
}
