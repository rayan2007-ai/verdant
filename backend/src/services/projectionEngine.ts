import { prisma } from '../lib/prisma';
import { generateWasteInsights } from './insightsEngine';

export interface BaselineStats {
  currency: string;
  liquidBalance: number; // Checking + Savings
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  avgMonthlyIncome: number;
  avgMonthlyExpenses: number;
  avgMonthlyNet: number;
  netStdDev: number;
  coreMonthlyExpenses: number;
  savingsRatePct: number;
  emergencyFundTargetMonths: number;
  recommendedMonthlySavings: number;
}

export async function computeUserBaseline(userId: string): Promise<BaselineStats> {
  const sixMonthsAgo = new Date();
  sixMonthsAgo.setUTCMonth(sixMonthsAgo.getUTCMonth() - 6);

  const [user, accounts, transactions, debts, insights] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { currency: true, emergencyFundMonths: true },
    }),
    prisma.account.findMany({ where: { userId } }),
    prisma.transaction.findMany({
      where: { userId, date: { gte: sixMonthsAgo } },
      orderBy: { date: 'asc' },
    }),
    prisma.debtItem.findMany({ where: { userId } }),
    generateWasteInsights(userId),
  ]);

  const liquidBalance = accounts
    .filter((a) => a.type === 'CHECKING' || a.type === 'SAVINGS')
    .reduce((s, a) => s + a.balance, 0);

  const totalAssets = accounts
    .filter((a) => a.type !== 'CREDIT')
    .reduce((s, a) => s + a.balance, 0);

  const accountCreditDebt = accounts
    .filter((a) => a.type === 'CREDIT')
    .reduce((s, a) => s + Math.abs(Math.min(0, a.balance)), 0);

  const extraDebtTotal = debts.reduce((s, d) => s + d.balance, 0);
  // Use max of extraDebtTotal or accountCreditDebt to avoid double-counting if user tracks credit card in Debts
  const totalLiabilities = Math.max(accountCreditDebt, extraDebtTotal);

  const monthBuckets = new Map<string, { income: number; expenses: number; core: number }>();
  for (const tx of transactions) {
    if (tx.type === 'TRANSFER' || tx.category === 'Transfers') continue;
    const m = tx.date.toISOString().slice(0, 7);
    if (!monthBuckets.has(m)) monthBuckets.set(m, { income: 0, expenses: 0, core: 0 });
    const b = monthBuckets.get(m)!;
    if (tx.amount > 0 || tx.type === 'INCOME') {
      b.income += Math.abs(tx.amount);
    } else {
      const abs = Math.abs(tx.amount);
      b.expenses += abs;
      if (['Housing', 'Food', 'Transport', 'Healthcare'].includes(tx.category)) {
        b.core += abs;
      }
    }
  }

  const months = Array.from(monthBuckets.values());
  const n = Math.max(1, months.length);
  const avgMonthlyIncome = months.reduce((s, m) => s + m.income, 0) / n;
  const avgMonthlyExpenses = months.reduce((s, m) => s + m.expenses, 0) / n;
  const avgMonthlyNet = avgMonthlyIncome - avgMonthlyExpenses;
  const coreMonthlyExpenses = Math.max(1000, months.reduce((s, m) => s + m.core, 0) / n);

  const nets = months.map((m) => m.income - m.expenses);
  const variance =
    nets.length > 1
      ? nets.reduce((s, val) => s + Math.pow(val - avgMonthlyNet, 2), 0) / (nets.length - 1)
      : Math.pow(Math.max(300, Math.abs(avgMonthlyNet) * 0.25), 2);
  const netStdDev = Math.sqrt(variance);

  const savingsRatePct =
    avgMonthlyIncome > 0 ? Math.round((avgMonthlyNet / avgMonthlyIncome) * 1000) / 10 : 0;

  return {
    currency: user?.currency || 'USD',
    liquidBalance: Math.round(liquidBalance * 100) / 100,
    totalAssets: Math.round(totalAssets * 100) / 100,
    totalLiabilities: Math.round(totalLiabilities * 100) / 100,
    netWorth: Math.round((totalAssets - totalLiabilities) * 100) / 100,
    avgMonthlyIncome: Math.round(avgMonthlyIncome * 100) / 100,
    avgMonthlyExpenses: Math.round(avgMonthlyExpenses * 100) / 100,
    avgMonthlyNet: Math.round(avgMonthlyNet * 100) / 100,
    netStdDev: Math.round(netStdDev * 100) / 100,
    coreMonthlyExpenses: Math.round(coreMonthlyExpenses * 100) / 100,
    savingsRatePct,
    emergencyFundTargetMonths: user?.emergencyFundMonths ?? 6,
    recommendedMonthlySavings: insights.totalPotentialMonthlySavings,
  };
}

