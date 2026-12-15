import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Landmark,
  Plus,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatCurrency, formatDateShort, getCategoryColor } from '../lib/format';
import type { ParsedTransactionRow, StatementParseResult } from '../types';
import { useAppStore } from '../store/useAppStore';

const SAMPLE_CHASE_CSV = `Details,Posting Date,Description,Amount,Type,Balance,Check or Slip #
CREDIT,12/01/2026,"ACME CORP PAYROLL DIRECT DEP",3450.00,ACH_CREDIT,9450.00,
DEBIT,12/02/2026,"TRADER JOES #104",-92.35,DEBIT_CARD,9357.65,
DEBIT,12/03/2026,"BLUE BOTTLE COFFEE",-7.50,DEBIT_CARD,9350.15,
DEBIT,12/04/2026,"NETFLIX.COM STREAMING",-22.99,ACH_DEBIT,9327.16,
DEBIT,12/06/2026,"DOORDASH*RAMEN HOUSE",-38.40,DEBIT_CARD,9288.76,
DEBIT,12/08/2026,"CONED ELECTRIC UTILITY",-126.80,ACH_DEBIT,9161.96,
DEBIT,12/10/2026,"UBER TRIP HELP.UBER.COM",-26.15,DEBIT_CARD,9135.81,
DEBIT,12/12/2026,"WHOLE FOODS MARKET",-114.20,DEBIT_CARD,9021.61,
`;

