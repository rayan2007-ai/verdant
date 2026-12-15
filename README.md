# Verdant — Personal Finance Analyzer (Phases 1–3 Complete)

A full-stack Personal Finance Analyzer built with React 18, TypeScript, Tailwind CSS, Framer Motion, Recharts, TanStack Query, Zustand, Node.js/Express, and Prisma + SQLite.

## Implemented Features

### Phase 1: Foundation, Statement Upload & Expenditure Overview
- **Auth & Multi-Account Ledger**: `httpOnly` JWT session cookies, registration/login, instant **Explore Live Demo Workspace**, and multi-account management (Checking, Savings, Credit, Investment).
- **Multi-Bank Statement Parser**: Drag-and-drop `.csv`, `.xlsx`/`.xls`, `.ofx`/`.qfx`, and `.pdf` files with auto-detection for Chase, Bank of America, Wells Fargo, Citi, Capital One, OFX/QFX, and generic CSV/Excel exports, plus SHA-256 duplicate detection and pre-import review.
- **Transaction Intelligence**: 10 primary categories + sub-categories, `#tags`, multi-filter search, and `MerchantRule` learning from user edits.
- **Overview Dashboard**: Net Cash Flow, Waterfall, Category Donut with Sub-category drilldown, Top Merchants, Daily Spending Heatmap Calendar, Savings Rate goal bar, and Period Compare.

### Phase 2: Waste Detection & Money-Saving Insights
- **Subscription Auditor**: Detects recurring charges and flags overlapping streaming services, high-cost plans, and annual-billing discounts.
- **"Latte Factor" Calculator**: Interactive threshold slider calculating annualized cost and 10-year compounded opportunity cost at 7%.
- **BLS Category Benchmarks**: Compares your monthly average spending against US Bureau of Labor Statistics national averages.
- **Anomaly Detection, Bill Negotiation & 30-Day Cash Flow Buffer**: Surfaces spending spikes (`2.1x+` category average), negotiable telecom/utility/fitness bills, and checks upcoming 30-day recurring bills against Checking liquidity.
- **Actionable Recommendations**: Stage savings recommendations directly into Phase 3 scenario forecasts.

### Phase 3: Wishlist Planner & Before/After Forecasting
- **Wishlist & Purchase Impact Simulator**: Add items (`NEED`/`WANT`/`DREAM`, optional shared partner/family), view Green/Yellow/Red affordability scores, optimal purchase timing, balance trajectory comparison, and trade-off equivalents.
- **Before / After Scenario Modeling**: 3 / 6 / 12 / 24-month liquid balance projections comparing Baseline (with historical volatility confidence band), Planned Wishlist, Phase 2 Recommendations, and saveable Custom What-If scenarios.
- **Emergency Fund & Net Worth Tracker**: Tracks liquid cash vs. target months of core living expenses.
- **Debt Payoff Simulator**: Compares **Avalanche** (highest APR first) vs. **Snowball** (smallest balance first) with extra monthly payment slider and balance payoff curves.

## Running Locally

```powershell
# 1. Backend API (http://localhost:4000)
cd backend
npm install
npx prisma generate
npx prisma db push
npm run seed
npm run dev

# 2. Frontend App (http://localhost:5173)
cd frontend
npm install
npm run dev
```
Sample bank statements are available in `sample-statements/`.
