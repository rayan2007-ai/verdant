import { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Leaf, Lock, ShieldCheck, Sparkles, UploadCloud } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';

export function AuthView() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [error, setError] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const onAuthSuccess = (data: { user: unknown }) => {
    queryClient.setQueryData(['auth', 'me'], data);
    queryClient.invalidateQueries();
  };

  const loginMutation = useMutation({
    mutationFn: api.auth.login,
    onSuccess: onAuthSuccess,
    onError: (err: Error) => setError(err.message),
  });

  const registerMutation = useMutation({
    mutationFn: api.auth.register,
    onSuccess: onAuthSuccess,
    onError: (err: Error) => setError(err.message),
  });

  const demoMutation = useMutation({
    mutationFn: api.auth.demo,
    onSuccess: onAuthSuccess,
    onError: (err: Error) => setError(err.message),
  });

  const isBusy = loginMutation.isPending || registerMutation.isPending || demoMutation.isPending;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (mode === 'login') {
      loginMutation.mutate({ email, password });
    } else {
      registerMutation.mutate({ name, email, password, currency });
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#0D110F] text-zinc-900 dark:text-zinc-100 flex flex-col lg:flex-row">
      {/* Editorial Left Showcase */}
      <div className="lg:w-[54%] relative overflow-hidden bg-emerald-950 text-stone-100 p-8 sm:p-12 lg:p-16 flex flex-col justify-between">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-35"
          style={{
            background:
              'radial-gradient(circle at 18% 20%, rgba(16, 185, 129, 0.42), transparent 45%), radial-gradient(circle at 82% 78%, rgba(217, 119, 6, 0.25), transparent 50%)',
          }}
        />

        <div className="relative z-10 flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300">
            <Leaf className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xl font-bold tracking-tight">Verdant</span>
            <span className="ml-2 text-xs uppercase tracking-widest text-emerald-300/80 font-medium">
              Wealth Studio
            </span>
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="relative z-10 my-10 lg:my-0 max-w-xl"
        >
          <p className="text-xs uppercase tracking-[0.2em] text-emerald-300 font-semibold mb-4">
            Personal Finance Analyzer
          </p>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.1] text-white mb-6">
            Clarity across every statement, merchant, and dollar.
          </h1>
          <p className="text-stone-300 text-base sm:text-lg leading-relaxed mb-8">
            Drop CSV, Excel, OFX/QFX, or PDF statements from Chase, Bank of America, Citi, Wells Fargo, or Capital One.
            Categorize intelligently, catch duplicates, and visualize your true cash flow.
          </p>

          {/* Mini editorial metric preview */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="rounded-2xl bg-white/5 border border-white/10 backdrop-blur-sm p-4">
              <div className="flex items-center gap-2 text-emerald-300 text-xs font-medium mb-1">
                <UploadCloud className="w-3.5 h-3.5" />
                Multi-Bank Parser
              </div>
              <p className="text-sm text-stone-200 font-medium">PDF, CSV, XLSX, OFX</p>
            </div>
            <div className="rounded-2xl bg-white/5 border border-white/10 backdrop-blur-sm p-4">
              <div className="flex items-center gap-2 text-amber-300 text-xs font-medium mb-1">
                <Sparkles className="w-3.5 h-3.5" />
                Smart Learning
              </div>
              <p className="text-sm text-stone-200 font-medium">Learns from your edits</p>
            </div>
            <div className="rounded-2xl bg-white/5 border border-white/10 backdrop-blur-sm p-4">
              <div className="flex items-center gap-2 text-teal-300 text-xs font-medium mb-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                Deduplication
              </div>
              <p className="text-sm text-stone-200 font-medium">Zero double-counting</p>
            </div>
          </div>
        </motion.div>

        <div className="relative z-10 flex items-center gap-2 text-xs text-stone-400">
          <Lock className="w-3.5 h-3.5 text-emerald-400" />
          <span>Local-first SQLite / Prisma persistence with httpOnly JWT session cookies</span>
        </div>
      </div>

      {/* Auth Form Right Column */}
      <div className="lg:w-[46%] flex items-center justify-center p-6 sm:p-12">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1 }}
          className="w-full max-w-md"
        >
          <div className="rounded-3xl bg-white dark:bg-[#151A17] border border-stone-200/80 dark:border-zinc-800 shadow-xl shadow-stone-900/5 p-7 sm:p-9">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-2xl font-bold tracking-tight">
                  {mode === 'login' ? 'Welcome back' : 'Create your ledger'}
                </h2>
                <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
                  {mode === 'login'
                    ? 'Sign in to view your accounts and statements'
                    : 'Start analyzing your personal cash flow'}
                </p>
              </div>
            </div>

            {/* Demo CTA */}
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                setError(null);
                demoMutation.mutate();
              }}
              className="w-full mb-6 group relative flex items-center justify-between px-4 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm transition-all shadow-sm hover:shadow-md disabled:opacity-60 cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Sparkles className="w-4 h-4 text-emerald-200" />
                <span>
                  {demoMutation.isPending ? 'Preparing Demo Workspace...' : 'Explore Live Demo Workspace'}
                </span>
              </span>
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
            </button>

            <div className="relative flex py-2 items-center mb-6">
              <div className="flex-grow border-t border-stone-200 dark:border-zinc-800" />
              <span className="flex-shrink mx-3 text-xs uppercase tracking-wider text-zinc-400">
                or continue with email
              </span>
              <div className="flex-grow border-t border-stone-200 dark:border-zinc-800" />
            </div>

            {/* Mode tabs */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-stone-100 dark:bg-zinc-900 mb-5">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`py-2 text-sm font-medium rounded-lg transition-all cursor-pointer ${
                  mode === 'login'
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`py-2 text-sm font-medium rounded-lg transition-all cursor-pointer ${
                  mode === 'register'
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                Register
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-4 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-sm text-rose-700 dark:text-rose-300"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Morgan"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
                />
              </div>

              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                    Primary Currency
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
                  >
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="GBP">GBP (£)</option>
                    <option value="CAD">CAD (C$)</option>
                    <option value="INR">INR (₹)</option>
                  </select>
                </div>
              )}

              <button
                type="submit"
                disabled={isBusy}
                className="w-full py-2.5 rounded-xl bg-zinc-900 dark:bg-stone-100 text-white dark:text-zinc-900 font-semibold text-sm hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer"
              >
                {mode === 'login'
                  ? loginMutation.isPending
                    ? 'Signing in...'
                    : 'Sign In'
                  : registerMutation.isPending
                    ? 'Creating account...'
                    : 'Create Account'}
              </button>
            </form>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