export function StatementUpload() {
  const queryClient = useQueryClient();
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [targetAccountId, setTargetAccountId] = useState<string>('');
  const [updateBalance, setUpdateBalance] = useState(true);
  const [parseResult, setParseResult] = useState<StatementParseResult | null>(null);
  const [editableRows, setEditableRows] = useState<Array<ParsedTransactionRow & { selected: boolean }>>([]);
  const [importSuccess, setImportSuccess] = useState<{ importedCount: number; skippedDuplicates: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [newAcctName, setNewAcctName] = useState('');
  const [showQuickAccount, setShowQuickAccount] = useState(false);

  const { data: accountsData } = useQuery({
    queryKey: ['accounts'],
    queryFn: api.accounts.list,
  });

  const { data: taxonomyData } = useQuery({
    queryKey: ['taxonomy'],
    queryFn: api.transactions.taxonomy,
  });

  const { data: historyData } = useQuery({
    queryKey: ['statements', 'history'],
    queryFn: api.statements.history,
  });

  const accounts = accountsData?.accounts || [];
  const taxonomy = taxonomyData?.taxonomy || {};
  const effectiveAccountId = targetAccountId || accounts[0]?.id || '';

  const parseMutation = useMutation({
    mutationFn: (file: File) => api.statements.parse(file, effectiveAccountId || undefined),
    onSuccess: (res) => {
      setErrorMsg(null);
      setImportSuccess(null);
      setParseResult(res);
      setEditableRows(
        res.transactions.map((t) => ({
          ...t,
          selected: !t.isDuplicate,
        }))
      );
    },
    onError: (err: Error) => {
      setErrorMsg(err.message);
    },
  });

  const quickAccountMutation = useMutation({
    mutationFn: () =>
      api.accounts.create({
        name: newAcctName.trim() || `${parseResult?.bankDetected || 'Bank'} Account`,
        institution: parseResult?.bankDetected.replace(/\s*\(.*\)/, '') || 'Bank',
        type: parseResult?.accountTypeSuggested || 'CHECKING',
        currency: parseResult?.currency || 'USD',
        balance: 0,
        lastFour: null,
        color: '#059669',
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      setTargetAccountId(res.account.id);
      setNewAcctName('');
      setShowQuickAccount(false);
    },
  });

  const importMutation = useMutation({
    mutationFn: () => {
      if (!parseResult || !effectiveAccountId) throw new Error('Select an account first');
      const selected = editableRows.filter((r) => r.selected);
      return api.statements.import({
        accountId: effectiveAccountId,
        fileName: parseResult.fileName,
        fileType: parseResult.fileType,
        bankDetected: parseResult.bankDetected,
        periodStart: parseResult.periodStart,
        periodEnd: parseResult.periodEnd,
        updateAccountBalance: updateBalance,
        transactions: selected.map((r) => ({
          date: r.date,
          description: r.description,
          merchant: r.merchant,
          amount: r.amount,
          type: r.type,
          category: r.category,
          subCategory: r.subCategory,
          balanceAfter: r.balanceAfter,
          confidence: r.confidence,
        })),
      });
    },
    onSuccess: (res) => {
      setImportSuccess({ importedCount: res.importedCount, skippedDuplicates: res.skippedDuplicates });
      setParseResult(null);
      setEditableRows([]);
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      queryClient.invalidateQueries({ queryKey: ['statements', 'history'] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    parseMutation.mutate(files[0]);
  };

  const handleLoadSample = () => {
    const file = new File([SAMPLE_CHASE_CSV], 'chase-checking-sample.csv', { type: 'text/csv' });
    parseMutation.mutate(file);
  };

  const selectedCount = editableRows.filter((r) => r.selected).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Statement Upload & Parser</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
            Drop CSV, Excel, OFX/QFX, or PDF statements. Auto-detects bank format, period, and duplicates.
          </p>
        </div>

        <button
          type="button"
          onClick={handleLoadSample}
          disabled={parseMutation.isPending}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-stone-100 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 hover:border-emerald-500/50 text-xs font-semibold transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          Try Sample Chase CSV
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 p-4 flex items-center justify-between gap-3 text-sm text-rose-700 dark:text-rose-300"
        >
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {importSuccess && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 p-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div className="text-sm">
              <span className="font-semibold text-emerald-900 dark:text-emerald-200">
                Imported {importSuccess.importedCount} transactions successfully!
              </span>{' '}
              {importSuccess.skippedDuplicates > 0 && (
                <span className="text-emerald-700 dark:text-emerald-300">
                  ({importSuccess.skippedDuplicates} duplicates skipped)
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
            >
              View Dashboard
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('transactions')}
              className="px-3.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold cursor-pointer"
            >
              Inspect Ledger
            </button>
          </div>
        </motion.div>
      )}

      {/* Drag & Drop Zone */}
      {!parseResult && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
          }}
          className={`rounded-3xl border-2 border-dashed p-8 sm:p-14 text-center transition-all cursor-pointer ${
            isDragging
              ? 'border-emerald-500 bg-emerald-500/10 scale-[1.01]'
              : 'border-stone-300 dark:border-zinc-700 bg-white dark:bg-[#151A17] hover:border-emerald-500/60'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls,.ofx,.qfx,.pdf"
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />

          <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-4">
            <UploadCloud className="w-7 h-7" />
          </div>

          <h2 className="text-lg font-bold mb-1">
            {parseMutation.isPending ? 'Parsing statement & checking duplicates...' : 'Drop your bank statement here'}
          </h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-lg mx-auto mb-6">
            Supports <span className="font-semibold text-zinc-700 dark:text-zinc-200">CSV, Excel (.xlsx), OFX/QFX, and PDF</span>.
            Auto-maps Chase, Bank of America, Wells Fargo, Citi, Capital One, and generic exports.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            {[
              { label: 'CSV / Generic', icon: FileSpreadsheet },
              { label: 'Excel (.xlsx)', icon: FileSpreadsheet },
              { label: 'OFX / QFX', icon: Landmark },
              { label: 'PDF Statement', icon: FileText },
            ].map((b) => (
              <span
                key={b.label}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-stone-100 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800"
              >
                <b.icon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                {b.label}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Preview & Import Review Stage */}
      {parseResult && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-3xl bg-white dark:bg-[#151A17] border border-stone-200 dark:border-zinc-800 shadow-sm overflow-hidden"
        >
          {/* Metadata Header */}
          <div className="p-5 sm:p-6 border-b border-stone-200 dark:border-zinc-800 bg-stone-50/70 dark:bg-zinc-900/50">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                    {parseResult.bankDetected}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-stone-200/80 dark:bg-zinc-800 text-xs font-num uppercase">
                    {parseResult.fileType} · {parseResult.currency}
                  </span>
                  {parseResult.periodStart && parseResult.periodEnd && (
                    <span className="text-xs text-zinc-500 dark:text-zinc-400 font-num">
                      {formatDateShort(parseResult.periodStart)} → {formatDateShort(parseResult.periodEnd)}
                    </span>
                  )}
                </div>
                <h2 className="text-lg font-bold">{parseResult.fileName}</h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Found {parseResult.totalRows} rows ·{' '}
                  {parseResult.duplicateCount > 0 ? (
                    <span className="text-amber-600 dark:text-amber-400 font-semibold">
                      {parseResult.duplicateCount} potential duplicates auto-unchecked
                    </span>
                  ) : (
                    <span className="text-emerald-600 dark:text-emerald-400">No duplicates detected</span>
                  )}
                </p>
              </div>

              {/* Target Account Selector */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-2">
                  <label className="text-xs font-semibold text-zinc-500">Target Account:</label>
                  <select
                    value={effectiveAccountId}
                    onChange={(e) => setTargetAccountId(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.type})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setShowQuickAccount(!showQuickAccount)}
                    title="Create a new account"
                    className="p-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 hover:border-emerald-500 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setParseResult(null);
                    setEditableRows([]);
                  }}
                  className="px-3.5 py-2 rounded-xl border border-stone-200 dark:border-zinc-800 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={selectedCount === 0 || importMutation.isPending || !effectiveAccountId}
                  onClick={() => importMutation.mutate()}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {importMutation.isPending ? 'Importing...' : `Import ${selectedCount} Selected`}
                </button>
              </div>
            </div>

            {showQuickAccount && (
              <div className="mt-4 pt-4 border-t border-stone-200 dark:border-zinc-800 flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={newAcctName}
                  onChange={(e) => setNewAcctName(e.target.value)}
                  placeholder={`e.g. ${parseResult.bankDetected} (${parseResult.accountTypeSuggested})`}
                  className="px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs w-64"
                />
                <button
                  type="button"
                  onClick={() => quickAccountMutation.mutate()}
                  disabled={quickAccountMutation.isPending}
                  className="px-3.5 py-1.5 rounded-xl bg-zinc-900 dark:bg-stone-100 text-white dark:text-zinc-900 text-xs font-semibold cursor-pointer"
                >
                  Create Account
                </button>
              </div>
            )}

            {parseResult.warnings.length > 0 && (
              <div className="mt-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>{parseResult.warnings.join(' ')}</div>
              </div>
            )}

            <div className="mt-3 flex items-center justify-between text-xs">
              <label className="inline-flex items-center gap-2 text-zinc-600 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={updateBalance}
                  onChange={(e) => setUpdateBalance(e.target.checked)}
                  className="rounded accent-emerald-600"
                />
                Update account balance after import
              </label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setEditableRows((rows) => rows.map((r) => ({ ...r, selected: true })))}
                  className="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setEditableRows((rows) => rows.map((r) => ({ ...r, selected: !r.isDuplicate })))
                  }
                  className="text-zinc-500 hover:underline cursor-pointer"
                >
                  Skip Duplicates
                </button>
              </div>
            </div>
          </div>

          {/* Preview Table */}
          <div className="overflow-x-auto max-h-[480px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-stone-50 dark:bg-zinc-900 border-b border-stone-200 dark:border-zinc-800 text-[11px] uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="py-3 px-4 w-10">Import</th>
                  <th className="py-3 px-3">Date</th>
                  <th className="py-3 px-3">Merchant & Raw Description</th>
                  <th className="py-3 px-3">Category</th>
                  <th className="py-3 px-3">Sub-Category</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-zinc-800/70">
                {editableRows.map((row, idx) => {
                  const subCats = taxonomy[row.category] || ['Uncategorized'];
                  return (
                    <tr
                      key={row.tempId}
                      className={`transition-colors ${
                        row.isDuplicate
                          ? 'bg-amber-50/40 dark:bg-amber-950/15 opacity-75'
                          : 'hover:bg-stone-50/70 dark:hover:bg-zinc-900/40'
                      }`}
                    >
                      <td className="py-2.5 px-4">
                        <input
                          type="checkbox"
                          checked={row.selected}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setEditableRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, selected: checked } : r))
                            );
                          }}
                          className="rounded accent-emerald-600 cursor-pointer"
                        />
                      </td>
                      <td className="py-2.5 px-3 font-num whitespace-nowrap text-zinc-600 dark:text-zinc-300">
                        {row.date}
                      </td>
                      <td className="py-2.5 px-3 max-w-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                            {row.merchant}
                          </span>
                          {row.isDuplicate && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-semibold shrink-0">
                              Duplicate
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-zinc-400 truncate">{row.description}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          value={row.category}
                          onChange={(e) => {
                            const nextCat = e.target.value;
                            const nextSubs = taxonomy[nextCat] || ['Uncategorized'];
                            setEditableRows((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? {
                                      ...r,
                                      category: nextCat,
                                      subCategory: nextSubs[0],
                                      type:
                                        nextCat === 'Transfers'
                                          ? 'TRANSFER'
                                          : nextCat === 'Income'
                                            ? 'INCOME'
                                            : 'EXPENSE',
                                    }
                                  : r
                              )
                            );
                          }}
                          className="px-2 py-1 rounded-lg bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs font-medium"
                          style={{ borderLeft: `3px solid ${getCategoryColor(row.category)}` }}
                        >
                          {Object.keys(taxonomy).map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          value={row.subCategory}
                          onChange={(e) => {
                            const nextSub = e.target.value;
                            setEditableRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, subCategory: nextSub } : r))
                            );
                          }}
                          className="px-2 py-1 rounded-lg bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs"
                        >
                          {subCats.map((sub) => (
                            <option key={sub} value={sub}>
                              {sub}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-num font-semibold whitespace-nowrap ${
                          row.amount >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-zinc-900 dark:text-zinc-100'
                        }`}
                      >
                        {row.amount >= 0 ? '+' : ''}
                        {formatCurrency(row.amount, parseResult.currency)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </motion.div>
      )}

      {/* Upload History */}
      <div className="rounded-3xl bg-white dark:bg-[#151A17] border border-stone-200/80 dark:border-zinc-800/90 p-5 sm:p-6 shadow-xs">
        <h2 className="text-base font-bold mb-1">Recent Statement Imports</h2>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-4">
          Audit trail of uploaded bank files and duplicate rejections
        </p>

        {!historyData?.uploads.length ? (
          <p className="text-xs text-zinc-400 py-4">No manual statements uploaded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-200 dark:border-zinc-800 text-[11px] uppercase tracking-wider text-zinc-400">
                <tr>
                  <th className="py-2.5 pr-4">File</th>
                  <th className="py-2.5 px-3">Bank Detected</th>
                  <th className="py-2.5 px-3">Account</th>
                  <th className="py-2.5 px-3">Imported</th>
                  <th className="py-2.5 pl-3 text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-zinc-800/70">
                {historyData.uploads.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 pr-4 font-semibold">{u.fileName}</td>
                    <td className="py-2.5 px-3 text-zinc-500 dark:text-zinc-400">{u.bankDetected}</td>
                    <td className="py-2.5 px-3">{u.account.name}</td>
                    <td className="py-2.5 px-3 font-num">
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                        +{u.importedRows}
                      </span>{' '}
                      {u.duplicateRows > 0 && (
                        <span className="text-zinc-400">({u.duplicateRows} dupes skipped)</span>
                      )}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-num text-zinc-400">
                      {formatDateShort(u.createdAt.slice(0, 10))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
