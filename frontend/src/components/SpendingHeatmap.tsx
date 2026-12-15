import { useMemo, useState } from 'react';
import { formatCurrency, formatDateShort } from '../lib/format';

interface HeatmapPoint {
  date: string;
  amount: number;
  count: number;
}

interface SpendingHeatmapProps {
  data: HeatmapPoint[];
  endDate: string;
  currency: string;
}

export function SpendingHeatmap({ data, endDate, currency }: SpendingHeatmapProps) {
  const [hovered, setHovered] = useState<HeatmapPoint | null>(null);

  const map = useMemo(() => {
    const m = new Map<string, HeatmapPoint>();
    for (const d of data) m.set(d.date, d);
    return m;
  }, [data]);

  const maxSpend = useMemo(() => {
    if (data.length === 0) return 100;
    // Use 90th percentile-like cap so one rent day doesn't wash out daily coffee/groceries
    const sorted = [...data].map((d) => d.amount).sort((a, b) => a - b);
    const p90 = sorted[Math.floor(sorted.length * 0.9)] || sorted[sorted.length - 1];
    return Math.max(50, p90);
  }, [data]);

  // Show the 3 months ending at endDate
  const months = useMemo(() => {
    const anchor = new Date(`${endDate}T00:00:00Z`);
    const y = Number.isNaN(anchor.getTime()) ? new Date().getUTCFullYear() : anchor.getUTCFullYear();
    const m = Number.isNaN(anchor.getTime()) ? new Date().getUTCMonth() : anchor.getUTCMonth();

    return [2, 1, 0].map((offset) => {
      const first = new Date(Date.UTC(y, m - offset, 1));
      const year = first.getUTCFullYear();
      const month = first.getUTCMonth();
      const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
      const startDow = first.getUTCDay();
      const label = first.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });

      const cells: Array<{ iso: string; day: number; point: HeatmapPoint | null } | null> = [];
      for (let i = 0; i < startDow; i++) cells.push(null);
      for (let day = 1; day <= daysInMonth; day++) {
        const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        cells.push({
          iso,
          day,
          point: map.get(iso) || { date: iso, amount: 0, count: 0 },
        });
      }
      return { label, cells };
    });
  }, [endDate, map]);

  const getIntensityClass = (amount: number) => {
    if (amount <= 0) return 'bg-stone-100 dark:bg-zinc-800/80 border-stone-200/70 dark:border-zinc-800';
    const ratio = amount / maxSpend;
    if (ratio < 0.25) return 'bg-emerald-200 dark:bg-emerald-950 border-emerald-300/60 dark:border-emerald-800/70';
    if (ratio < 0.55) return 'bg-emerald-400 dark:bg-emerald-700 border-emerald-500/60 dark:border-emerald-600';
    if (ratio < 0.85) return 'bg-amber-400 dark:bg-amber-600 border-amber-500/60 dark:border-amber-500';
    return 'bg-rose-500 dark:bg-rose-600 border-rose-600/60 dark:border-rose-500';
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="min-h-[20px] text-xs text-zinc-600 dark:text-zinc-300">
          {hovered ? (
            <span className="inline-flex items-center gap-2 font-medium">
              <span>{formatDateShort(hovered.date)}:</span>
              <span className="font-num font-semibold text-zinc-900 dark:text-white">
                {formatCurrency(hovered.amount, currency)}
              </span>
              <span className="text-zinc-400">
                ({hovered.count} {hovered.count === 1 ? 'tx' : 'txs'})
              </span>
            </span>
          ) : (
            <span className="text-zinc-400">Hover any day to inspect daily spend</span>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
          <span>Less</span>
          <span className="w-3 h-3 rounded-xs bg-stone-100 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700" />
          <span className="w-3 h-3 rounded-xs bg-emerald-200 dark:bg-emerald-950" />
          <span className="w-3 h-3 rounded-xs bg-emerald-400 dark:bg-emerald-700" />
          <span className="w-3 h-3 rounded-xs bg-amber-400 dark:bg-amber-600" />
          <span className="w-3 h-3 rounded-xs bg-rose-500 dark:bg-rose-600" />
          <span>High</span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {months.map((m) => (
          <div key={m.label} className="rounded-2xl bg-stone-50/70 dark:bg-zinc-900/40 p-3.5 border border-stone-200/60 dark:border-zinc-800/70">
            <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-200 mb-2.5 flex items-center justify-between">
              <span>{m.label}</span>
              <span className="font-num text-[11px] text-zinc-400">
                {formatCurrency(
                  m.cells.reduce((s, c) => s + (c?.point?.amount || 0), 0),
                  currency,
                  true
                )}
              </span>
            </div>
            <div className="grid grid-cols-7 gap-1 text-[10px] text-zinc-400 mb-1 text-center">
              <span>S</span>
              <span>M</span>
              <span>T</span>
              <span>W</span>
              <span>T</span>
              <span>F</span>
              <span>S</span>
            </div>
            <div className="grid grid-cols-7 gap-1">
              {m.cells.map((cell, idx) =>
                cell === null ? (
                  <div key={`empty-${idx}`} className="aspect-square" />
                ) : (
                  <button
                    key={cell.iso}
                    type="button"
                    aria-label={`${cell.iso}: ${formatCurrency(cell.point?.amount || 0, currency)}`}
                    onMouseEnter={() => cell.point && setHovered(cell.point)}
                    onFocus={() => cell.point && setHovered(cell.point)}
                    className={`aspect-square rounded-[4px] border text-[9px] font-num flex items-center justify-center transition-transform hover:scale-110 focus:outline-none focus:ring-2 focus:ring-emerald-500 ${getIntensityClass(
                      cell.point?.amount || 0
                    )} ${
                      (cell.point?.amount || 0) / maxSpend >= 0.55
                        ? 'text-white font-semibold'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    {cell.day}
                  </button>
                )
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
