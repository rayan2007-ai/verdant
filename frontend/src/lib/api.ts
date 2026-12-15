import type {
  Account,
  AnalyticsOverview,
  BaselineStats,
  DebtItem,
  InsightsResponse,
  PlanningOverviewResponse,
  SavedScenario,
  StatementParseResult,
  StatementUploadRecord,
  Transaction,
  User,
  WishlistItem,
  WishlistSimulation,
} from '../types';

class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const isFormData = options.body instanceof FormData;
  const res = await fetch(`/api${path}`, {
    credentials: 'include',
    ...options,
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options.headers || {}),
    },
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      // ignore json parse error
    }
    throw new ApiError(message, res.status);
  }

  return res.json();
}

export const api = {
  auth: {
    me: () => request<{ user: User }>('/auth/me'),
    login: (payload: { email: string; password: string }) =>
      request<{ user: User }>('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
    register: (payload: { name: string; email: string; password: string; currency?: string }) =>
      request<{ user: User }>('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
    demo: () => request<{ user: User }>('/auth/demo', { method: 'POST' }),
    logout: () => request<{ ok: boolean }>('/auth/logout', { method: 'POST' }),
    updateProfile: (payload: { name?: string; currency?: string; savingsGoalPct?: number }) =>
      request<{ user: User }>('/auth/profile', { method: 'PATCH', body: JSON.stringify(payload) }),
  },
  accounts: {
    list: () => request<{ accounts: Account[] }>('/accounts'),
    create: (payload: Omit<Account, 'id' | '_count'>) =>
      request<{ account: Account }>('/accounts', { method: 'POST', body: JSON.stringify(payload) }),
    update: (id: string, payload: Partial<Omit<Account, 'id' | '_count'>>) =>
      request<{ account: Account }>(`/accounts/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
    remove: (id: string) => request<{ ok: boolean }>(`/accounts/${id}`, { method: 'DELETE' }),
  },
  statements: {
    parse: (file: File, accountId?: string) => {
      const formData = new FormData();
      formData.append('file', file);
      if (accountId && accountId !== 'all') formData.append('accountId', accountId);
      return request<StatementParseResult>('/statements/parse', {
        method: 'POST',
        body: formData,
      });
    },
    import: (payload: {
      accountId: string;
      fileName: string;
      fileType: string;
      bankDetected: string;
      periodStart: string | null;
      periodEnd: string | null;
      updateAccountBalance: boolean;
      transactions: Array<{
        date: string;
        description: string;
        merchant: string;
        amount: number;
        type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
        category: string;
        subCategory: string;
        balanceAfter: number | null;
        confidence: number;
      }>;
    }) =>
      request<{ upload: StatementUploadRecord; importedCount: number; skippedDuplicates: number }>(
        '/statements/import',
        { method: 'POST', body: JSON.stringify(payload) }
      ),
    history: () => request<{ uploads: StatementUploadRecord[] }>('/statements/history'),
  },
  transactions: {
    taxonomy: () => request<{ taxonomy: Record<string, string[]> }>('/transactions/taxonomy'),
    list: (params: Record<string, string | number | boolean | undefined>) => {
      const qs = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== '' && v !== 'all') qs.set(k, String(v));
      });
      return request<{
        transactions: Transaction[];
        pagination: { page: number; limit: number; total: number; totalPages: number };
      }>(`/transactions?${qs.toString()}`);
    },
    create: (payload: {
      accountId: string;
      date: string;
      description: string;
      amount: number;
      category?: string;
      subCategory?: string;
      type?: 'INCOME' | 'EXPENSE' | 'TRANSFER';
      tags?: string[];
      notes?: string;
      isRecurring?: boolean;
    }) => request<{ transaction: Transaction }>('/transactions', { method: 'POST', body: JSON.stringify(payload) }),
    update: (
      id: string,
      payload: {
        category?: string;
        subCategory?: string;
        type?: 'INCOME' | 'EXPENSE' | 'TRANSFER';
        merchant?: string;
        tags?: string[];
        notes?: string | null;
        isRecurring?: boolean;
        learnRule?: boolean;
        applyToSimilar?: boolean;
      }
    ) =>
      request<{ transaction: Transaction; updatedSimilarCount: number }>(`/transactions/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    remove: (id: string) => request<{ ok: boolean }>(`/transactions/${id}`, { method: 'DELETE' }),
  },
  analytics: {
    overview: (params: {
      startDate?: string;
      endDate?: string;
      accountId?: string;
      compare?: boolean;
    }) => {
      const qs = new URLSearchParams();
      if (params.startDate) qs.set('startDate', params.startDate);
      if (params.endDate) qs.set('endDate', params.endDate);
      if (params.accountId && params.accountId !== 'all') qs.set('accountId', params.accountId);
      if (params.compare !== undefined) qs.set('compare', String(params.compare));
      return request<AnalyticsOverview>(`/analytics/overview?${qs.toString()}`);
    },
  },
  insights: {
    get: (latteThreshold = 20) =>
      request<InsightsResponse>(`/insights?latteThreshold=${latteThreshold}`),
  },
  wishlist: {
    list: () => request<{ items: WishlistItem[]; baseline: BaselineStats }>('/wishlist'),
    create: (payload: {
      name: string;
      estimatedCost: number;
      priority: 'NEED' | 'WANT' | 'DREAM';
      targetDate: string;
      category: string;
      notes?: string;
      isShared?: boolean;
      sharedWith?: string;
    }) => request<{ item: WishlistItem }>('/wishlist', { method: 'POST', body: JSON.stringify(payload) }),
    update: (id: string, payload: Partial<WishlistItem>) =>
      request<{ item: WishlistItem }>(`/wishlist/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
    remove: (id: string) => request<{ ok: boolean }>(`/wishlist/${id}`, { method: 'DELETE' }),
    simulate: (payload: { name: string; estimatedCost: number; targetDate: string; priority?: string }) =>
      request<{ baseline: BaselineStats; simulation: WishlistSimulation }>('/wishlist/simulate', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  },
  planning: {
    overview: (params: {
      horizonMonths?: number;
      incomeDeltaMonthly?: number;
      expenseReductionPct?: number;
      extraSavingsMonthly?: number;
      appliedSavingsMonthly?: number;
      extraDebtPayment?: number;
    }) => {
      const qs = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined) qs.set(k, String(v));
      });
      return request<PlanningOverviewResponse>(`/planning/overview?${qs.toString()}`);
    },
    saveScenario: (payload: Omit<SavedScenario, 'id'>) =>
      request<{ scenario: SavedScenario }>('/planning/scenarios', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    deleteScenario: (id: string) =>
      request<{ ok: boolean }>(`/planning/scenarios/${id}`, { method: 'DELETE' }),
    createDebt: (payload: Omit<DebtItem, 'id'>) =>
      request<{ debt: DebtItem }>('/planning/debts', { method: 'POST', body: JSON.stringify(payload) }),
    deleteDebt: (id: string) =>
      request<{ ok: boolean }>(`/planning/debts/${id}`, { method: 'DELETE' }),
  },
};
