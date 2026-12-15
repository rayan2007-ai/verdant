import { Router, Response } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { CATEGORY_TAXONOMY, categorizeTransaction, extractMerchantName } from '../services/categorizer';
import { computeDedupeHash } from '../services/statementParser';

const router = Router();
router.use(requireAuth);

function parseTags(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((t) => typeof t === 'string') : [];
  } catch {
    return [];
  }
}

router.get('/taxonomy', (_req, res: Response) => {
  res.json({ taxonomy: CATEGORY_TAXONOMY });
});

router.get('/', async (req: AuthRequest, res: Response) => {
  const {
    search,
    accountId,
    category,
    subCategory,
    type,
    tag,
    startDate,
    endDate,
    minAmount,
    maxAmount,
    recurringOnly,
    page = '1',
    limit = '50',
    sortBy = 'date',
    sortDir = 'desc',
  } = req.query as Record<string, string | undefined>;

  const where: Prisma.TransactionWhereInput = {
    userId: req.userId,
  };

  if (accountId && accountId !== 'all') where.accountId = accountId;
  if (category && category !== 'all') where.category = category;
  if (subCategory && subCategory !== 'all') where.subCategory = subCategory;
  if (type && type !== 'all') where.type = type;
  if (recurringOnly === 'true') where.isRecurring = true;

  if (startDate || endDate) {
    where.date = {
      ...(startDate ? { gte: new Date(`${startDate}T00:00:00.000Z`) } : {}),
      ...(endDate ? { lte: new Date(`${endDate}T23:59:59.999Z`) } : {}),
    };
  }

  if (search && search.trim()) {
    const q = search.trim();
    where.OR = [
      { description: { contains: q } },
      { merchant: { contains: q } },
      { category: { contains: q } },
      { subCategory: { contains: q } },
      { tags: { contains: q } },
    ];
  }

  if (tag && tag.trim()) {
    where.tags = { contains: `"${tag.trim().replace(/"/g, '')}"` };
  }

  if (minAmount || maxAmount) {
    const min = minAmount ? Number(minAmount) : undefined;
    const max = maxAmount ? Number(maxAmount) : undefined;
    // Filter by absolute spend/value or signed amount
    where.amount = {
      ...(min !== undefined && Number.isFinite(min) ? { gte: min } : {}),
      ...(max !== undefined && Number.isFinite(max) ? { lte: max } : {}),
    };
  }

  const pageNum = Math.max(1, Number.parseInt(page || '1', 10) || 1);
  const pageSize = Math.min(200, Math.max(1, Number.parseInt(limit || '50', 10) || 50));

  const validSortField = ['date', 'amount', 'merchant', 'category'].includes(sortBy || '')
    ? (sortBy as 'date' | 'amount' | 'merchant' | 'category')
    : 'date';
  const validSortDir = sortDir === 'asc' ? 'asc' : 'desc';

  const [total, rows] = await Promise.all([
    prisma.transaction.count({ where }),
    prisma.transaction.findMany({
      where,
      orderBy: [{ [validSortField]: validSortDir }, { createdAt: 'desc' }],
      skip: (pageNum - 1) * pageSize,
      take: pageSize,
      include: {
        account: { select: { id: true, name: true, institution: true, type: true, color: true } },
      },
    }),
  ]);

  res.json({
    transactions: rows.map((r) => ({
      ...r,
      date: r.date.toISOString().slice(0, 10),
      tags: parseTags(r.tags),
    })),
    pagination: {
      page: pageNum,
      limit: pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    },
  });
});

const createTxSchema = z.object({
  accountId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  description: z.string().min(1).max(200),
  amount: z.number(),
  category: z.string().optional(),
  subCategory: z.string().optional(),
  type: z.enum(['INCOME', 'EXPENSE', 'TRANSFER']).optional(),
  tags: z.array(z.string()).optional(),
  notes: z.string().max(500).optional(),
  isRecurring: z.boolean().optional(),
});

