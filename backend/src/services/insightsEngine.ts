import { prisma } from '../lib/prisma';

// BLS Consumer Expenditure Survey national average monthly household benchmarks (USD)
const BLS_MONTHLY_BENCHMARKS: Record<string, { monthlyAvg: number; label: string }> = {
  Housing: { monthlyAvg: 2120, label: 'Housing & Utilities' },
  Food: { monthlyAvg: 832, label: 'Groceries & Dining' },
  Transport: { monthlyAvg: 1098, label: 'Transportation' },
  Healthcare: { monthlyAvg: 512, label: 'Healthcare' },
  Shopping: { monthlyAvg: 420, label: 'Apparel & Retail' },
  Entertainment: { monthlyAvg: 302, label: 'Entertainment' },
  Subscriptions: { monthlyAvg: 115, label: 'Digital Subscriptions' },
};

export interface AuditedSubscription {
  merchant: string;
  normalizedMerchant: string;
  category: string;
  subCategory: string;
  monthlyAmount: number;
  annualAmount: number;
  occurrences: number;
  lastCharged: string;
  typicalDay: number;
  flag: 'OK' | 'OVERLAPPING' | 'HIGH_COST' | 'ANNUAL_OPPORTUNITY';
  flagReason: string | null;
  estimatedMonthlySavings: number;
}

export interface InsightsResult {
  currency: string;
  monthsAnalyzed: number;
  subscriptions: AuditedSubscription[];
  subscriptionTotalMonthly: number;
  subscriptionTotalAnnual: number;
  latteFactor: {
    threshold: number;
    monthlyCount: number;
    monthlyCost: number;
    annualCost: number;
    tenYearInvestedAt7Pct: number;
    topMerchants: Array<{ merchant: string; count: number; total: number; avgTicket: number }>;
  };
  benchmarks: Array<{
    category: string;
    label: string;
    userMonthlyAvg: number;
    nationalMonthlyAvg: number;
    variancePct: number;
    status: 'UNDER' | 'ON_TRACK' | 'ABOVE';
  }>;
  anomalies: Array<{
    id: string;
    date: string;
    merchant: string;
    category: string;
    amount: number;
    categoryAvg: number;
    ratio: number;
    reason: string;
  }>;
  billNegotiations: Array<{
    merchant: string;
    subCategory: string;
    currentMonthly: number;
    estimatedSavingsMonthly: number;
    estimatedSavingsAnnual: number;
    suggestion: string;
  }>;
  cashFlowWarning: {
    status: 'HEALTHY' | 'TIGHT' | 'WARNING';
    liquidCheckingBalance: number;
    upcoming30DayBills: number;
    projectedBuffer: number;
    upcomingItems: Array<{ merchant: string; amount: number; expectedDay: number }>;
    message: string;
  };
  recommendations: Array<{
    id: string;
    title: string;
    description: string;
    category: string;
    impactType: 'CANCEL' | 'ANNUAL_SWITCH' | 'REDUCE_SPEND' | 'NEGOTIATE';
    monthlySavings: number;
    annualSavings: number;
  }>;
  totalPotentialMonthlySavings: number;
  totalPotentialAnnualSavings: number;
}

