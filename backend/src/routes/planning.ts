import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { AuthRequest, requireAuth } from '../middleware/auth';
import {
  buildMultiScenarioProjections,
  computeUserBaseline,
  simulateDebtPayoff,
} from '../services/projectionEngine';

const router = Router();
router.use(requireAuth);

router.get('/overview', async (req: AuthRequest, res: Response) => {
  const horizonMonths = Number(req.query.horizonMonths) || 12;
  const incomeDeltaMonthly = Number(req.query.incomeDeltaMonthly) || 0;
  const expenseReductionPct = Number(req.query.expenseReductionPct) || 0;
  const extraSavingsMonthly = Number(req.query.extraSavingsMonthly) || 0;
  const appliedSavingsMonthly = Number(req.query.appliedSavingsMonthly) || 0;

  const [baseline, wishlistItems, debts, scenarios] = await Promise.all([
    computeUserBaseline(req.userId!),
    prisma.wishlistItem.findMany({ where: { userId: req.userId } }),
    prisma.debtItem.findMany({ where: { userId: req.userId }, orderBy: { apr: 'desc' } }),
    prisma.scenario.findMany({ where: { userId: req.userId }, orderBy: { createdAt: 'desc' } }),
  ]);

  const projections = buildMultiScenarioProjections(baseline, wishlistItems, {
    horizonMonths,
    incomeDeltaMonthly,
    expenseReductionPct,
    extraSavingsMonthly,
    appliedSavingsMonthly,
    includeWishlistIds: [],
  });

  const emergencyTargetAmount = Math.round(
    baseline.coreMonthlyExpenses * baseline.emergencyFundTargetMonths
  );
  const emergencyMonthsCovered =
    baseline.coreMonthlyExpenses > 0
      ? Math.round((baseline.liquidBalance / baseline.coreMonthlyExpenses) * 10) / 10
      : 0;

  const debtSimulation = simulateDebtPayoff(debts, Number(req.query.extraDebtPayment) || 150);

  res.json({
    baseline,
    projections,
    emergencyFund: {
      liquidBalance: baseline.liquidBalance,
      coreMonthlyExpenses: baseline.coreMonthlyExpenses,
      targetMonths: baseline.emergencyFundTargetMonths,
      targetAmount: emergencyTargetAmount,
      monthsCovered: emergencyMonthsCovered,
      progressPct: Math.min(
        100,
        Math.round((baseline.liquidBalance / Math.max(1, emergencyTargetAmount)) * 100)
      ),
    },
    scenarios: scenarios.map((s) => ({
      ...s,
      includeWishlistIds: JSON.parse(s.includeWishlistIds || '[]'),
    })),
    debts,
    debtSimulation,
  });
});

router.post('/scenarios', async (req: AuthRequest, res: Response) => {
  const schema = z.object({
    name: z.string().min(1).max(80),
    incomeDeltaMonthly: z.number().default(0),
    expenseReductionPct: z.number().min(0).max(80).default(0),
    extraSavingsMonthly: z.number().default(0),
    appliedSavingsMonthly: z.number().default(0),
    horizonMonths: z.number().int().default(12),
    includeWishlistIds: z.array(z.string()).default([]),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid scenario payload' });
    return;
  }

  const s = await prisma.scenario.create({
    data: {
      userId: req.userId!,
      name: parsed.data.name.trim(),
      incomeDeltaMonthly: parsed.data.incomeDeltaMonthly,
      expenseReductionPct: parsed.data.expenseReductionPct,
      extraSavingsMonthly: parsed.data.extraSavingsMonthly,
      appliedSavingsMonthly: parsed.data.appliedSavingsMonthly,
      horizonMonths: parsed.data.horizonMonths,
      includeWishlistIds: JSON.stringify(parsed.data.includeWishlistIds),
    },
  });

  res.status(201).json({
    scenario: {
      ...s,
      includeWishlistIds: parsed.data.includeWishlistIds,
    },
  });
});

router.delete('/scenarios/:id', async (req: AuthRequest, res: Response) => {
  const existing = await prisma.scenario.findFirst({
    where: { id: String(req.params.id), userId: req.userId },
  });
  if (!existing) {
    res.status(404).json({ error: 'Scenario not found' });
    return;
  }
  await prisma.scenario.delete({ where: { id: existing.id } });
  res.json({ ok: true });
});

const debtSchema = z.object({
  name: z.string().min(1).max(80),
  balance: z.number().positive(),
  apr: z.number().min(0).max(100),
  minPayment: z.number().positive(),
});

router.post('/debts', async (req: AuthRequest, res: Response) => {
  const parsed = debtSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid debt item', details: parsed.error.flatten() });
    return;
  }
  const debt = await prisma.debtItem.create({
    data: {
      userId: req.userId!,
      name: parsed.data.name.trim(),
      balance: parsed.data.balance,
      apr: parsed.data.apr,
      minPayment: parsed.data.minPayment,
    },
  });
  res.status(201).json({ debt });
});

router.delete('/debts/:id', async (req: AuthRequest, res: Response) => {
  const existing = await prisma.debtItem.findFirst({
    where: { id: String(req.params.id), userId: req.userId },
  });
  if (!existing) {
    res.status(404).json({ error: 'Debt item not found' });
    return;
  }
  await prisma.debtItem.delete({ where: { id: existing.id } });
  res.json({ ok: true });
});

export default router;
