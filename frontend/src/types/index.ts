export interface User {
  id: string;
  email: string;
  name: string;
  currency: string;
  savingsGoalPct: number;
  emergencyFundMonths?: number;
  createdAt: string;
}

export interface Account {
  id: string;
  name: string;
  institution: string;
  type: 'CHECKING' | 'SAVINGS' | 'CREDIT' | 'INVESTMENT';
  currency: string;
  balance: number;
  lastFour: string | null;
  color: string;
  _count?: {
    transactions: number;
    uploads: number;
  };
}

export interface Transaction {
  id: string;
  accountId: string;
  date: string;
  description: string;
  merchant: string;
  normalizedMerchant: string;
  amount: number;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  category: string;
  subCategory: string;
  tags: string[];
  balanceAfter: number | null;
  isRecurring: boolean;
  confidence: number;
  userCorrected: boolean;
  notes?: string | null;
  account?: {
    id: string;
    name: string;
    institution: string;
    type: string;
    color: string;
  };
}

export interface ParsedTransactionRow {
  tempId: string;
  date: string;
  description: string;
  merchant: string;
  normalizedMerchant: string;
  amount: number;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  category: string;
  subCategory: string;
  balanceAfter: number | null;
  confidence: number;
  dedupeHash: string;
  isDuplicate: boolean;
  duplicateReason?: string;
}

export interface StatementParseResult {
  fileName: string;
  fileType: 'csv' | 'xlsx' | 'pdf' | 'ofx' | 'qfx';
  bankDetected: string;
  accountTypeSuggested: 'CHECKING' | 'SAVINGS' | 'CREDIT' | 'INVESTMENT';
  currency: string;
  periodStart: string | null;
  periodEnd: string | null;
  totalRows: number;
  duplicateCount: number;
  transactions: ParsedTransactionRow[];
  warnings: string[];
}

export interface StatementUploadRecord {
  id: string;
  fileName: string;
  fileType: string;
  bankDetected: string;
  periodStart: string | null;
  periodEnd: string | null;
  totalRows: number;
  importedRows: number;
  duplicateRows: number;
  createdAt: string;
  account: {
    id: string;
    name: string;
    institution: string;
    type: string;
  };
}

export interface AnalyticsOverview {
  period: {
    startDate: string;
    endDate: string;
  };
  savingsGoalPct: number;
  currency: string;
  summary: {
    totalIncome: number;
    totalExpenses: number;
    netCashFlow: number;
    savingsRate: number;
    transactionCount: number;
  };
  comparison: {
    incomeDeltaPct: number | null;
    expensesDeltaPct: number | null;
    netDeltaPct: number | null;
    savingsRateDeltaPts: number | null;
  } | null;
  netWorth: {
    totalAssets: number;
    totalLiabilities: number;
    netWorth: number;
  };
  categoryBreakdown: Array<{
    category: string;
    amount: number;
    percentage: number;
    count: number;
    subCategories: Array<{ name: string; amount: number }>;
  }>;
  cashFlowSeries: Array<{
    month: string;
    income: number;
    expenses: number;
    net: number;
  }>;
  waterfall: Array<{
    name: string;
    value: number;
    start: number;
    end: number;
    kind: 'income' | 'expense' | 'net';
  }>;
  topMerchants: Array<{
    merchant: string;
    category: string;
    amount: number;
    count: number;
    avgAmount: number;
    isRecurring: boolean;
  }>;
  heatmap: Array<{
    date: string;
    amount: number;
    count: number;
  }>;
  availableTags: Array<{ tag: string; count: number }>;
}

// Phase 2: Waste Detection & Insights
export interface InsightsResponse {
  currency: string;
  monthsAnalyzed: number;
  subscriptions: Array<{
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
  }>;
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

// Phase 3: Wishlist & Scenario Planning
export interface BaselineStats {
  currency: string;
  liquidBalance: number;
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

export interface WishlistSimulation {
  affordabilityScore: number;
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

export interface WishlistItem {
  id: string;
  name: string;
  estimatedCost: number;
  priority: 'NEED' | 'WANT' | 'DREAM';
  targetDate: string;
  category: string;
  notes: string | null;
  isShared: boolean;
  sharedWith: string | null;
  status: 'PLANNED' | 'PURCHASED' | 'ARCHIVED';
  simulation: WishlistSimulation;
}

export interface DebtItem {
  id: string;
  name: string;
  balance: number;
  apr: number;
  minPayment: number;
}

export interface SavedScenario {
  id: string;
  name: string;
  incomeDeltaMonthly: number;
  expenseReductionPct: number;
  extraSavingsMonthly: number;
  appliedSavingsMonthly: number;
  horizonMonths: number;
  includeWishlistIds: string[];
}

export interface PlanningOverviewResponse {
  baseline: BaselineStats;
  projections: {
    horizonMonths: number;
    customMonthlyNet: number;
    points: Array<{
      monthOffset: number;
      monthLabel: string;
      baseline: number;
      baselineLow: number;
      baselineHigh: number;
      withWishlist: number;
      withRecommendations: number;
      customScenario: number;
    }>;
  };
  emergencyFund: {
    liquidBalance: number;
    coreMonthlyExpenses: number;
    targetMonths: number;
    targetAmount: number;
    monthsCovered: number;
    progressPct: number;
  };
  scenarios: SavedScenario[];
  debts: DebtItem[];
  debtSimulation: {
    avalanche: {
      strategy: string;
      monthsToPayoff: number;
      totalInterestPaid: number;
      totalPaid: number;
      payoffOrder: Array<{ name: string; payoffMonth: number }>;
    };
    snowball: {
      strategy: string;
      monthsToPayoff: number;
      totalInterestPaid: number;
      totalPaid: number;
      payoffOrder: Array<{ name: string; payoffMonth: number }>;
    };
    interestSavedWithAvalanche: number;
    monthsSavedWithAvalanche: number;
    comparisonCurve: Array<{ month: number; avalanche: number; snowball: number }>;
  };
}