export interface WishlistSimulationResult {
  affordabilityScore: number; // 0-100
  affordabilityGrade: 'GREEN' | 'YELLOW' | 'RED';
  headline: string;
  targetMonthIndex: number;
  optimalMonthIndex: number;
  optimalMonthLabel: string;
  projectedBalanceAtPurchase: number;
  safetyBufferFloor: number;
  purchaseMonthSavingsRatePct: number;
  baselineSavingsRatePct: number;
  timeline: Array<{
    monthOffset: number;
    monthLabel: string;
    baselineBalance: number;
    withPurchaseBalance: number;
  }>;
  tradeOffs: {
    emergencyFundMonthsEquivalent: number;
    fiveYearInvestedAt7Pct: number;
    percentOfAnnualSurplus: number;
    equivalentCoffees: number;
  };
}

export function simulateWishlistPurchase(
  baseline: BaselineStats,
  item: { name: string; estimatedCost: number; targetDate: string; priority?: string }
): WishlistSimulationResult {
  const now = new Date();
  const target = new Date(item.targetDate);
  const rawDiff =
    (target.getUTCFullYear() - now.getUTCFullYear()) * 12 +
    (target.getUTCMonth() - now.getUTCMonth());
  const targetMonthIndex = Math.max(0, Math.min(24, Number.isNaN(rawDiff) ? 3 : rawDiff));

  const safetyBufferFloor = Math.round(baseline.coreMonthlyExpenses * 3);
  const horizon = Math.max(12, targetMonthIndex + 4);

  const timeline: WishlistSimulationResult['timeline'] = [];
  let projectedBalanceAtPurchase = baseline.liquidBalance;

  for (let m = 0; m <= horizon; m++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + m, 1));
    const label = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
    const baseBal = Math.round((baseline.liquidBalance + baseline.avgMonthlyNet * m) * 100) / 100;
    const withPurchase =
      Math.round((baseBal - (m >= targetMonthIndex ? item.estimatedCost : 0)) * 100) / 100;

    if (m === targetMonthIndex) {
      projectedBalanceAtPurchase = withPurchase;
    }

    timeline.push({
      monthOffset: m,
      monthLabel: label,
      baselineBalance: baseBal,
      withPurchaseBalance: withPurchase,
    });
  }

  // Optimal month: earliest month where liquidBalance + net*m - cost >= safetyBufferFloor
  let optimalMonthIndex = targetMonthIndex;
  for (let m = 0; m <= 24; m++) {
    const postPurchase = baseline.liquidBalance + baseline.avgMonthlyNet * m - item.estimatedCost;
    if (postPurchase >= safetyBufferFloor) {
      optimalMonthIndex = m;
      break;
    }
    if (m === 24) optimalMonthIndex = 24;
  }

  const optDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + optimalMonthIndex, 1));
  const optimalMonthLabel = optDate.toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

  // Compute affordability score (0-100)
  let score = 55;
  if (projectedBalanceAtPurchase >= safetyBufferFloor) score += 25;
  else if (projectedBalanceAtPurchase >= baseline.coreMonthlyExpenses) score += 5;
  else score -= 35;

  const monthsOfSurplusRequired =
    baseline.avgMonthlyNet > 0 ? item.estimatedCost / baseline.avgMonthlyNet : 99;
  if (monthsOfSurplusRequired <= Math.max(1, targetMonthIndex)) score += 20;
  else if (monthsOfSurplusRequired <= targetMonthIndex + 2) score += 5;
  else score -= 20;

  if (baseline.avgMonthlyNet <= 0) score -= 25;
  score = Math.max(5, Math.min(98, Math.round(score)));

  const affordabilityGrade: 'GREEN' | 'YELLOW' | 'RED' =
    score >= 70 ? 'GREEN' : score >= 45 ? 'YELLOW' : 'RED';

  const headline =
    affordabilityGrade === 'GREEN'
      ? `Comfortably affordable by your target date while keeping your 3-month emergency buffer intact.`
      : affordabilityGrade === 'YELLOW'
        ? `Affordable, though it dips slightly into your target safety buffer. Optimal timing: ${optimalMonthLabel}.`
        : `Strains cash flow at target date. Waiting until ${optimalMonthLabel} or applying Phase 2 savings is recommended.`;

  const purchaseMonthNet = baseline.avgMonthlyNet - item.estimatedCost;
  const purchaseMonthSavingsRatePct =
    baseline.avgMonthlyIncome > 0
      ? Math.round((purchaseMonthNet / baseline.avgMonthlyIncome) * 1000) / 10
      : 0;

  return {
    affordabilityScore: score,
    affordabilityGrade,
    headline,
    targetMonthIndex,
    optimalMonthIndex,
    optimalMonthLabel,
    projectedBalanceAtPurchase,
    safetyBufferFloor,
    purchaseMonthSavingsRatePct,
    baselineSavingsRatePct: baseline.savingsRatePct,
    timeline,
    tradeOffs: {
      emergencyFundMonthsEquivalent:
        Math.round((item.estimatedCost / baseline.coreMonthlyExpenses) * 100) / 100,
      fiveYearInvestedAt7Pct: Math.round(item.estimatedCost * Math.pow(1.07, 5)),
      percentOfAnnualSurplus:
        baseline.avgMonthlyNet > 0
          ? Math.round((item.estimatedCost / (baseline.avgMonthlyNet * 12)) * 1000) / 10
          : 100,
      equivalentCoffees: Math.round(item.estimatedCost / 6.5),
    },
  };
}

