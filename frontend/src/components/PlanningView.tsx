import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BookmarkPlus,
  CreditCard,
  Plus,
  Scale,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatCurrency } from '../lib/format';
import { useAppStore } from '../store/useAppStore';

const HORIZONS = [3, 6, 12, 24] as const;

export function PlanningView() {
  const queryClient = useQueryClient();
  const { appliedRecommendationIds } = useAppStore();

  const [horizonMonths, setHorizonMonths] = useState<number>(12);
  const [incomeDeltaMonthly, setIncomeDeltaMonthly] = useState<number>(0);
  const [expenseReductionPct, setExpenseReductionPct] = useState<number>(0);
  const [extraSavingsMonthly, setExtraSavingsMonthly] = useState<number>(0);
  const [includeRecommendations, setIncludeRecommendations] = useState<boolean>(true);
  const [extraDebtPayment, setExtraDebtPayment] = useState<number>(200);
  const [scenarioName, setScenarioName] = useState<string>('');
  const [showDebtModal, setShowDebtModal] = useState(false);
  const [newDebt, setNewDebt] = useState({ name: '', balance: '', apr: '', minPayment: '' });

  const { data: insightsData } = useQuery({
    queryKey: ['insights', 20],
    queryFn: () => api.insights.get(20),
  });

  const stagedRecSavings = useMemo(() => {
    if (!insightsData?.recommendations) return 0;
    const selected = insightsData.recommendations.filter((r) =>
      appliedRecommendationIds.includes(r.id)
    );
    const list = selected.length ? selected : insightsData.recommendations.slice(0, 3);
    return Math.round(list.reduce((s, r) => s + r.monthlySavings, 0) * 100) / 100;
  }, [insightsData, appliedRecommendationIds]);

  const appliedSavingsMonthly = includeRecommendations ? stagedRecSavings : 0;

  const { data, isLoading } = useQuery({
    queryKey: [
      'planning',
      'overview',
      horizonMonths,
      incomeDeltaMonthly,
      expenseReductionPct,
      extraSavingsMonthly,
      appliedSavingsMonthly,
      extraDebtPayment,
    ],
    queryFn: () =>
      api.planning.overview({
        horizonMonths,
        incomeDeltaMonthly,
        expenseReductionPct,
        extraSavingsMonthly,
        appliedSavingsMonthly,
        extraDebtPayment,
      }),
  });

  const saveScenarioMutation = useMutation({
    mutationFn: api.planning.saveScenario,
    onSuccess: () => {
      setScenarioName('');
      queryClient.invalidateQueries({ queryKey: ['planning'] });
    },
  });

  const deleteScenarioMutation = useMutation({
    mutationFn: api.planning.deleteScenario,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['planning'] }),
  });

  const createDebtMutation = useMutation({
    mutationFn: api.planning.createDebt,
    onSuccess: () => {
      setShowDebtModal(false);
      setNewDebt({ name: '', balance: '', apr: '', minPayment: '' });
      queryClient.invalidateQueries({ queryKey: ['planning'] });
    },
  });

  const deleteDebtMutation = useMutation({
    mutationFn: api.planning.deleteDebt,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['planning'] }),
  });

  // Transform confidence band [baselineLow, baselineHigh] into Recharts range array
  const chartData = useMemo(() => {
    if (!data?.projections.points) return [];
    return data.projections.points.map((p) => ({
      ...p,
      confidenceBand: [p.baselineLow, p.baselineHigh] as [number, number],
    }));
  }, [data]);

  if (isLoading || !data) {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="h-32 rounded-3xl bg-stone-200/70 dark:bg-zinc-800/70" />
        <div className="h-80 rounded-3xl bg-stone-200/70 dark:bg-zinc-800/70" />
      </div>
    );
  }

  const { baseline, projections, emergencyFund, scenarios, debts, debtSimulation } = data;
  const currency = baseline.currency;
  const finalPoint = projections.points[projections.points.length - 1];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Before / After Status & Forecasting
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
            Model 3–24 month trajectories with confidence intervals, emergency fund progress & debt payoff strategies
          </p>
        </div>

        <div
          role="group"
          aria-label="Projection horizon"
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-stone-200/70 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 self-start sm:self-auto"
        >
          {HORIZONS.map((h) => (
            <button
              key={h}
              type="button"
              onClick={() => setHorizonMonths(h)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold font-num cursor-pointer ${
                horizonMonths === h
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              {h}M
            </button>
          ))}
        </div>
      </div>

      {/* Top Strip: Net Worth + Emergency Fund + Scenario Outcomes */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Net Worth Card */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl bg-white dark:bg-[#151A17] border border-stone-200/80 dark:border-zinc-800 p-5"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Current Net Worth
            </span>
            <Scale className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-2xl font-bold font-num">{formatCurrency(baseline.netWorth, currency)}</div>
          <div className="mt-3 flex items-center justify-between text-xs text-zinc-500">
            <span>
              Assets:{' '}
              <strong className="font-num text-emerald-600 dark:text-emerald-400">
                {formatCurrency(baseline.totalAssets, currency)}
              </strong>
            </span>
            <span>
              Liabilities:{' '}
              <strong className="font-num text-amber-600 dark:text-amber-400">
                {formatCurrency(baseline.totalLiabilities, currency)}
              </strong>
            </span>
          </div>
        </motion.div>

        {/* Emergency Fund Progress */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="rounded-2xl bg-white dark:bg-[#151A17] border border-stone-200/80 dark:border-zinc-800 p-5"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Emergency Fund ({emergencyFund.targetMonths} Mo Goal)
            </span>
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-bold font-num">
              {emergencyFund.monthsCovered} <span className="text-sm font-normal text-zinc-400">months</span>
            </span>
            <span className="text-xs font-num text-zinc-500">
              {formatCurrency(emergencyFund.liquidBalance, currency)} /{' '}
              {formatCurrency(emergencyFund.targetAmount, currency)}
            </span>
          </div>
          <div className="mt-3 h-2 rounded-full bg-stone-100 dark:bg-zinc-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${emergencyFund.progressPct}%` }}
            />
          </div>
        </motion.div>

        {/* Before / After Delta */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="rounded-2xl bg-emerald-950 text-white p-5 border border-emerald-800/60"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
              {horizonMonths}-Month Custom Outcome
            </span>
            <Sparkles className="w-4 h-4 text-emerald-300" />
          </div>
          <div className="text-2xl font-bold font-num">
            {formatCurrency(finalPoint?.customScenario ?? baseline.liquidBalance, currency)}
          </div>
          <p className="text-xs text-emerald-200/85 mt-2 font-num">
            {finalPoint && finalPoint.customScenario >= finalPoint.baseline ? '+' : ''}
            {formatCurrency((finalPoint?.customScenario ?? 0) - (finalPoint?.baseline ?? 0), currency)} vs.
            baseline trajectory
          </p>
        </motion.div>
      </div>

      {/* Scenario Modeling Chart & Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Controls */}
        <div className="lg:col-span-4 rounded-3xl bg-white dark:bg-[#151A17] border border-stone-200/80 dark:border-zinc-800 p-5 sm:p-6 shadow-xs space-y-4">
          <div>
            <h2 className="text-base font-bold">What-If Scenario Builder</h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Compare Baseline, Wishlist, Recommended Changes & Custom levers
            </p>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <div className="flex justify-between mb-1 font-semibold">
                <span>Monthly Income Delta</span>
                <span className="font-num text-emerald-600 dark:text-emerald-400">
                  +{formatCurrency(incomeDeltaMonthly, currency)}/mo
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={3000}
                step={100}
                value={incomeDeltaMonthly}
                onChange={(e) => setIncomeDeltaMonthly(Number(e.target.value))}
                className="w-full accent-emerald-600 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1 font-semibold">
                <span>Expense Reduction</span>
                <span className="font-num text-emerald-600 dark:text-emerald-400">{expenseReductionPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={40}
                step={2}
                value={expenseReductionPct}
                onChange={(e) => setExpenseReductionPct(Number(e.target.value))}
                className="w-full accent-emerald-600 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1 font-semibold">
                <span>Extra Monthly Savings</span>
                <span className="font-num text-emerald-600 dark:text-emerald-400">
                  +{formatCurrency(extraSavingsMonthly, currency)}/mo
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={2000}
                step={50}
                value={extraSavingsMonthly}
                onChange={(e) => setExtraSavingsMonthly(Number(e.target.value))}
                className="w-full accent-emerald-600 cursor-pointer"
              />
            </div>

            <label className="flex items-center justify-between p-3 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200/70 dark:border-zinc-800 cursor-pointer">
              <div>
                <div className="font-semibold">Apply Phase 2 Savings</div>
                <div className="text-[11px] text-zinc-400 font-num">
                  +{formatCurrency(stagedRecSavings, currency)}/mo
                </div>
              </div>
              <input
                type="checkbox"
                checked={includeRecommendations}
                onChange={(e) => setIncludeRecommendations(e.target.checked)}
                className="rounded accent-emerald-600"
              />
            </label>
          </div>

          {/* Save Scenario */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!scenarioName.trim()) return;
              saveScenarioMutation.mutate({
                name: scenarioName.trim(),
                incomeDeltaMonthly,
                expenseReductionPct,
                extraSavingsMonthly,
                appliedSavingsMonthly,
                horizonMonths,
                includeWishlistIds: [],
              });
            }}
            className="pt-2 border-t border-stone-100 dark:border-zinc-800 flex gap-2"
          >
            <input
              type="text"
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
              placeholder="Name this scenario..."
              className="flex-1 px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs"
            />
            <button
              type="submit"
              disabled={!scenarioName.trim() || saveScenarioMutation.isPending}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-zinc-900 dark:bg-stone-100 text-white dark:text-zinc-900 text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              Save
            </button>
          </form>

          {/* Saved Scenarios */}
          {scenarios.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Saved Scenarios
              </div>
              {scenarios.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-zinc-900/60"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setIncomeDeltaMonthly(s.incomeDeltaMonthly);
                      setExpenseReductionPct(s.expenseReductionPct);
                      setExtraSavingsMonthly(s.extraSavingsMonthly);
                      setHorizonMonths(s.horizonMonths);
                    }}
                    className="font-semibold text-left truncate hover:text-emerald-600 cursor-pointer"
                  >
                    {s.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteScenarioMutation.mutate(s.id)}
                    className="text-zinc-400 hover:text-rose-500 cursor-pointer ml-2"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Multi-Trajectory Chart */}
        <div className="lg:col-span-8 rounded-3xl bg-white dark:bg-[#151A17] border border-stone-200/80 dark:border-zinc-800 p-5 sm:p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-bold">
                {horizonMonths}-Month Liquid Balance Projections (With Confidence Band)
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Shaded band reflects historical monthly cash-flow volatility (±0.8σ√t)
              </p>
            </div>
          </div>

          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 10, right: 12, left: -4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(120,113,108,0.15)" vertical={false} />
                <XAxis dataKey="monthLabel" tick={{ fontSize: 11, fill: '#78716C' }} axisLine={false} />
                <YAxis
                  tickFormatter={(v) => formatCurrency(Number(v), currency, true)}
                  tick={{ fontSize: 11, fill: '#78716C' }}
                  axisLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '14px',
                    border: 'none',
                    backgroundColor: 'rgba(24, 24, 27, 0.94)',
                    color: '#FAF9F6',
                    fontSize: '12px',
                  }}
                  formatter={(val: number | [number, number], name: string) => {
                    if (Array.isArray(val)) {
                      return [
                        `${formatCurrency(val[0], currency)} – ${formatCurrency(val[1], currency)}`,
                        'Confidence Band',
                      ];
                    }
                    return [formatCurrency(val, currency), name];
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="confidenceBand"
                  name="Confidence Band"
                  fill="rgba(16, 185, 129, 0.12)"
                  stroke="none"
                />
                <Line
                  type="monotone"
                  dataKey="baseline"
                  name="Baseline Trajectory"
                  stroke="#78716C"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="withWishlist"
                  name="With Planned Wishlist"
                  stroke="#D97706"
                  strokeWidth={2.2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="withRecommendations"
                  name="With Phase 2 Savings"
                  stroke="#0D9488"
                  strokeWidth={2.2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="customScenario"
                  name="Custom What-If Scenario"
                  stroke="#059669"
                  strokeWidth={3}
                  dot={{ r: 2.5 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Debt Payoff Simulator: Avalanche vs Snowball */}
      <div className="rounded-3xl bg-white dark:bg-[#151A17] border border-stone-200/80 dark:border-zinc-800 p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h2 className="text-base font-bold">Debt Payoff Simulator: Avalanche vs. Snowball</h2>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Avalanche targets highest APR first to minimize interest; Snowball targets smallest balance first for quick wins
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-xs bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 px-3 py-1.5 rounded-xl">
              <span className="text-zinc-500 font-semibold">Extra/mo:</span>
              <input
                type="range"
                min={0}
                max={1200}
                step={50}
                value={extraDebtPayment}
                onChange={(e) => setExtraDebtPayment(Number(e.target.value))}
                className="w-24 accent-emerald-600 cursor-pointer"
              />
              <span className="font-num font-bold">{formatCurrency(extraDebtPayment, currency)}</span>
            </div>

            <button
              type="button"
              onClick={() => setShowDebtModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Debt
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Strategy Summary & Debts List */}
          <div className="lg:col-span-5 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800 p-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  Avalanche (Highest APR)
                </div>
                <div className="text-xl font-bold font-num mt-1">
                  {debtSimulation.avalanche.monthsToPayoff} months
                </div>
                <div className="text-xs text-zinc-600 dark:text-zinc-300 font-num mt-1">
                  Interest: {formatCurrency(debtSimulation.avalanche.totalInterestPaid, currency)}
                </div>
                {debtSimulation.interestSavedWithAvalanche > 0 && (
                  <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 mt-1">
                    Saves {formatCurrency(debtSimulation.interestSavedWithAvalanche, currency)}
                  </div>
                )}
              </div>

              <div className="rounded-2xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 p-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Snowball (Smallest Bal)
                </div>
                <div className="text-xl font-bold font-num mt-1">
                  {debtSimulation.snowball.monthsToPayoff} months
                </div>
                <div className="text-xs text-zinc-600 dark:text-zinc-300 font-num mt-1">
                  Interest: {formatCurrency(debtSimulation.snowball.totalInterestPaid, currency)}
                </div>
              </div>
            </div>

            <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
              {debts.map((d) => (
                <div
                  key={d.id}
                  className="rounded-xl bg-stone-50/70 dark:bg-zinc-900/50 border border-stone-200/70 dark:border-zinc-800 px-3.5 py-2.5 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-bold">{d.name}</div>
                    <div className="text-[11px] text-zinc-400 font-num">
                      {d.apr}% APR · Min {formatCurrency(d.minPayment, currency)}/mo
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-num font-bold">{formatCurrency(d.balance, currency)}</span>
                    <button
                      type="button"
                      onClick={() => deleteDebtMutation.mutate(d.id)}
                      className="text-zinc-400 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Debt Balance Curve */}
          <div className="lg:col-span-7 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={debtSimulation.comparisonCurve} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(120,113,108,0.15)" vertical={false} />
                <XAxis
                  dataKey="month"
                  tickFormatter={(m) => `M${m}`}
                  tick={{ fontSize: 11, fill: '#78716C' }}
                  axisLine={false}
                />
                <YAxis
                  tickFormatter={(v) => formatCurrency(Number(v), currency, true)}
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
                  labelFormatter={(m) => `Month ${m}`}
                  formatter={(v: number) => formatCurrency(v, currency)}
                />
                <Line
                  type="monotone"
                  dataKey="avalanche"
                  name="Avalanche Balance"
                  stroke="#059669"
                  strokeWidth={3}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="snowball"
                  name="Snowball Balance"
                  stroke="#D97706"
                  strokeWidth={2.2}
                  strokeDasharray="5 4"
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Add Debt Modal */}
      {showDebtModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#151A17] border border-stone-200 dark:border-zinc-800 p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">Add Debt Account</h2>
              <button type="button" onClick={() => setShowDebtModal(false)} className="cursor-pointer">
                <X className="w-5 h-5 text-zinc-400" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createDebtMutation.mutate({
                  name: newDebt.name,
                  balance: Number.parseFloat(newDebt.balance) || 0,
                  apr: Number.parseFloat(newDebt.apr) || 0,
                  minPayment: Number.parseFloat(newDebt.minPayment) || 0,
                });
              }}
              className="space-y-4 text-sm"
            >
              <div>
                <label className="block text-xs font-semibold text-zinc-500 mb-1">Debt Name</label>
                <input
                  type="text"
                  required
                  value={newDebt.name}
                  onChange={(e) => setNewDebt({ ...newDebt, name: e.target.value })}
                  placeholder="e.g. Amex Gold Balance"
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800"
                />
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-zinc-500 mb-1">Balance</label>
                  <input
                    type="number"
                    required
                    min={1}
                    step="0.01"
                    value={newDebt.balance}
                    onChange={(e) => setNewDebt({ ...newDebt, balance: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 font-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-500 mb-1">APR %</label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={99}
                    step="0.01"
                    value={newDebt.apr}
                    onChange={(e) => setNewDebt({ ...newDebt, apr: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 font-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-500 mb-1">Min/Mo</label>
                  <input
                    type="number"
                    required
                    min={1}
                    step="0.01"
                    value={newDebt.minPayment}
                    onChange={(e) => setNewDebt({ ...newDebt, minPayment: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 font-num"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={createDebtMutation.isPending}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
              >
                {createDebtMutation.isPending ? 'Saving...' : 'Save Debt'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
