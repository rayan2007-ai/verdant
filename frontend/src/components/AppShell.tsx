import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeftRight,
  Gift,
  Landmark,
  LayoutDashboard,
  Leaf,
  LineChart,
  LogOut,
  Monitor,
  Moon,
  Sparkles,
  Sun,
  Target,
  UploadCloud,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatCurrency } from '../lib/format';
import { AppTab, ThemeMode, useAppStore } from '../store/useAppStore';
import type { User } from '../types';
import { OverviewDashboard } from './OverviewDashboard';
import { StatementUpload } from './StatementUpload';
import { TransactionsView } from './TransactionsView';
import { AccountsView } from './AccountsView';
import { InsightsView } from './InsightsView';
import { WishlistView } from './WishlistView';
import { PlanningView } from './PlanningView';

const NAV_ITEMS: Array<{ id: AppTab; label: string; shortLabel: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', shortLabel: 'Overview', icon: LayoutDashboard },
  { id: 'insights', label: 'Waste & Insights', shortLabel: 'Insights', icon: Sparkles },
  { id: 'wishlist', label: 'Wishlist Planner', shortLabel: 'Wishlist', icon: Gift },
  { id: 'planning', label: 'Forecast & Debt', shortLabel: 'Forecast', icon: LineChart },
  { id: 'upload', label: 'Upload Statement', shortLabel: 'Upload', icon: UploadCloud },
  { id: 'transactions', label: 'Transactions', shortLabel: 'Ledger', icon: ArrowLeftRight },
  { id: 'accounts', label: 'Accounts', shortLabel: 'Accounts', icon: Landmark },
];