export function buildMultiScenarioProjections(
  baseline: BaselineStats,
  wishlistItems: Array<{ id: string; name: string; estimatedCost: number; targetDate: Date; status: string }>,
  custom: {
    horizonMonths: number;
    incomeDeltaMonthly: number;
    expenseReductionPct: number;
    extraSavingsMonthly: number;
    appliedSavingsMonthly: number;
    includeWishlistIds: string[];
  }
) {
  const now = new Date();
  const horizon = [3, 6, 12, 24].includes(custom.horizonMonths) ? custom.horizonMonths : 12;

  const activeWishlist = wishlistItems.filter((w) => w.status === 'PLANNED');
  const wishlistMonthOffsets = activeWishlist.map((w) => {
    const diff =
      (w.targetDate.getUTCFullYear() - now.getUTCFullYear()) * 12 +
      (w.targetDate.getUTCMonth() - now.getUTCMonth());
    return {
      id: w.id,
      cost: w.estimatedCost,
      monthOffset: Math.max(1, Math.min(horizon, diff)),
    };
  });

  const customMonthlyNet =
    baseline.avgMonthlyNet +
    custom.incomeDeltaMonthly +
    baseline.avgMonthlyExpenses * (custom.expenseReductionPct / 100) +
    custom.extraSavingsMonthly +
    custom.appliedSavingsMonthly;

  const recMonthlyNet = baseline.avgMonthlyNet + baseline.recommendedMonthlySavings;

  const points: Array<{
    monthOffset: number;
    monthLabel: string;
    baseline: number;
    baselineLow: number;
    baselineHigh: number;
    withWishlist: number;
    withRecommendations: number;
    customScenario: number;
  }> = [];

  let cumWishlistCost = 0;
  let cumCustomWishlistCost = 0;

  for (let m = 0; m <= horizon; m++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + m, 1));
    const label = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });

    if (m > 0) {
      for (const w of wishlistMonthOffsets) {
        if (w.monthOffset === m) {
          cumWishlistCost += w.cost;
          if (custom.includeWishlistIds.length === 0 || custom.includeWishlistIds.includes(w.id)) {
            cumCustomWishlistCost += w.cost;
          }
        }
      }
    }

    const base = baseline.liquidBalance + baseline.avgMonthlyNet * m;
    const band = 0.8 * baseline.netStdDev * Math.sqrt(m);

    points.push({
      monthOffset: m,
      monthLabel: label,
      baseline: Math.round(base),
      baselineLow: Math.round(base - band),
      baselineHigh: Math.round(base + band),
      withWishlist: Math.round(base - cumWishlistCost),
      withRecommendations: Math.round(baseline.liquidBalance + recMonthlyNet * m),
      customScenario: Math.round(baseline.liquidBalance + customMonthlyNet * m - cumCustomWishlistCost),
    });
  }

  return {
    horizonMonths: horizon,
    customMonthlyNet: Math.round(customMonthlyNet * 100) / 100,
    points,
  };
}

