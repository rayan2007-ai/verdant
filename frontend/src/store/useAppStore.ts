import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ThemeMode = 'light' | 'dark' | 'system';
export type DatePreset = 'this_month' | 'last_month' | 'quarter' | 'six_months' | 'year' | 'custom';
export type AppTab =
  | 'overview'
  | 'insights'
  | 'wishlist'
  | 'planning'
  | 'upload'
  | 'transactions'
  | 'accounts';

interface AppState {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  selectedAccountId: string;
  setSelectedAccountId: (id: string) => void;
  datePreset: DatePreset;
  setDatePreset: (preset: DatePreset) => void;
  customRange: { startDate: string; endDate: string };
  setCustomRange: (range: { startDate: string; endDate: string }) => void;
  comparePrevious: boolean;
  setComparePrevious: (v: boolean) => void;
  appliedRecommendationIds: string[];
  toggleRecommendationApplied: (id: string) => void;
}

const now = new Date();
const defaultEnd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
const sixMoAgo = new Date(Date.UTC(now.getFullYear(), now.getMonth() - 5, 1)).toISOString().slice(0, 10);

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      theme: 'system',
      setTheme: (theme) => set({ theme }),
      activeTab: 'overview',
      setActiveTab: (activeTab) => set({ activeTab }),
      selectedAccountId: 'all',
      setSelectedAccountId: (selectedAccountId) => set({ selectedAccountId }),
      datePreset: 'six_months',
      setDatePreset: (datePreset) => set({ datePreset }),
      customRange: { startDate: sixMoAgo, endDate: defaultEnd },
      setCustomRange: (customRange) => set({ customRange }),
      comparePrevious: true,
      setComparePrevious: (comparePrevious) => set({ comparePrevious }),
      appliedRecommendationIds: [],
      toggleRecommendationApplied: (id) =>
        set((s) => ({
          appliedRecommendationIds: s.appliedRecommendationIds.includes(id)
            ? s.appliedRecommendationIds.filter((x) => x !== id)
            : [...s.appliedRecommendationIds, id],
        })),
    }),
    {
      name: 'verdant-pfa-ui',
      partialize: (s) => ({
        theme: s.theme,
        datePreset: s.datePreset,
        comparePrevious: s.comparePrevious,
        appliedRecommendationIds: s.appliedRecommendationIds,
      }),
    }
  )
);