router.post('/', async (req: AuthRequest, res: Response) => {
  const parsed = createTxSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid transaction payload', details: parsed.error.flatten() });
    return;
  }

  const data = parsed.data;
  const account = await prisma.account.findFirst({
    where: { id: data.accountId, userId: req.userId },
  });
  if (!account) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }

  const learnedRules = await prisma.merchantRule.findMany({ where: { userId: req.userId } });
  const auto = categorizeTransaction(data.description, data.amount, learnedRules);

  const tx = await prisma.transaction.create({
    data: {
      userId: req.userId!,
      accountId: account.id,
      date: new Date(`${data.date}T00:00:00.000Z`),
      description: data.description.trim(),
      merchant: auto.merchant,
      normalizedMerchant: auto.normalizedMerchant,
      amount: data.amount,
      type: data.type || auto.type,
      category: data.category || auto.category,
      subCategory: data.subCategory || auto.subCategory,
      tags: JSON.stringify(data.tags || []),
      notes: data.notes,
      isRecurring: Boolean(data.isRecurring),
      confidence: data.category ? 1 : auto.confidence,
      userCorrected: Boolean(data.category),
      dedupeHash: computeDedupeHash(data.date, data.amount, data.description),
    },
    include: {
      account: { select: { id: true, name: true, institution: true, type: true, color: true } },
    },
  });

  res.status(201).json({
    transaction: {
      ...tx,
      date: tx.date.toISOString().slice(0, 10),
      tags: parseTags(tx.tags),
    },
  });
});

const updateTxSchema = z.object({
  category: z.string().min(1).optional(),
  subCategory: z.string().min(1).optional(),
  type: z.enum(['INCOME', 'EXPENSE', 'TRANSFER']).optional(),
  merchant: z.string().min(1).max(80).optional(),
  tags: z.array(z.string()).optional(),
  notes: z.string().max(500).nullable().optional(),
  isRecurring: z.boolean().optional(),
  learnRule: z.boolean().default(true),
  applyToSimilar: z.boolean().default(false),
});

router.patch('/:id', async (req: AuthRequest, res: Response) => {
  const parsed = updateTxSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid transaction update', details: parsed.error.flatten() });
    return;
  }

  const existing = await prisma.transaction.findFirst({
    where: { id: String(req.params.id), userId: req.userId },
  });
  if (!existing) {
    res.status(404).json({ error: 'Transaction not found' });
    return;
  }

  const data = parsed.data;
  const nextCategory = data.category ?? existing.category;
  const nextSubCategory = data.subCategory ?? existing.subCategory;
  const nextType =
    data.type ??
    (data.category === 'Transfers'
      ? 'TRANSFER'
      : data.category === 'Income'
        ? 'INCOME'
        : existing.type);

  const updated = await prisma.transaction.update({
    where: { id: existing.id },
    data: {
      category: nextCategory,
      subCategory: nextSubCategory,
      type: nextType,
      ...(data.merchant ? { merchant: data.merchant.trim() } : {}),
      ...(data.tags !== undefined ? { tags: JSON.stringify(data.tags) } : {}),
      ...(data.notes !== undefined ? { notes: data.notes } : {}),
      ...(data.isRecurring !== undefined ? { isRecurring: data.isRecurring } : {}),
      userCorrected: Boolean(data.category || data.subCategory) || existing.userCorrected,
      confidence: data.category ? 1.0 : existing.confidence,
    },
    include: {
      account: { select: { id: true, name: true, institution: true, type: true, color: true } },
    },
  });

  let updatedSimilarCount = 0;
  // Learn merchant rule when category changes
  if ((data.category || data.subCategory) && data.learnRule) {
    const pattern = existing.normalizedMerchant || extractMerchantName(existing.description).normalizedMerchant;
    if (pattern && pattern.length >= 2) {
      await prisma.merchantRule.upsert({
        where: { userId_pattern: { userId: req.userId!, pattern } },
        update: { category: nextCategory, subCategory: nextSubCategory },
        create: {
          userId: req.userId!,
          pattern,
          category: nextCategory,
          subCategory: nextSubCategory,
        },
      });

      if (data.applyToSimilar) {
        const resMany = await prisma.transaction.updateMany({
          where: {
            userId: req.userId,
            normalizedMerchant: pattern,
            id: { not: existing.id },
          },
          data: {
            category: nextCategory,
            subCategory: nextSubCategory,
            type: nextType,
            confidence: 1.0,
          },
        });
        updatedSimilarCount = resMany.count;
      }
    }
  }

  res.json({
    transaction: {
      ...updated,
      date: updated.date.toISOString().slice(0, 10),
      tags: parseTags(updated.tags),
    },
    updatedSimilarCount,
  });
});

router.delete('/:id', async (req: AuthRequest, res: Response) => {
  const existing = await prisma.transaction.findFirst({
    where: { id: String(req.params.id), userId: req.userId },
  });
  if (!existing) {
    res.status(404).json({ error: 'Transaction not found' });
    return;
  }

  await prisma.transaction.delete({ where: { id: existing.id } });
  res.json({ ok: true });
});

export default router;