interface DebtInput {
  id: string;
  name: string;
  balance: number;
  apr: number;
  minPayment: number;
}

function runSingleDebtStrategy(
  debtsInput: DebtInput[],
  extraMonthly: number,
  strategy: 'AVALANCHE' | 'SNOWBALL'
) {
  const active = debtsInput
    .filter((d) => d.balance > 0)
    .map((d) => ({ ...d, remaining: d.balance }));

  if (active.length === 0) {
    return {
      strategy,
      monthsToPayoff: 0,
      totalInterestPaid: 0,
      totalPaid: 0,
      payoffOrder: [] as Array<{ name: string; payoffMonth: number }>,
      curve: [{ month: 0, balance: 0 }],
    };
  }

  const ordered = [...active].sort((a, b) =>
    strategy === 'AVALANCHE' ? b.apr - a.apr : a.balance - b.balance
  );

  const totalInitial = ordered.reduce((s, d) => s + d.remaining, 0);
  const totalMinPool = ordered.reduce((s, d) => s + d.minPayment, 0);
  const monthlyBudget = totalMinPool + Math.max(0, extraMonthly);

  const curve: Array<{ month: number; balance: number }> = [
    { month: 0, balance: Math.round(totalInitial * 100) / 100 },
  ];
  const payoffOrder: Array<{ name: string; payoffMonth: number }> = [];

  let month = 0;
  let totalInterestPaid = 0;
  let totalPaid = 0;
  const MAX_MONTHS = 360;

  while (ordered.some((d) => d.remaining > 0.01) && month < MAX_MONTHS) {
    month++;
    // 1. Accrue monthly interest
    for (const d of ordered) {
      if (d.remaining <= 0) continue;
      const interest = (d.remaining * (d.apr / 100)) / 12;
      d.remaining += interest;
      totalInterestPaid += interest;
    }

    // 2. Pay minimum on every active debt first
    let budgetLeft = monthlyBudget;
    for (const d of ordered) {
      if (d.remaining <= 0) continue;
      const pay = Math.min(d.remaining, d.minPayment, budgetLeft);
      d.remaining -= pay;
      budgetLeft -= pay;
      totalPaid += pay;
      if (d.remaining <= 0.01) {
        d.remaining = 0;
        if (!payoffOrder.some((p) => p.name === d.name)) {
          payoffOrder.push({ name: d.name, payoffMonth: month });
        }
      }
    }

    // 3. Roll remaining budget (freed minimums + extraMonthly) onto priority target
    for (const d of ordered) {
      if (d.remaining <= 0 || budgetLeft <= 0) continue;
      const extra = Math.min(d.remaining, budgetLeft);
      d.remaining -= extra;
      budgetLeft -= extra;
      totalPaid += extra;
      if (d.remaining <= 0.01) {
        d.remaining = 0;
        if (!payoffOrder.some((p) => p.name === d.name)) {
          payoffOrder.push({ name: d.name, payoffMonth: month });
        }
      }
    }

    const totalRemaining = ordered.reduce((s, d) => s + d.remaining, 0);
    curve.push({ month, balance: Math.round(totalRemaining * 100) / 100 });
  }

  return {
    strategy,
    monthsToPayoff: month,
    totalInterestPaid: Math.round(totalInterestPaid * 100) / 100,
    totalPaid: Math.round(totalPaid * 100) / 100,
    payoffOrder,
    curve,
  };
}

export function simulateDebtPayoff(debts: DebtInput[], extraMonthly: number) {
  const avalanche = runSingleDebtStrategy(debts, extraMonthly, 'AVALANCHE');
  const snowball = runSingleDebtStrategy(debts, extraMonthly, 'SNOWBALL');

  const maxMonths = Math.max(avalanche.curve.length, snowball.curve.length);
  const comparisonCurve: Array<{ month: number; avalanche: number; snowball: number }> = [];
  for (let i = 0; i < maxMonths; i++) {
    comparisonCurve.push({
      month: i,
      avalanche: avalanche.curve[i]?.balance ?? 0,
      snowball: snowball.curve[i]?.balance ?? 0,
    });
  }

  return {
    avalanche,
    snowball,
    interestSavedWithAvalanche:
      Math.round((snowball.totalInterestPaid - avalanche.totalInterestPaid) * 100) / 100,
    monthsSavedWithAvalanche: snowball.monthsToPayoff - avalanche.monthsToPayoff,
    comparisonCurve,
  };
}
