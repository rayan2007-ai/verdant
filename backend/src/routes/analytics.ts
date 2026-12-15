import { Router, Response } from 'express';
import { prisma } from '../lib/prisma';
import { AuthRequest, requireAuth } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

function parseTags(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((t) => typeof t === 'string') : [];
  } catch {
    return [];
  }
}

interface PeriodMetrics {
  totalIncome: number;
  totalExpenses: number;
  netCashFlow: number;
  savingsRate: number;
  transactionCount: number;
}

function summarizeTransactions(
  txs: Array<{ amount: number; type: string; category: string }>
): PeriodMetrics {
  let totalIncome = 0;
  let totalExpenses = 0;

  for (const tx of txs) {
    if (tx.type === 'TRANSFER' || tx.category === 'Transfers') continue;
    if (tx.amount > 0 || tx.type === 'INCOME') {
      totalIncome += Math.abs(tx.amount);
    } else {
      totalExpenses += Math.abs(tx.amount);
    }
  }

  const netCashFlow = totalIncome - totalExpenses;
  const savingsRate = totalIncome > 0 ? (netCashFlow / totalIncome) * 100 : 0;

  return {
    totalIncome: Math.round(totalIncome * 100) / 100,
    totalExpenses: Math.round(totalExpenses * 100) / 100,
    netCashFlow: Math.round(netCashFlow * 100) / 100,
    savingsRate: Math.round(savingsRate * 10) / 10,
    transactionCount: txs.length,
  };
}