export async function generateWasteInsights(
  userId: string,
  latteThreshold = 20
): Promise<InsightsResult> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { currency: true },
  });
  const currency = user?.currency || 'USD';

  const sixMonthsAgo = new Date();
  sixMonthsAgo.setUTCMonth(sixMonthsAgo.getUTCMonth() - 6);

  const [transactions, accounts] = await Promise.all([
    prisma.transaction.findMany({
      where: {
        userId,
        date: { gte: sixMonthsAgo },
      },
      orderBy: { date: 'desc' },
    }),
    prisma.account.findMany({
      where: { userId },
      select: { id: true, type: true, balance: true, name: true },
    }),
  ]);

  const expenses = transactions.filter(
    (t) => t.type === 'EXPENSE' && t.amount < 0 && t.category !== 'Transfers'
  );

  // Distinct months in dataset
  const distinctMonths = new Set(expenses.map((t) => t.date.toISOString().slice(0, 7)));
  const monthsAnalyzed = Math.max(1, distinctMonths.size);

  // 1. Recurring & Subscription Auditor
  const byMerchant = new Map<string, typeof expenses>();
  for (const tx of expenses) {
    const key = tx.normalizedMerchant || tx.merchant.toLowerCase();
    if (!byMerchant.has(key)) byMerchant.set(key, []);
    byMerchant.get(key)!.push(tx);
  }

  const subscriptions: AuditedSubscription[] = [];
  for (const [normKey, txs] of byMerchant.entries()) {
    const uniqueMonths = new Set(txs.map((t) => t.date.toISOString().slice(0, 7)));
    const amounts = txs.map((t) => Math.abs(t.amount));
    const avg = amounts.reduce((s, a) => s + a, 0) / amounts.length;
    const maxDev = Math.max(...amounts.map((a) => Math.abs(a - avg)));
    const isSteadyAmount = avg > 0 && maxDev / avg <= 0.15;
    const isMarkedRecurring = txs.some((t) => t.isRecurring);

    if ((isMarkedRecurring || (uniqueMonths.size >= 2 && isSteadyAmount)) && avg > 0) {
      // Exclude Rent/Mortgage from discretionary subscription audit, keep in cash flow bills separately
      const sample = txs[0];
      if (sample.subCategory === 'Rent & Mortgage') continue;

      const avgDay = Math.round(
        txs.reduce((s, t) => s + t.date.getUTCDate(), 0) / txs.length
      );

      let flag: AuditedSubscription['flag'] = 'OK';
      let flagReason: string | null = null;
      let estimatedMonthlySavings = 0;

      if (sample.category === 'Subscriptions') {
        if (avg >= 100) {
          flag = 'HIGH_COST';
          flagReason = `High-tier recurring membership ($${avg.toFixed(0)}/mo)`;
          estimatedMonthlySavings = Math.round(avg * 0.5 * 100) / 100;
        } else if (avg >= 15) {
          flag = 'ANNUAL_OPPORTUNITY';
          flagReason = 'Eligible for ~16% annual billing discount or downgrade';
          estimatedMonthlySavings = Math.round(avg * 0.16 * 100) / 100;
        }
      }

      subscriptions.push({
        merchant: sample.merchant,
        normalizedMerchant: normKey,
        category: sample.category,
        subCategory: sample.subCategory,
        monthlyAmount: Math.round(avg * 100) / 100,
        annualAmount: Math.round(avg * 12 * 100) / 100,
        occurrences: txs.length,
        lastCharged: sample.date.toISOString().slice(0, 10),
        typicalDay: avgDay,
        flag,
        flagReason,
        estimatedMonthlySavings,
      });
    }
  }

  // Detect overlapping streaming/software subscriptions
  const streamingSubs = subscriptions.filter((s) => s.subCategory === 'Streaming & Media');
  if (streamingSubs.length > 1) {
    // Flag all beyond the first one as overlapping candidates
    streamingSubs
      .sort((a, b) => a.monthlyAmount - b.monthlyAmount)
      .slice(0, streamingSubs.length - 1)
      .forEach((s) => {
        s.flag = 'OVERLAPPING';
        s.flagReason = `Overlapping with ${streamingSubs.length - 1} other streaming service(s)`;
        s.estimatedMonthlySavings = s.monthlyAmount;
      });
  }

  const softwareSubs = subscriptions.filter(
    (s) => s.subCategory === 'Software & Cloud' && s.monthlyAmount >= 35
  );
  for (const s of softwareSubs) {
    s.flag = 'HIGH_COST';
    s.flagReason = `Premium software plan ($${s.monthlyAmount.toFixed(2)}/mo) — audit seat usage`;
    s.estimatedMonthlySavings = Math.round(s.monthlyAmount * 0.5 * 100) / 100;
  }

  subscriptions.sort((a, b) => b.monthlyAmount - a.monthlyAmount);

  const subOnly = subscriptions.filter((s) => s.category === 'Subscriptions');
  const subscriptionTotalMonthly = Math.round(
    subOnly.reduce((s, x) => s + x.monthlyAmount, 0) * 100
  ) / 100;
  const subscriptionTotalAnnual = Math.round(subscriptionTotalMonthly * 12 * 100) / 100;

  // 2. "Latte Factor" Calculator (small frequent discretionary treats <= threshold)
  const smallTxs = expenses.filter((t) => {
    const abs = Math.abs(t.amount);
    if (abs > latteThreshold || abs <= 0) return false;
    return (
      t.subCategory === 'Coffee & Cafes' ||
      t.subCategory === 'Bars & Bakery' ||
      t.subCategory === 'Delivery' ||
      (t.subCategory === 'Dining Out' && abs <= latteThreshold)
    );
  });

  const smallTotal = smallTxs.reduce((s, t) => s + Math.abs(t.amount), 0);
  const smallMonthlyCost = Math.round((smallTotal / monthsAnalyzed) * 100) / 100;
  const smallAnnualCost = Math.round(smallMonthlyCost * 12 * 100) / 100;
  // Future value of monthly annuity over 10 years at 7% annual return compounded monthly
  const r = 0.07 / 12;
  const n = 120;
  const tenYearInvestedAt7Pct = Math.round(
    smallMonthlyCost * ((Math.pow(1 + r, n) - 1) / r)
  );

  const smallMerchantMap = new Map<string, { merchant: string; count: number; total: number }>();
  for (const t of smallTxs) {
    const k = t.merchant;
    if (!smallMerchantMap.has(k)) smallMerchantMap.set(k, { merchant: k, count: 0, total: 0 });
    const entry = smallMerchantMap.get(k)!;
    entry.count += 1;
    entry.total += Math.abs(t.amount);
  }

  // 3. Category Benchmarks vs BLS averages
  const catTotals = new Map<string, number>();
  for (const t of expenses) {
    catTotals.set(t.category, (catTotals.get(t.category) || 0) + Math.abs(t.amount));
  }

  const benchmarks = Object.entries(BLS_MONTHLY_BENCHMARKS).map(([category, ref]) => {
    const userMonthlyAvg = Math.round(((catTotals.get(category) || 0) / monthsAnalyzed) * 100) / 100;
    const variancePct =
      Math.round(((userMonthlyAvg - ref.monthlyAvg) / ref.monthlyAvg) * 1000) / 10;
    const status: 'UNDER' | 'ON_TRACK' | 'ABOVE' =
      variancePct > 12 ? 'ABOVE' : variancePct < -10 ? 'UNDER' : 'ON_TRACK';
    return {
      category,
      label: ref.label,
      userMonthlyAvg,
      nationalMonthlyAvg: ref.monthlyAvg,
      variancePct,
      status,
    };
  });

  // 4. Anomaly Detection (transactions >= 2.2x category average & >= $75, excluding fixed rent)
  const catTxGroups = new Map<string, number[]>();
  for (const t of expenses) {
    if (t.subCategory === 'Rent & Mortgage') continue;
    if (!catTxGroups.has(t.category)) catTxGroups.set(t.category, []);
    catTxGroups.get(t.category)!.push(Math.abs(t.amount));
  }

  const catMean = new Map<string, number>();
  for (const [cat, vals] of catTxGroups.entries()) {
    catMean.set(cat, vals.reduce((s, v) => s + v, 0) / vals.length);
  }

  const anomalies: InsightsResult['anomalies'] = [];
  for (const t of expenses) {
    if (t.subCategory === 'Rent & Mortgage' || t.isRecurring) continue;
    const abs = Math.abs(t.amount);
    const mean = catMean.get(t.category) || 0;
    if (mean > 0 && abs >= 80 && abs / mean >= 2.1) {
      const ratio = Math.round((abs / mean) * 10) / 10;
      anomalies.push({
        id: t.id,
        date: t.date.toISOString().slice(0, 10),
        merchant: t.merchant,
        category: t.category,
        amount: Math.round(abs * 100) / 100,
        categoryAvg: Math.round(mean * 100) / 100,
        ratio,
        reason: `${ratio}x higher than your avg ${t.category} transaction`,
      });
    }
  }
  anomalies.sort((a, b) => b.amount - a.amount);

  // 5. Bill Negotiation Opportunities
  const billNegotiations: InsightsResult['billNegotiations'] = [];
  for (const s of subscriptions) {
    if (
      s.subCategory === 'Internet & Phone' ||
      s.subCategory === 'Utilities' ||
      s.subCategory === 'Insurance' ||
      (s.subCategory === 'Fitness & Wellness' && s.monthlyAmount >= 100)
    ) {
      const estPct = s.subCategory === 'Fitness & Wellness' ? 0.25 : 0.15;
      const estMonthly = Math.round(s.monthlyAmount * estPct * 100) / 100;
      billNegotiations.push({
        merchant: s.merchant,
        subCategory: s.subCategory,
        currentMonthly: s.monthlyAmount,
        estimatedSavingsMonthly: estMonthly,
        estimatedSavingsAnnual: Math.round(estMonthly * 12 * 100) / 100,
        suggestion:
          s.subCategory === 'Internet & Phone'
            ? 'Ask retention desk for promotional loyalty rate or bundle discount'
            : s.subCategory === 'Fitness & Wellness'
              ? 'Negotiate corporate wellness rate or switch to mid-tier membership'
              : 'Shop competing quotes or switch to auto-pay / annual discount',
      });
    }
  }

  // 6. Cash Flow Warning (Next 30 days recurring bills + rent vs Checking balance)
  const liquidCheckingBalance = Math.round(
    accounts
      .filter((a) => a.type === 'CHECKING')
      .reduce((s, a) => s + a.balance, 0) * 100
  ) / 100;

  // Include Rent/Mortgage in upcoming bills
  const rentTxs = expenses.filter((t) => t.subCategory === 'Rent & Mortgage');
  const upcomingItems: Array<{ merchant: string; amount: number; expectedDay: number }> = [];
  if (rentTxs.length > 0) {
    const rentAvg = Math.round(
      (rentTxs.reduce((s, t) => s + Math.abs(t.amount), 0) / rentTxs.length) * 100
    ) / 100;
    upcomingItems.push({
      merchant: rentTxs[0].merchant,
      amount: rentAvg,
      expectedDay: rentTxs[0].date.getUTCDate(),
    });
  }
  for (const s of subscriptions) {
    upcomingItems.push({
      merchant: s.merchant,
      amount: s.monthlyAmount,
      expectedDay: s.typicalDay,
    });
  }
  upcomingItems.sort((a, b) => a.expectedDay - b.expectedDay);

  const upcoming30DayBills = Math.round(
    upcomingItems.reduce((s, i) => s + i.amount, 0) * 100
  ) / 100;
  const projectedBuffer = Math.round((liquidCheckingBalance - upcoming30DayBills) * 100) / 100;
  const cashFlowStatus: 'HEALTHY' | 'TIGHT' | 'WARNING' =
    projectedBuffer < 500 ? 'WARNING' : projectedBuffer < 1500 ? 'TIGHT' : 'HEALTHY';

  const cashFlowMessage =
    cashFlowStatus === 'HEALTHY'
      ? `Checking balance covers your ${upcomingItems.length} recurring bills with a ${currency} ${projectedBuffer.toLocaleString()} buffer.`
      : cashFlowStatus === 'TIGHT'
        ? `Upcoming recurring bills leave a slim ${currency} ${projectedBuffer.toLocaleString()} checking buffer before next payroll.`
        : `Projected recurring bills exceed your current checking balance cushion — consider transferring from savings.`;

  // 7. Synthesize Actionable Recommendations
  const recommendations: InsightsResult['recommendations'] = [];

  for (const sub of subscriptions) {
    if (sub.flag === 'OVERLAPPING') {
      recommendations.push({
        id: `rec-cancel-${sub.normalizedMerchant}`,
        title: `Pause or cancel ${sub.merchant}`,
        description: `Overlapping streaming subscription ($${sub.monthlyAmount.toFixed(2)}/mo). Keep your primary platform and rotate monthly.`,
        category: sub.category,
        impactType: 'CANCEL',
        monthlySavings: sub.monthlyAmount,
        annualSavings: sub.annualAmount,
      });
    } else if (sub.flag === 'HIGH_COST') {
      recommendations.push({
        id: `rec-down-${sub.normalizedMerchant}`,
        title: `Audit ${sub.merchant} plan`,
        description: sub.flagReason || `Downgrade or share tier to save 50%.`,
        category: sub.category,
        impactType: 'REDUCE_SPEND',
        monthlySavings: sub.estimatedMonthlySavings,
        annualSavings: Math.round(sub.estimatedMonthlySavings * 12 * 100) / 100,
      });
    } else if (sub.flag === 'ANNUAL_OPPORTUNITY') {
      recommendations.push({
        id: `rec-annual-${sub.normalizedMerchant}`,
        title: `Switch ${sub.merchant} to annual plan`,
        description: `Prepaying annually typically saves ~16% vs. monthly billing.`,
        category: sub.category,
        impactType: 'ANNUAL_SWITCH',
        monthlySavings: sub.estimatedMonthlySavings,
        annualSavings: Math.round(sub.estimatedMonthlySavings * 12 * 100) / 100,
      });
    }
  }

  for (const bill of billNegotiations) {
    if (!recommendations.some((r) => r.title.includes(bill.merchant))) {
      recommendations.push({
        id: `rec-neg-${bill.merchant.toLowerCase().replace(/\s+/g, '-')}`,
        title: `Negotiate ${bill.merchant} bill`,
        description: bill.suggestion,
        category: bill.subCategory,
        impactType: 'NEGOTIATE',
        monthlySavings: bill.estimatedSavingsMonthly,
        annualSavings: bill.estimatedSavingsAnnual,
      });
    }
  }

  // Dining out / delivery 20% trim recommendation
  const diningDeliverySpend =
    expenses
      .filter((t) => t.subCategory === 'Dining Out' || t.subCategory === 'Delivery')
      .reduce((s, t) => s + Math.abs(t.amount), 0) / monthsAnalyzed;
  if (diningDeliverySpend >= 60) {
    const saveMo = Math.round(diningDeliverySpend * 0.2 * 100) / 100;
    recommendations.push({
      id: 'rec-reduce-dining',
      title: 'Trim dining out & delivery by 20%',
      description: `Replacing ~2 delivery orders/month with home prep saves $${saveMo.toFixed(0)}/mo.`,
      category: 'Food',
      impactType: 'REDUCE_SPEND',
      monthlySavings: saveMo,
      annualSavings: Math.round(saveMo * 12 * 100) / 100,
    });
  }

  if (smallMonthlyCost >= 25) {
    const latteSaveMo = Math.round(smallMonthlyCost * 0.35 * 100) / 100;
    recommendations.push({
      id: 'rec-latte-factor',
      title: 'Cut small daily coffee/snack runs by 35%',
      description: `Small purchases under $${latteThreshold} add up to $${smallAnnualCost.toFixed(0)}/yr.`,
      category: 'Food',
      impactType: 'REDUCE_SPEND',
      monthlySavings: latteSaveMo,
      annualSavings: Math.round(latteSaveMo * 12 * 100) / 100,
    });
  }

  recommendations.sort((a, b) => b.annualSavings - a.annualSavings);

  const totalPotentialMonthlySavings = Math.round(
    recommendations.reduce((s, r) => s + r.monthlySavings, 0) * 100
  ) / 100;
  const totalPotentialAnnualSavings = Math.round(totalPotentialMonthlySavings * 12 * 100) / 100;

  return {
    currency,
    monthsAnalyzed,
    subscriptions,
    subscriptionTotalMonthly,
    subscriptionTotalAnnual,
    latteFactor: {
      threshold: latteThreshold,
      monthlyCount: Math.round((smallTxs.length / monthsAnalyzed) * 10) / 10,
      monthlyCost: smallMonthlyCost,
      annualCost: smallAnnualCost,
      tenYearInvestedAt7Pct,
      topMerchants: Array.from(smallMerchantMap.values())
        .map((m) => ({
          ...m,
          total: Math.round(m.total * 100) / 100,
          avgTicket: Math.round((m.total / m.count) * 100) / 100,
        }))
        .sort((a, b) => b.total - a.total)
        .slice(0, 5),
    },
    benchmarks,
    anomalies: anomalies.slice(0, 8),
    billNegotiations,
    cashFlowWarning: {
      status: cashFlowStatus,
      liquidCheckingBalance,
      upcoming30DayBills,
      projectedBuffer,
      upcomingItems,
      message: cashFlowMessage,
    },
    recommendations,
    totalPotentialMonthlySavings,
    totalPotentialAnnualSavings,
  };
}
