import type { DatePreset } from '../store/useAppStore';

export function formatCurrency(amount: number, currency = 'USD', compact = false): string {
  const abs = Math.abs(amount);
  const formatted = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    notation: compact && abs >= 10000 ? 'compact' : 'standard',
    maximumFractionDigits: compact && abs >= 10000 ? 1 : 2,
    minimumFractionDigits: compact && abs >= 10000 ? 0 : 2,
  }).format(abs);
  return amount < 0 ? `-${formatted}` : formatted;
}

export function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return ym;
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', {
    month: 'short',
    year: '2-digit',
    timeZone: 'UTC',
  });
}

export function formatDateShort(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function getDateRangeForPreset(
  preset: DatePreset,
  customRange: { startDate: string; endDate: string }
): { startDate: string; endDate: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const todayIso = `${y}-${String(m + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const toIso = (d: Date) =>
    `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;

  switch (preset) {
    case 'this_month': {
      return {
        startDate: toIso(new Date(Date.UTC(y, m, 1))),
        endDate: todayIso,
      };
    }
    case 'last_month': {
      const start = new Date(Date.UTC(y, m - 1, 1));
      const end = new Date(Date.UTC(y, m, 0));
      return { startDate: toIso(start), endDate: toIso(end) };
    }
    case 'quarter': {
      const start = new Date(Date.UTC(y, m - 2, 1));
      return { startDate: toIso(start), endDate: todayIso };
    }
    case 'six_months': {
      const start = new Date(Date.UTC(y, m - 5, 1));
      return { startDate: toIso(start), endDate: todayIso };
    }
    case 'year': {
      return { startDate: `${y}-01-01`, endDate: todayIso };
    }
    case 'custom': {
      return customRange;
    }
  }
}

// Sophisticated sage, emerald, amber, terracotta & warm neutral palette (no generic SaaS blue)
export const CATEGORY_COLORS: Record<string, string> = {
  Housing: '#059669',       // Emerald
  Food: '#D97706',          // Warm Amber
  Transport: '#0D9488',     // Deep Teal
  Shopping: '#C2410C',      // Terracotta
  Subscriptions: '#6366F1', // Deep Indigo
  Entertainment: '#A855F7', // Plum
  Healthcare: '#E11D48',    // Rose
  Income: '#10B981',        // Mint Emerald
  Transfers: '#78716C',     // Warm Stone
  Other: '#9CA3AF',         // Neutral Gray
};

export function getCategoryColor(category: string): string {
  return CATEGORY_COLORS[category] || '#78716C';
}
