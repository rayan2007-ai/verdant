import { useState } from 'react';
import { motion } from 'framer-motion';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard, Landmark, PiggyBank, Plus, Trash2, TrendingUp, X } from 'lucide-react';
import { api } from '../lib/api';
import { formatCurrency } from '../lib/format';
import type { Account } from '../types';

const ACCOUNT_COLORS = ['#059669', '#0D9488', '#D97706', '#6366F1', '#C2410C', '#E11D48'];

export function AccountsView() {
  const queryClient = useQueryClient();
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState<{
    name: string;
    institution: string;
    type: Account['type'];
    currency: string;
    balance: string;
    lastFour: string;
    color: string;
  }>({
    name: '',
    institution: '',
    type: 'CHECKING',
    currency: 'USD',
    balance: '0',
    lastFour: '',
    color: ACCOUNT_COLORS[0],
  });

  const { data, isLoading } = useQuery({
    queryKey: ['accounts'],
    queryFn: api.accounts.list,
  });

  const accounts = data?.accounts || [];

  const createMutation = useMutation({
    mutationFn: api.accounts.create,
    onSuccess: () => {
      setShowModal(false);
      setForm({
        name: '',
        institution: '',
        type: 'CHECKING',
        currency: 'USD',
        balance: '0',
        lastFour: '',
        color: ACCOUNT_COLORS[0],
      });
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: api.accounts.remove,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
    },
  });

  const totalAssets = accounts
    .filter((a) => a.type !== 'CREDIT')
    .reduce((s, a) => s + a.balance, 0);
  const totalDebt = accounts
    .filter((a) => a.type === 'CREDIT')
    .reduce((s, a) => s + Math.abs(Math.min(0, a.balance)), 0);
  const netWorth = totalAssets - totalDebt;

  const iconForType = (type: Account['type']) => {
    switch (type) {
      case 'CREDIT':
        return CreditCard;
      case 'SAVINGS':
        return PiggyBank;
      case 'INVESTMENT':
        return TrendingUp;
      default:
        return Landmark;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Connected Accounts</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
            Manage multiple checking, savings, credit, and investment accounts
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Add Account
        </button>
      </div>

      {/* Net Worth Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white dark:bg-[#151A17] border border-stone-200/80 dark:border-zinc-800 p-5">
          <div className="text-xs uppercase tracking-wider text-zinc-500 font-semibold mb-1">
            Total Assets
          </div>
          <div className="text-2xl font-bold font-num text-emerald-600 dark:text-emerald-400">
            {formatCurrency(totalAssets)}
          </div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#151A17] border border-stone-200/80 dark:border-zinc-800 p-5">
          <div className="text-xs uppercase tracking-wider text-zinc-500 font-semibold mb-1">
            Credit Liabilities
          </div>
          <div className="text-2xl font-bold font-num text-amber-600 dark:text-amber-400">
            {formatCurrency(totalDebt)}
          </div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#151A17] border border-stone-200/80 dark:border-zinc-800 p-5">
          <div className="text-xs uppercase tracking-wider text-zinc-500 font-semibold mb-1">
            Net Worth
          </div>
          <div className="text-2xl font-bold font-num">{formatCurrency(netWorth)}</div>
        </div>
      </div>

      {/* Account Cards */}
      {isLoading ? (
        <div className="text-sm text-zinc-400">Loading accounts...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {accounts.map((acct, i) => {
            const Icon = iconForType(acct.type);
            return (
              <motion.div
                key={acct.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                className="rounded-3xl bg-white dark:bg-[#151A17] border border-stone-200/80 dark:border-zinc-800 p-5 shadow-xs flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-4">
                    <div className="flex items-center gap-3">
                      <div
                        className="w-10 h-10 rounded-2xl flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: acct.color }}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="font-bold text-sm">{acct.name}</h3>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          {acct.institution} · {acct.type}
                          {acct.lastFour ? ` •••• ${acct.lastFour}` : ''}
                        </p>
                      </div>
                    </div>

                    {accounts.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Delete ${acct.name}`}
                        onClick={() => deleteMutation.mutate(acct.id)}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="text-2xl font-bold font-num tracking-tight mb-2">
                    {formatCurrency(acct.balance, acct.currency)}
                  </div>
                </div>

                <div className="pt-3 border-t border-stone-100 dark:border-zinc-800 flex items-center justify-between text-xs text-zinc-500">
                  <span>{acct._count?.transactions ?? 0} transactions</span>
                  <span>{acct._count?.uploads ?? 0} statements</span>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Create Account Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#151A17] border border-stone-200 dark:border-zinc-800 p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">Add Financial Account</h2>
              <button type="button" onClick={() => setShowModal(false)} className="cursor-pointer">
                <X className="w-5 h-5 text-zinc-400" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createMutation.mutate({
                  name: form.name,
                  institution: form.institution || 'Other',
                  type: form.type,
                  currency: form.currency,
                  balance: Number.parseFloat(form.balance) || 0,
                  lastFour: form.lastFour || null,
                  color: form.color,
                });
              }}
              className="space-y-4 text-sm"
            >
              <div>
                <label className="block text-xs font-semibold text-zinc-500 mb-1">Account Name</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Capital One Venture"
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-500 mb-1">Institution</label>
                  <input
                    type="text"
                    value={form.institution}
                    onChange={(e) => setForm({ ...form, institution: e.target.value })}
                    placeholder="Capital One"
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-500 mb-1">Type</label>
                  <select
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value as Account['type'] })}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800"
                  >
                    <option value="CHECKING">Checking</option>
                    <option value="SAVINGS">Savings</option>
                    <option value="CREDIT">Credit Card</option>
                    <option value="INVESTMENT">Investment</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-500 mb-1">Current Balance</label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.balance}
                    onChange={(e) => setForm({ ...form, balance: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 font-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-500 mb-1">Last 4 Digits</label>
                  <input
                    type="text"
                    maxLength={4}
                    value={form.lastFour}
                    onChange={(e) => setForm({ ...form, lastFour: e.target.value })}
                    placeholder="4821"
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 font-num"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-500 mb-1.5">Accent Color</label>
                <div className="flex items-center gap-2">
                  {ACCOUNT_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setForm({ ...form, color: c })}
                      className={`w-7 h-7 rounded-full cursor-pointer transition-transform ${
                        form.color === c ? 'scale-110 ring-2 ring-offset-2 ring-emerald-500' : ''
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <button
                type="submit"
                disabled={createMutation.isPending}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
              >
                {createMutation.isPending ? 'Creating...' : 'Create Account'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