export function AppShell({ user }: { user: User }) {
  const queryClient = useQueryClient();
  const {
    theme,
    setTheme,
    activeTab,
    setActiveTab,
    selectedAccountId,
    setSelectedAccountId,
  } = useAppStore();

  const [goalEdit, setGoalEdit] = useState(false);
  const [goalVal, setGoalVal] = useState(String(user.savingsGoalPct));

  const { data: accountsData } = useQuery({
    queryKey: ['accounts'],
    queryFn: api.accounts.list,
  });

  const logoutMutation = useMutation({
    mutationFn: api.auth.logout,
    onSuccess: () => {
      queryClient.setQueryData(['auth', 'me'], null);
      queryClient.clear();
    },
  });

  const updateGoalMutation = useMutation({
    mutationFn: (pct: number) => api.auth.updateProfile({ savingsGoalPct: pct }),
    onSuccess: (res) => {
      queryClient.setQueryData(['auth', 'me'], res);
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      setGoalEdit(false);
    },
  });

  const accounts = accountsData?.accounts || [];

  const cycleTheme = () => {
    const order: ThemeMode[] = ['system', 'light', 'dark'];
    const next = order[(order.indexOf(theme) + 1) % order.length];
    setTheme(next);
  };

  const ThemeIcon = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor;

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#FAF9F6] dark:bg-[#0D110F] text-zinc-900 dark:text-zinc-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-stone-200/80 dark:border-zinc-800/80 bg-white/80 dark:bg-[#121614]/90 backdrop-blur-md p-5 justify-between z-30">
        <div className="space-y-6">
          {/* Brand */}
          <div className="flex items-center gap-2.5 px-2">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
              <Leaf className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-base tracking-tight leading-none">Verdant</div>
              <div className="text-[11px] text-zinc-400 mt-0.5">Personal Finance</div>
            </div>
          </div>

          {/* Account Filter */}
          <div>
            <label
              htmlFor="sidebar-account-select"
              className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 px-2 mb-1.5"
            >
              Active Scope
            </label>
            <select
              id="sidebar-account-select"
              value={selectedAccountId}
              onChange={(e) => setSelectedAccountId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-stone-100/80 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            >
              <option value="all">All Accounts ({accounts.length})</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} · {formatCurrency(a.balance, a.currency, true)}
                </option>
              ))}
            </select>
          </div>

          {/* Navigation */}
          <nav aria-label="Main navigation" className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/20'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-stone-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  <item.icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Controls */}
        <div className="space-y-3 pt-4 border-t border-stone-200/80 dark:border-zinc-800">
          {/* Savings Goal Editor */}
          <div className="rounded-xl bg-stone-100/70 dark:bg-zinc-900/70 p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-semibold text-zinc-700 dark:text-zinc-300">
                <Target className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Savings Goal
              </span>
              {!goalEdit ? (
                <button
                  type="button"
                  onClick={() => {
                    setGoalVal(String(user.savingsGoalPct));
                    setGoalEdit(true);
                  }}
                  className="font-num font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  {user.savingsGoalPct}%
                </button>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const pct = Number.parseFloat(goalVal);
                    if (Number.isFinite(pct) && pct >= 1 && pct <= 90) {
                      updateGoalMutation.mutate(pct);
                    }
                  }}
                  className="flex items-center gap-1"
                >
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={goalVal}
                    onChange={(e) => setGoalVal(e.target.value)}
                    className="w-12 px-1.5 py-0.5 rounded bg-white dark:bg-zinc-800 border border-emerald-500 font-num text-xs"
                  />
                  <button type="submit" className="text-emerald-600 font-bold cursor-pointer">
                    Save
                  </button>
                </form>
              )}
            </div>
          </div>

          {/* Theme & Profile */}
          <div className="flex items-center justify-between px-1">
            <div className="min-w-0">
              <div className="text-xs font-bold truncate">{user.name}</div>
              <div className="text-[11px] text-zinc-400 truncate">{user.email}</div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={cycleTheme}
                title={`Theme: ${theme}`}
                aria-label={`Switch theme (current: ${theme})`}
                className="p-2 rounded-lg hover:bg-stone-100 dark:hover:bg-zinc-900 text-zinc-500 dark:text-zinc-400 cursor-pointer"
              >
                <ThemeIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => logoutMutation.mutate()}
                title="Sign out"
                aria-label="Sign out"
                className="p-2 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-zinc-500 hover:text-rose-600 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="lg:hidden sticky top-0 z-30 bg-white/90 dark:bg-[#121614]/90 backdrop-blur-md border-b border-stone-200 dark:border-zinc-800 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center">
            <Leaf className="w-4 h-4" />
          </div>
          <span className="font-bold text-sm">Verdant</span>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Account scope"
            value={selectedAccountId}
            onChange={(e) => setSelectedAccountId(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg bg-stone-100 dark:bg-zinc-900 text-xs font-semibold max-w-[140px]"
          >
            <option value="all">All Accounts</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={cycleTheme}
            aria-label="Toggle theme"
            className="p-2 rounded-lg bg-stone-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300"
          >
            <ThemeIcon className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => logoutMutation.mutate()}
            aria-label="Sign out"
            className="p-2 rounded-lg bg-stone-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 lg:pl-64 pb-20 lg:pb-10">
        <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
            >
              {activeTab === 'overview' && <OverviewDashboard />}
              {activeTab === 'insights' && <InsightsView />}
              {activeTab === 'wishlist' && <WishlistView />}
              {activeTab === 'planning' && <PlanningView />}
              {activeTab === 'upload' && <StatementUpload />}
              {activeTab === 'transactions' && <TransactionsView />}
              {activeTab === 'accounts' && <AccountsView />}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>

      {/* Mobile Bottom Nav */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#121614]/95 backdrop-blur-md border-t border-stone-200 dark:border-zinc-800 grid grid-cols-7 py-1.5 px-1"
      >
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center py-1 rounded-lg text-[9px] font-semibold ${
                active ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-500'
              }`}
            >
              <item.icon className="w-4 h-4 mb-0.5" />
              <span className="truncate max-w-full px-0.5">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
