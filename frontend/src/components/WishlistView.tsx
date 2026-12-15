import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CalendarClock,
  Check,
  Copy,
  Plus,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatCurrency, formatDateShort } from '../lib/format';
import type { WishlistItem } from '../types';

export function WishlistView() {
  const queryClient = useQueryClient();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  // Interactive Sandbox Override for Impact Simulator
  const [sandboxMode, setSandboxMode] = useState(false);
  const [sandboxName, setSandboxName] = useState('Custom Goal');
  const [sandboxCost, setSandboxCost] = useState(2000);
  const [sandboxMonthsOut, setSandboxMonthsOut] = useState(3);

  const defaultTarget = useMemo(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 3);
    return d.toISOString().slice(0, 10);
  }, []);

  const [newItem, setNewItem] = useState({
    name: '',
    estimatedCost: '',
    priority: 'WANT' as WishlistItem['priority'],
    targetDate: defaultTarget,
    category: 'Shopping',
    notes: '',
    isShared: false,
    sharedWith: '',
  });

  const { data, isLoading } = useQuery({
    queryKey: ['wishlist'],
    queryFn: api.wishlist.list,
  });

  const sandboxTargetIso = useMemo(() => {
    const d = new Date();
    d.setUTCMonth(d.getUTCMonth() + sandboxMonthsOut);
    return d.toISOString().slice(0, 10);
  }, [sandboxMonthsOut]);

  const { data: sandboxSimData } = useQuery({
    queryKey: ['wishlist', 'simulate', sandboxCost, sandboxTargetIso, sandboxName],
    queryFn: () =>
      api.wishlist.simulate({
        name: sandboxName,
        estimatedCost: sandboxCost,
        targetDate: sandboxTargetIso,
      }),
    enabled: sandboxMode,
  });

  const createMutation = useMutation({
    mutationFn: api.wishlist.create,
    onSuccess: () => {
      setShowAddModal(false);
      setNewItem({
        name: '',
        estimatedCost: '',
        priority: 'WANT',
        targetDate: defaultTarget,
        category: 'Shopping',
        notes: '',
        isShared: false,
        sharedWith: '',
      });
      queryClient.invalidateQueries({ queryKey: ['wishlist'] });
      queryClient.invalidateQueries({ queryKey: ['planning'] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<WishlistItem> }) =>
      api.wishlist.update(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wishlist'] });
      queryClient.invalidateQueries({ queryKey: ['planning'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: api.wishlist.remove,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wishlist'] });
      queryClient.invalidateQueries({ queryKey: ['planning'] });
    },
  });

  const items = data?.items || [];
  const baseline = data?.baseline;
  const currency = baseline?.currency || 'USD';

  const activeItem = useMemo(() => {
    if (!items.length) return null;
    return items.find((i) => i.id === selectedId) || items[0];
  }, [items, selectedId]);

  const activeSim = sandboxMode ? sandboxSimData?.simulation : activeItem?.simulation;
  const activeLabel = sandboxMode ? sandboxName : activeItem?.name || 'Planned Purchase';
  const activeCost = sandboxMode ? sandboxCost : activeItem?.estimatedCost || 0;

  const gradeBadge = (grade: 'GREEN' | 'YELLOW' | 'RED') => {
    if (grade === 'GREEN') {
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800';
    }
    if (grade === 'YELLOW') {
      return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-800';
    }
    return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800';
  };

  const handleCopyShared = () => {
    const shared = items.filter((i) => i.isShared);
    const lines = (shared.length ? shared : items).map(
      (i) =>
        `• ${i.name} (${formatCurrency(i.estimatedCost, currency)}) — ${i.priority}, Target: ${i.targetDate} [${i.simulation.affordabilityGrade}]`
    );
    navigator.clipboard?.writeText(`Shared Financial Wishlist:\n${lines.join('\n')}`);
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Wishlist & Impact Simulator</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
            Test big purchases against your cash flow before buying — with smart scheduling & trade-offs
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyShared}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs font-semibold cursor-pointer"
          >
            {copiedShare ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Share2 className="w-3.5 h-3.5" />}
            {copiedShare ? 'Copied Shared List' : 'Share Wishlist'}
          </button>

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Wishlist Item
          </button>
        </div>
      </div>

      {/* Main Split: Wishlist Cards + Live Impact Simulator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Wishlist Items List */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-500">
              Planned Purchases ({items.length})
            </h2>
            <button
              type="button"
              onClick={() => setSandboxMode(!sandboxMode)}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                sandboxMode
                  ? 'bg-emerald-600 text-white'
                  : 'bg-stone-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
              }`}
            >
              <SlidersHorizontal className="w-3 h-3" />
              {sandboxMode ? 'Sandbox Active' : 'Quick What-If'}
            </button>
          </div>

          {isLoading ? (
            <div className="text-xs text-zinc-400">Loading wishlist...</div>
          ) : items.length === 0 ? (
            <div className="rounded-3xl bg-white dark:bg-[#151A17] border border-dashed border-stone-300 dark:border-zinc-700 p-8 text-center text-xs text-zinc-500">
              No wishlist items yet. Add a goal or toggle Quick What-If to simulate any purchase.
            </div>
          ) : (
            items.map((item) => {
              const isSelected = !sandboxMode && activeItem?.id === item.id;
              return (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  onClick={() => {
                    setSandboxMode(false);
                    setSelectedId(item.id);
                  }}
                  className={`rounded-2xl p-4 border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-white dark:bg-[#151A17] border-emerald-500 shadow-sm ring-1 ring-emerald-500/30'
                      : 'bg-white dark:bg-[#151A17] border-stone-200/80 dark:border-zinc-800 hover:border-stone-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-sm truncate">{item.name}</h3>
                        <span
                          className={`px-2 py-0.5 rounded-full border text-[10px] font-bold font-num ${gradeBadge(
                            item.simulation.affordabilityGrade
                          )}`}
                        >
                          {item.simulation.affordabilityGrade} · {item.simulation.affordabilityScore}/100
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                        <span className="px-1.5 py-0.5 rounded bg-stone-100 dark:bg-zinc-800 font-semibold">
                          {item.priority}
                        </span>
                        <span>Target: {formatDateShort(item.targetDate)}</span>
                        {item.isShared && (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                            <Users className="w-3 h-3" />
                            {item.sharedWith || 'Shared'}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-num font-bold text-base">
                        {formatCurrency(item.estimatedCost, currency)}
                      </span>
                      <button
                        type="button"
                        aria-label={`Delete ${item.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteMutation.mutate(item.id);
                        }}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {item.notes && (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-2 line-clamp-2">{item.notes}</p>
                  )}

                  <div className="mt-3 pt-2.5 border-t border-stone-100 dark:border-zinc-800 flex items-center justify-between text-[11px]">
                    <span className="text-zinc-400">
                      Optimal timing: <strong className="text-zinc-700 dark:text-zinc-200">{item.simulation.optimalMonthLabel}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        updateMutation.mutate({
                          id: item.id,
                          payload: { status: item.status === 'PURCHASED' ? 'PLANNED' : 'PURCHASED' },
                        });
                      }}
                      className="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
                    >
                      {item.status === 'PURCHASED' ? 'Purchased ✓' : 'Mark Purchased'}
                    </button>
                  </div>
                </motion.div>
              );
            })
          )}
        </div>

        {/* Impact Simulator Panel */}
        <div className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#151A17] border border-stone-200/80 dark:border-zinc-800 p-5 sm:p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h2 className="text-base font-bold">
                  Impact Simulator: {activeLabel} ({formatCurrency(activeCost, currency)})
                </h2>
              </div>
              {activeSim && (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">{activeSim.headline}</p>
              )}
            </div>

            {activeSim && (
              <span
                className={`px-3 py-1 rounded-full border text-xs font-bold font-num ${gradeBadge(
                  activeSim.affordabilityGrade
                )}`}
              >
                Score {activeSim.affordabilityScore}/100
              </span>
            )}
          </div>

          {/* Sandbox Controls when Quick What-If is active */}
          {sandboxMode && (
            <div className="rounded-2xl bg-stone-50 dark:bg-zinc-900/70 border border-stone-200 dark:border-zinc-800 p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block text-zinc-500 mb-1 font-semibold">Item Name</label>
                <input
                  type="text"
                  value={sandboxName}
                  onChange={(e) => setSandboxName(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700"
                />
              </div>
              <div>
                <div className="flex justify-between mb-1 font-semibold">
                  <span className="text-zinc-500">Cost</span>
                  <span className="font-num">{formatCurrency(sandboxCost, currency)}</span>
                </div>
                <input
                  type="range"
                  min={200}
                  max={15000}
                  step={100}
                  value={sandboxCost}
                  onChange={(e) => setSandboxCost(Number(e.target.value))}
                  className="w-full accent-emerald-600 cursor-pointer"
                />
              </div>
              <div>
                <div className="flex justify-between mb-1 font-semibold">
                  <span className="text-zinc-500">Months From Now</span>
                  <span className="font-num">{sandboxMonthsOut} mo</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={18}
                  step={1}
                  value={sandboxMonthsOut}
                  onChange={(e) => setSandboxMonthsOut(Number(e.target.value))}
                  className="w-full accent-emerald-600 cursor-pointer"
                />
              </div>
            </div>
          )}

          {activeSim && (
            <>
              {/* Projected Balance Timeline Chart */}
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={activeSim.timeline} margin={{ top: 10, right: 12, left: -8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(120,113,108,0.16)" vertical={false} />
                    <XAxis dataKey="monthLabel" tick={{ fontSize: 11, fill: '#78716C' }} axisLine={false} />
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
                      formatter={(v: number) => formatCurrency(v, currency)}
                    />
                    <ReferenceLine
                      y={activeSim.safetyBufferFloor}
                      stroke="#D97706"
                      strokeDasharray="4 4"
                      label={{
                        value: '3-Mo Safety Buffer',
                        position: 'insideTopRight',
                        fill: '#D97706',
                        fontSize: 10,
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="baselineBalance"
                      name="Baseline Liquid Cash"
                      stroke="#10B981"
                      strokeWidth={2}
                      strokeDasharray="5 4"
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="withPurchaseBalance"
                      name="After Purchase"
                      stroke="#059669"
                      strokeWidth={3}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              {/* Impact Metrics & Trade-Offs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-2xl bg-stone-50 dark:bg-zinc-900 p-3.5">
                  <div className="text-[11px] text-zinc-400">Balance Post-Buy</div>
                  <div className="text-sm font-bold font-num mt-0.5">
                    {formatCurrency(activeSim.projectedBalanceAtPurchase, currency)}
                  </div>
                </div>
                <div className="rounded-2xl bg-stone-50 dark:bg-zinc-900 p-3.5">
                  <div className="text-[11px] text-zinc-400">Buy-Month Savings Rate</div>
                  <div className="text-sm font-bold font-num mt-0.5">
                    {activeSim.purchaseMonthSavingsRatePct.toFixed(1)}%
                    <span className="text-[10px] text-zinc-400 font-normal ml-1">
                      (vs {activeSim.baselineSavingsRatePct.toFixed(0)}%)
                    </span>
                  </div>
                </div>
                <div className="rounded-2xl bg-stone-50 dark:bg-zinc-900 p-3.5">
                  <div className="text-[11px] text-zinc-400 flex items-center gap-1">
                    <CalendarClock className="w-3 h-3 text-emerald-500" />
                    Optimal Timing
                  </div>
                  <div className="text-sm font-bold font-num mt-0.5">{activeSim.optimalMonthLabel}</div>
                </div>
                <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 p-3.5">
                  <div className="text-[11px] text-emerald-700 dark:text-emerald-300">5-Yr Opportunity Cost</div>
                  <div className="text-sm font-bold font-num text-emerald-700 dark:text-emerald-300 mt-0.5">
                    {formatCurrency(activeSim.tradeOffs.fiveYearInvestedAt7Pct, currency)}
                  </div>
                </div>
              </div>

              {/* Trade-off Narrative Strip */}
              <div className="rounded-2xl bg-stone-50/80 dark:bg-zinc-900/60 border border-stone-200/70 dark:border-zinc-800 p-4 text-xs text-zinc-600 dark:text-zinc-300 flex flex-wrap items-center justify-between gap-2">
                <span>
                  <strong>What else could {formatCurrency(activeCost, currency)} do?</strong> Cover{' '}
                  <strong className="font-num">{activeSim.tradeOffs.emergencyFundMonthsEquivalent} months</strong> of core
                  living expenses, consume{' '}
                  <strong className="font-num">{activeSim.tradeOffs.percentOfAnnualSurplus}%</strong> of your annual
                  surplus, or equal{' '}
                  <strong className="font-num">{activeSim.tradeOffs.equivalentCoffees}</strong> café coffees.
                </span>
                <Copy className="w-3.5 h-3.5 text-zinc-400 hidden sm:block" />
              </div>
            </>
          )}
        </div>
      </div>

      {/* Add Wishlist Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#151A17] border border-stone-200 dark:border-zinc-800 p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">Add to Wishlist</h2>
              <button type="button" onClick={() => setShowAddModal(false)} className="cursor-pointer">
                <X className="w-5 h-5 text-zinc-400" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const cost = Number.parseFloat(newItem.estimatedCost);
                if (!Number.isFinite(cost) || cost <= 0) return;
                createMutation.mutate({
                  name: newItem.name,
                  estimatedCost: cost,
                  priority: newItem.priority,
                  targetDate: newItem.targetDate,
                  category: newItem.category,
                  notes: newItem.notes || undefined,
                  isShared: newItem.isShared,
                  sharedWith: newItem.isShared ? newItem.sharedWith || 'Partner / Family' : undefined,
                });
              }}
              className="space-y-4 text-sm"
            >
              <div>
                <label className="block text-xs font-semibold text-zinc-500 mb-1">Item Name</label>
                <input
                  type="text"
                  required
                  value={newItem.name}
                  onChange={(e) => setNewItem({ ...newItem, name: e.target.value })}
                  placeholder="e.g. Studio Display or Portugal Trip"
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-500 mb-1">Estimated Cost</label>
                  <input
                    type="number"
                    required
                    min={1}
                    step="1"
                    value={newItem.estimatedCost}
                    onChange={(e) => setNewItem({ ...newItem, estimatedCost: e.target.value })}
                    placeholder="2000"
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 font-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-500 mb-1">Target Date</label>
                  <input
                    type="date"
                    required
                    value={newItem.targetDate}
                    onChange={(e) => setNewItem({ ...newItem, targetDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 font-num"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-500 mb-1">Priority</label>
                  <select
                    value={newItem.priority}
                    onChange={(e) => setNewItem({ ...newItem, priority: e.target.value as WishlistItem['priority'] })}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800"
                  >
                    <option value="NEED">Need</option>
                    <option value="WANT">Want</option>
                    <option value="DREAM">Dream</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-500 mb-1">Category</label>
                  <select
                    value={newItem.category}
                    onChange={(e) => setNewItem({ ...newItem, category: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800"
                  >
                    <option value="Shopping">Shopping</option>
                    <option value="Entertainment">Travel & Experiences</option>
                    <option value="Housing">Home & Furniture</option>
                    <option value="Transport">Auto & Mobility</option>
                  </select>
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newItem.isShared}
                  onChange={(e) => setNewItem({ ...newItem, isShared: e.target.checked })}
                  className="rounded accent-emerald-600"
                />
                Shared wishlist item (partner / family)
              </label>
              {newItem.isShared && (
                <input
                  type="text"
                  value={newItem.sharedWith}
                  onChange={(e) => setNewItem({ ...newItem, sharedWith: e.target.value })}
                  placeholder="Shared with (e.g. Partner Jamie)"
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs"
                />
              )}
              <button
                type="submit"
                disabled={createMutation.isPending}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
              >
                {createMutation.isPending ? 'Saving...' : 'Save & Simulate Affordability'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