router.get('/overview', async (req: AuthRequest, res: Response) => {
  const { startDate, endDate, accountId, compare } = req.query as Record<string, string | undefined>;

  const user = await prisma.user.findUnique({
    where: { id: req.userId },
    select: { savingsGoalPct: true, currency: true },
  });

  const whereBase = {
    userId: req.userId!,
    ...(accountId && accountId !== 'all' ? { accountId } : {}),
  };

  const now = new Date();
  const start = startDate
    ? new Date(`${startDate}T00:00:00.000Z`)
    : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
  const end = endDate
    ? new Date(`${endDate}T23:59:59.999Z`)
    : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999));

  const txs = await prisma.transaction.findMany({
    where: {
      ...whereBase,
      date: { gte: start, lte: end },
    },
    orderBy: { date: 'asc' },
  });

  const summary = summarizeTransactions(txs);

  // Previous period comparison
  let comparison: {
    incomeDeltaPct: number | null;
    expensesDeltaPct: number | null;
    netDeltaPct: number | null;
    savingsRateDeltaPts: number | null;
    previous: PeriodMetrics;
  } | null = null;

  if (compare !== 'false') {
    const spanMs = Math.max(24 * 60 * 60 * 1000, end.getTime() - start.getTime());
    const prevEnd = new Date(start.getTime() - 1);
    const prevStart = new Date(prevEnd.getTime() - spanMs);

    const prevTxs = await prisma.transaction.findMany({
      where: {
        ...whereBase,
        date: { gte: prevStart, lte: prevEnd },
      },
    });
    const prev = summarizeTransactions(prevTxs);
    const pctChange = (cur: number, old: number) =>
      old === 0 ? null : Math.round(((cur - old) / Math.abs(old)) * 1000) / 10;

    comparison = {
      incomeDeltaPct: pctChange(summary.totalIncome, prev.totalIncome),
      expensesDeltaPct: pctChange(summary.totalExpenses, prev.totalExpenses),
      netDeltaPct: pctChange(summary.netCashFlow, prev.netCashFlow),
      savingsRateDeltaPts:
        prev.totalIncome > 0 ? Math.round((summary.savingsRate - prev.savingsRate) * 10) / 10 : null,
      previous: prev,
    };
  }

  // Category & Subcategory Breakdown (Expenses only, excluding Transfers)
  const catMap = new Map<
    string,
    {
      category: string;
      amount: number;
      count: number;
      subCategories: Map<string, number>;
    }
  >();

  // Monthly timeseries
  const monthMap = new Map<string, { month: string; income: number; expenses: number; net: number }>();
  // Daily heatmap
  const heatmapMap = new Map<string, { date: string; amount: number; count: number }>();
  // Top merchants
  const merchantMap = new Map<
    string,
    { merchant: string; category: string; amount: number; count: number; isRecurring: boolean }
  >();
  // Tags set
  const tagCounts = new Map<string, number>();

  for (const tx of txs) {
    const dateStr = tx.date.toISOString().slice(0, 10);
    const monthKey = dateStr.slice(0, 7);

    for (const t of parseTags(tx.tags)) {
      tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
    }

    if (tx.type === 'TRANSFER' || tx.category === 'Transfers') continue;

    if (!monthMap.has(monthKey)) {
      monthMap.set(monthKey, { month: monthKey, income: 0, expenses: 0, net: 0 });
    }
    const mEntry = monthMap.get(monthKey)!;

    if (tx.amount > 0 || tx.type === 'INCOME') {
      const val = Math.abs(tx.amount);
      mEntry.income += val;
      mEntry.net += val;
    } else {
      const val = Math.abs(tx.amount);
      mEntry.expenses += val;
      mEntry.net -= val;

      // Category aggregation
      if (!catMap.has(tx.category)) {
        catMap.set(tx.category, {
          category: tx.category,
          amount: 0,
          count: 0,
          subCategories: new Map(),
        });
      }
      const c = catMap.get(tx.category)!;
      c.amount += val;
      c.count += 1;
      c.subCategories.set(tx.subCategory, (c.subCategories.get(tx.subCategory) || 0) + val);

      // Heatmap
      if (!heatmapMap.has(dateStr)) {
        heatmapMap.set(dateStr, { date: dateStr, amount: 0, count: 0 });
      }
      const h = heatmapMap.get(dateStr)!;
      h.amount += val;
      h.count += 1;

      // Merchants
      const mKey = tx.merchant || tx.normalizedMerchant || 'Unknown';
      if (!merchantMap.has(mKey)) {
        merchantMap.set(mKey, {
          merchant: mKey,
          category: tx.category,
          amount: 0,
          count: 0,
          isRecurring: tx.isRecurring,
        });
      }
      const merch = merchantMap.get(mKey)!;
      merch.amount += val;
      merch.count += 1;
      if (tx.isRecurring) merch.isRecurring = true;
    }
  }

  const categoryBreakdown = Array.from(catMap.values())
    .map((c) => ({
      category: c.category,
      amount: Math.round(c.amount * 100) / 100,
      percentage:
        summary.totalExpenses > 0
          ? Math.round((c.amount / summary.totalExpenses) * 1000) / 10
          : 0,
      count: c.count,
      subCategories: Array.from(c.subCategories.entries())
        .map(([name, amt]) => ({ name, amount: Math.round(amt * 100) / 100 }))
        .sort((a, b) => b.amount - a.amount),
    }))
    .sort((a, b) => b.amount - a.amount);

  const cashFlowSeries = Array.from(monthMap.values())
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((m) => ({
      month: m.month,
      income: Math.round(m.income * 100) / 100,
      expenses: Math.round(m.expenses * 100) / 100,
      net: Math.round(m.net * 100) / 100,
    }));

  // Waterfall: Income -> Top Categories -> Other Expenses -> Net Savings
  const waterfall: Array<{ name: string; value: number; start: number; end: number; kind: 'income' | 'expense' | 'net' }> = [];
  let running = summary.totalIncome;
  waterfall.push({
    name: 'Total Income',
    value: summary.totalIncome,
    start: 0,
    end: summary.totalIncome,
    kind: 'income',
  });

  const topCats = categoryBreakdown.slice(0, 5);
  const restCatsTotal = categoryBreakdown.slice(5).reduce((s, c) => s + c.amount, 0);

  for (const cat of topCats) {
    const next = Math.round((running - cat.amount) * 100) / 100;
    waterfall.push({
      name: cat.category,
      value: -cat.amount,
      start: Math.min(running, next),
      end: Math.max(running, next),
      kind: 'expense',
    });
    running = next;
  }

  if (restCatsTotal > 0) {
    const roundedRest = Math.round(restCatsTotal * 100) / 100;
    const next = Math.round((running - roundedRest) * 100) / 100;
    waterfall.push({
      name: 'Other Spend',
      value: -roundedRest,
      start: Math.min(running, next),
      end: Math.max(running, next),
      kind: 'expense',
    });
    running = next;
  }

  waterfall.push({
    name: 'Net Cash Flow',
    value: summary.netCashFlow,
    start: Math.min(0, summary.netCashFlow),
    end: Math.max(0, summary.netCashFlow),
    kind: 'net',
  });

  const topMerchants = Array.from(merchantMap.values())
    .map((m) => ({
      ...m,
      amount: Math.round(m.amount * 100) / 100,
      avgAmount: Math.round((m.amount / m.count) * 100) / 100,
    }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 8);

  const heatmap = Array.from(heatmapMap.values())
    .map((h) => ({ ...h, amount: Math.round(h.amount * 100) / 100 }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const accounts = await prisma.account.findMany({
    where: { userId: req.userId },
    select: { id: true, name: true, type: true, balance: true, color: true, institution: true },
  });

  const totalAssets = accounts
    .filter((a) => a.type !== 'CREDIT')
    .reduce((s, a) => s + a.balance, 0);
  const totalLiabilities = accounts
    .filter((a) => a.type === 'CREDIT')
    .reduce((s, a) => s + Math.abs(Math.min(0, a.balance)), 0);

  res.json({
    period: {
      startDate: start.toISOString().slice(0, 10),
      endDate: end.toISOString().slice(0, 10),
    },
    savingsGoalPct: user?.savingsGoalPct ?? 20,
    currency: user?.currency ?? 'USD',
    summary,
    comparison,
    netWorth: {
      totalAssets: Math.round(totalAssets * 100) / 100,
      totalLiabilities: Math.round(totalLiabilities * 100) / 100,
      netWorth: Math.round((totalAssets - totalLiabilities) * 100) / 100,
    },
    categoryBreakdown,
    cashFlowSeries,
    waterfall,
    topMerchants,
    heatmap,
    availableTags: Array.from(tagCounts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count),
  });
});

export default router;
