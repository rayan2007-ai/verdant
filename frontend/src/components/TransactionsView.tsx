import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Filter,
  Plus,
  Repeat,
  Search,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatCurrency, formatDateShort, getCategoryColor } from '../lib/format';
import { useAppStore } from '../store/useAppStore';
import type { Transaction } from '../types';

export function TransactionsView() {
  const queryClient = useQueryClient();
  const { selectedAccountId } = useAppStore();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [tagFilter, setTagFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [recurringOnly, setRecurringOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [showFilters, setShowFilters] = useState(false);

  // Rule learning banner
  const [learnedBanner, setLearnedBanner] = useState<{
    txId: string;
    merchant: string;
    category: string;
    subCategory: string;
  } | null>(null);

  // Tag editor inline state
  const [editingTagsId, setEditingTagsId] = useState<string | null>(null);
  const [tagInput, setTagInput] = useState('');

  // Add manual transaction modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [newTx, setNewTx] = useState({
    accountId: '',
    date: new Date().toISOString().slice(0, 10),
    description: '',
    amount: '',
    isExpense: true,
    tags: '',
  });

  const { data: accountsData } = useQuery({
    queryKey: ['accounts'],
    queryFn: api.accounts.list,
  });

  const { data: taxonomyData } = useQuery({
    queryKey: ['taxonomy'],
    queryFn: api.transactions.taxonomy,
  });

  const { data, isLoading } = useQuery({
    queryKey: [
      'transactions',
      selectedAccountId,
      search,
      categoryFilter,
      typeFilter,
      tagFilter,
      startDate,
      endDate,
      recurringOnly,
      page,
    ],
    queryFn: () =>
      api.transactions.list({
        accountId: selectedAccountId,
        search,
        category: categoryFilter,
        type: typeFilter,
        tag: tagFilter,
        startDate,
        endDate,
        recurringOnly: recurringOnly ? 'true' : undefined,
        page,
        limit: 30,
      }),
  });

  const accounts = accountsData?.accounts || [];
  const taxonomy = taxonomyData?.taxonomy || {};
  const transactions = data?.transactions || [];
  const pagination = data?.pagination;

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: Parameters<typeof api.transactions.update>[1];
    }) => api.transactions.update(id, payload),
    onSuccess: (_res, vars) => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      if (vars.payload.applyToSimilar) {
        setLearnedBanner(null);
      }
    },
  });

  const createMutation = useMutation({
    mutationFn: api.transactions.create,
    onSuccess: () => {
      setShowAddModal(false);
      setNewTx({
        accountId: accounts[0]?.id || '',
        date: new Date().toISOString().slice(0, 10),
        description: '',
        amount: '',
        isExpense: true,
        tags: '',
      });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: api.transactions.remove,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
    },
  });

  const handleCategoryChange = (tx: Transaction, nextCategory: string) => {
    const subs = taxonomy[nextCategory] || ['Uncategorized'];
    const nextSub = subs[0];
    updateMutation.mutate({
      id: tx.id,
      payload: {
        category: nextCategory,
        subCategory: nextSub,
        learnRule: true,
      },
    });
    setLearnedBanner({
      txId: tx.id,
      merchant: tx.merchant,
      category: nextCategory,
      subCategory: nextSub,
    });
  };

  const handleSubCategoryChange = (tx: Transaction, nextSub: string) => {
    updateMutation.mutate({
      id: tx.id,
      payload: {
        category: tx.category,
        subCategory: nextSub,
        learnRule: true,
      },
    });
  };

  const handleAddTag = (tx: Transaction) => {
    const cleaned = tagInput.trim().replace(/^#/, '').toLowerCase();
    if (!cleaned) return;
    if (!tx.tags.includes(cleaned)) {
      updateMutation.mutate({
        id: tx.id,
        payload: { tags: [...tx.tags, cleaned] },
      });
    }
    setTagInput('');
    setEditingTagsId(null);
  };

  const handleRemoveTag = (tx: Transaction, tagToRemove: string) => {
    updateMutation.mutate({
      id: tx.id,
      payload: { tags: tx.tags.filter((t) => t !== tagToRemove) },
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Transaction Intelligence</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
            Search, tag, and refine categories — edits automatically teach the merchant classifier
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setNewTx((prev) => ({ ...prev, accountId: prev.accountId || accounts[0]?.id || '' }));
            setShowAddModal(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Add Transaction
        </button>
      </div>

      {/* Learned Rule Prompt */}
      <AnimatePresence>
        {learnedBanner && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200">
              <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>
                Learned rule for <strong>{learnedBanner.merchant}</strong> →{' '}
                <strong>
                  {learnedBanner.category} / {learnedBanner.subCategory}
                </strong>
                . Future imports will auto-match.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  updateMutation.mutate({
                    id: learnedBanner.txId,
                    payload: {
                      category: learnedBanner.category,
                      subCategory: learnedBanner.subCategory,
                      applyToSimilar: true,
                    },
                  })
                }
                className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700 cursor-pointer"
              >
                Apply to all past "{learnedBanner.merchant}"
              </button>
              <button
                type="button"
                onClick={() => setLearnedBanner(null)}
                className="p-1 text-zinc-500 hover:text-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Search & Filter Bar */}
      <div className="rounded-2xl bg-white dark:bg-[#151A17] border border-stone-200/80 dark:border-zinc-800 p-4 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search merchant, description, category, or #tag..."
              className="w-full pl-10 pr-4 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs font-semibold"
          >
            <option value="all">All Categories</option>
            {Object.keys(taxonomy).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs font-semibold"
          >
            <option value="all">All Types</option>
            <option value="EXPENSE">Expenses</option>
            <option value="INCOME">Income</option>
            <option value="TRANSFER">Transfers</option>
          </select>

          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
              showFilters || tagFilter || startDate || endDate || recurringOnly
                ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                : 'bg-stone-50 dark:bg-zinc-900 border-stone-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            More Filters
          </button>
        </div>

        {showFilters && (
          <div className="pt-3 border-t border-stone-200/70 dark:border-zinc-800 flex flex-wrap items-center gap-3 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="text-zinc-500">From:</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setPage(1);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 font-num"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-zinc-500">To:</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setPage(1);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 font-num"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-zinc-500">Tag:</span>
              <input
                type="text"
                value={tagFilter}
                onChange={(e) => {
                  setTagFilter(e.target.value);
                  setPage(1);
                }}
                placeholder="e.g. vacation"
                className="px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 w-32"
              />
            </div>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={recurringOnly}
                onChange={(e) => {
                  setRecurringOnly(e.target.checked);
                  setPage(1);
                }}
                className="rounded accent-emerald-600"
              />
              Recurring only
            </label>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategoryFilter('all');
                setTypeFilter('all');
                setTagFilter('');
                setStartDate('');
                setEndDate('');
                setRecurringOnly(false);
                setPage(1);
              }}
              className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 underline ml-auto cursor-pointer"
            >
              Reset all
            </button>
          </div>
        )}
      </div>

      {/* Ledger Table */}
      <div className="rounded-3xl bg-white dark:bg-[#151A17] border border-stone-200/80 dark:border-zinc-800/90 shadow-xs overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-zinc-400">Loading ledger...</div>
        ) : transactions.length === 0 ? (
          <div className="p-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
            No transactions match your current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-stone-50/80 dark:bg-zinc-900/70 border-b border-stone-200 dark:border-zinc-800 text-[11px] uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-3">Merchant & Tags</th>
                  <th className="py-3 px-3">Account</th>
                  <th className="py-3 px-3">Category</th>
                  <th className="py-3 px-3">Sub-Category</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-3 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-zinc-800/70">
                {transactions.map((tx) => {
                  const subCats = taxonomy[tx.category] || ['Uncategorized'];
                  return (
                    <tr key={tx.id} className="hover:bg-stone-50/60 dark:hover:bg-zinc-900/35 transition-colors">
                      <td className="py-3 px-4 font-num whitespace-nowrap text-zinc-600 dark:text-zinc-300">
                        {formatDateShort(tx.date)}
                      </td>
                      <td className="py-3 px-3 max-w-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                            {tx.merchant}
                          </span>
                          {tx.isRecurring && (
                            <span
                              title="Recurring transaction"
                              className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[10px]"
                            >
                              <Repeat className="w-2.5 h-2.5" />
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-zinc-400 truncate">{tx.description}</div>

                        {/* Tags */}
                        <div className="flex flex-wrap items-center gap-1 mt-1.5">
                          {tx.tags.map((t) => (
                            <span
                              key={t}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-stone-100 dark:bg-zinc-800 text-[10px] font-medium text-zinc-600 dark:text-zinc-300"
                            >
                              #{t}
                              <button
                                type="button"
                                aria-label={`Remove tag ${t}`}
                                onClick={() => handleRemoveTag(tx, t)}
                                className="hover:text-rose-500 cursor-pointer"
                              >
                                <X className="w-2.5 h-2.5" />
                              </button>
                            </span>
                          ))}

                          {editingTagsId === tx.id ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                handleAddTag(tx);
                              }}
                              className="inline-flex items-center gap-1"
                            >
                              <input
                                type="text"
                                autoFocus
                                value={tagInput}
                                onChange={(e) => setTagInput(e.target.value)}
                                placeholder="tag"
                                className="w-20 px-1.5 py-0.5 rounded bg-white dark:bg-zinc-900 border border-emerald-500 text-[10px] focus:outline-none"
                              />
                              <button type="submit" className="text-emerald-600 cursor-pointer">
                                <Check className="w-3 h-3" />
                              </button>
                            </form>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTagsId(tx.id);
                                setTagInput('');
                              }}
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border border-dashed border-stone-300 dark:border-zinc-700 text-[10px] text-zinc-400 hover:text-emerald-600 hover:border-emerald-500 cursor-pointer"
                            >
                              <Tag className="w-2.5 h-2.5" />
                              +tag
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-stone-100 dark:bg-zinc-900 text-[11px] font-medium">
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: tx.account?.color || '#059669' }}
                          />
                          {tx.account?.name || 'Account'}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <select
                          aria-label={`Category for ${tx.merchant}`}
                          value={tx.category}
                          onChange={(e) => handleCategoryChange(tx, e.target.value)}
                          className="px-2 py-1 rounded-lg bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs font-medium cursor-pointer"
                          style={{ borderLeft: `3px solid ${getCategoryColor(tx.category)}` }}
                        >
                          {Object.keys(taxonomy).map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-3">
                        <select
                          aria-label={`Sub-category for ${tx.merchant}`}
                          value={tx.subCategory}
                          onChange={(e) => handleSubCategoryChange(tx, e.target.value)}
                          className="px-2 py-1 rounded-lg bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs cursor-pointer"
                        >
                          {subCats.map((sub) => (
                            <option key={sub} value={sub}>
                              {sub}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-num font-semibold whitespace-nowrap ${
                          tx.type === 'TRANSFER'
                            ? 'text-zinc-500'
                            : tx.amount >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-zinc-900 dark:text-zinc-100'
                        }`}
                      >
                        {tx.amount >= 0 ? '+' : ''}
                        {formatCurrency(tx.amount)}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          type="button"
                          aria-label="Delete transaction"
                          onClick={() => deleteMutation.mutate(tx.id)}
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {pagination && pagination.totalPages > 1 && (
          <div className="px-4 py-3 border-t border-stone-200 dark:border-zinc-800 flex items-center justify-between text-xs text-zinc-500">
            <span>
              Page <strong className="font-num">{pagination.page}</strong> of{' '}
              <strong className="font-num">{pagination.totalPages}</strong> ({pagination.total} total)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-3 py-1 rounded-lg border border-stone-200 dark:border-zinc-800 disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1 rounded-lg border border-stone-200 dark:border-zinc-800 disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add Manual Transaction Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#151A17] border border-stone-200 dark:border-zinc-800 p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">Add Manual Transaction</h2>
              <button type="button" onClick={() => setShowAddModal(false)} className="cursor-pointer">
                <X className="w-5 h-5 text-zinc-400" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const rawAmt = Number.parseFloat(newTx.amount);
                if (!Number.isFinite(rawAmt)) return;
                const signed = newTx.isExpense ? -Math.abs(rawAmt) : Math.abs(rawAmt);
                createMutation.mutate({
                  accountId: newTx.accountId || accounts[0]?.id,
                  date: newTx.date,
                  description: newTx.description,
                  amount: signed,
                  tags: newTx.tags
                    .split(',')
                    .map((s) => s.trim().replace(/^#/, '').toLowerCase())
                    .filter(Boolean),
                });
              }}
              className="space-y-4 text-sm"
            >
              <div>
                <label className="block text-xs font-semibold text-zinc-500 mb-1">Account</label>
                <select
                  value={newTx.accountId || accounts[0]?.id || ''}
                  onChange={(e) => setNewTx({ ...newTx, accountId: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-500 mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={newTx.date}
                    onChange={(e) => setNewTx({ ...newTx, date: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 font-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-500 mb-1">Amount</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={newTx.amount}
                    onChange={(e) => setNewTx({ ...newTx, amount: e.target.value })}
                    placeholder="45.00"
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 font-num"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-stone-100 dark:bg-zinc-900">
                <button
                  type="button"
                  onClick={() => setNewTx({ ...newTx, isExpense: true })}
                  className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    newTx.isExpense ? 'bg-white dark:bg-zinc-800 shadow-2xs' : 'text-zinc-500'
                  }`}
                >
                  Expense
                </button>
                <button
                  type="button"
                  onClick={() => setNewTx({ ...newTx, isExpense: false })}
                  className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    !newTx.isExpense ? 'bg-white dark:bg-zinc-800 shadow-2xs' : 'text-zinc-500'
                  }`}
                >
                  Income / Inflow
                </button>
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-500 mb-1">
                  Description / Merchant
                </label>
                <input
                  type="text"
                  required
                  value={newTx.description}
                  onChange={(e) => setNewTx({ ...newTx, description: e.target.value })}
                  placeholder="e.g. Trader Joe's Market"
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-500 mb-1">
                  Tags (comma-separated)
                </label>
                <input
                  type="text"
                  value={newTx.tags}
                  onChange={(e) => setNewTx({ ...newTx, tags: e.target.value })}
                  placeholder="groceries, weekend"
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800"
                />
              </div>
              <button
                type="submit"
                disabled={createMutation.isPending}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
              >
                {createMutation.isPending ? 'Saving...' : 'Save Transaction'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
