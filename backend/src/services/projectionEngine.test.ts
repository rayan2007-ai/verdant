import test from 'node:test';
import assert from 'node:assert/strict';
import { simulateDebtPayoff, simulateWishlistPurchase, BaselineStats } from './projectionEngine';

const sampleBaseline: BaselineStats = {
  currency: 'USD',
  liquidBalance: 15000,
  totalAssets: 25000,
  totalLiabilities: 5000,
  netWorth: 20000,
  avgMonthlyIncome: 7000,
  avgMonthlyExpenses: 4500,
  avgMonthlyNet: 2500,
  netStdDev: 400,
  coreMonthlyExpenses: 3200,
  savingsRatePct: 35.7,
  emergencyFundTargetMonths: 6,
  recommendedMonthlySavings: 240,
};

test('wishlist purchase simulator computes GREEN affordability when buffer stays intact', () => {
  const future = new Date();
  future.setUTCMonth(future.getUTCMonth() + 3);
  const sim = simulateWishlistPurchase(sampleBaseline, {
    name: 'Laptop',
    estimatedCost: 2000,
    targetDate: future.toISOString().slice(0, 10),
  });
  assert.equal(sim.affordabilityGrade, 'GREEN');
  assert.ok(sim.affordabilityScore >= 70);
  assert.ok(sim.projectedBalanceAtPurchase > sim.safetyBufferFloor);
  assert.equal(sim.tradeOffs.fiveYearInvestedAt7Pct, Math.round(2000 * Math.pow(1.07, 5)));
});

test('wishlist purchase simulator flags RED when cost exceeds cash flow', () => {
  const nextMonth = new Date();
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
  const sim = simulateWishlistPurchase(sampleBaseline, {
    name: 'Luxury Car',
    estimatedCost: 22000,
    targetDate: nextMonth.toISOString().slice(0, 10),
  });
  assert.equal(sim.affordabilityGrade, 'RED');
  assert.ok(sim.optimalMonthIndex > sim.targetMonthIndex);
});

test('debt simulator shows Avalanche saves equal or more interest than Snowball', () => {
  const debts = [
    { id: '1', name: 'Credit Card', balance: 2000, apr: 22.0, minPayment: 60 },
    { id: '2', name: 'Personal Loan', balance: 1500, apr: 6.0, minPayment: 50 },
    { id: '3', name: 'Auto Loan', balance: 6000, apr: 11.0, minPayment: 180 },
  ];

  const sim = simulateDebtPayoff(debts, 200);
  assert.ok(sim.avalanche.monthsToPayoff > 0);
  assert.ok(sim.avalanche.totalInterestPaid <= sim.snowball.totalInterestPaid);
  assert.equal(sim.avalanche.payoffOrder[0].name, 'Credit Card');
  assert.equal(sim.snowball.payoffOrder[0].name, 'Personal Loan');
});
