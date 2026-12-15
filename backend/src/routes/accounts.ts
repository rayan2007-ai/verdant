import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { AuthRequest, requireAuth } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

const accountSchema = z.object({
  name: z.string().min(1).max(60),
  institution: z.string().min(1).max(60).default('Other'),
  type: z.enum(['CHECKING', 'SAVINGS', 'CREDIT', 'INVESTMENT']).default('CHECKING'),
  currency: z.string().length(3).default('USD'),
  balance: z.number().default(0),
  lastFour: z.string().max(4).optional().nullable(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
});

router.get('/', async (req: AuthRequest, res: Response) => {
  const accounts = await prisma.account.findMany({
    where: { userId: req.userId },
    orderBy: { createdAt: 'asc' },
    include: {
      _count: { select: { transactions: true, uploads: true } },
    },
  });
  res.json({ accounts });
});

router.post('/', async (req: AuthRequest, res: Response) => {
  const parsed = accountSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid account details', details: parsed.error.flatten() });
    return;
  }

  const account = await prisma.account.create({
    data: {
      userId: req.userId!,
      ...parsed.data,
      currency: parsed.data.currency.toUpperCase(),
      color: parsed.data.color || '#059669',
    },
    include: {
      _count: { select: { transactions: true, uploads: true } },
    },
  });

  res.status(201).json({ account });
});

router.patch('/:id', async (req: AuthRequest, res: Response) => {
  const parsed = accountSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid account update' });
    return;
  }

  const existing = await prisma.account.findFirst({
    where: { id: String(req.params.id), userId: req.userId },
  });
  if (!existing) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }

  const account = await prisma.account.update({
    where: { id: existing.id },
    data: parsed.data,
    include: {
      _count: { select: { transactions: true, uploads: true } },
    },
  });

  res.json({ account });
});

router.delete('/:id', async (req: AuthRequest, res: Response) => {
  const existing = await prisma.account.findFirst({
    where: { id: String(req.params.id), userId: req.userId },
  });
  if (!existing) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }

  await prisma.account.delete({ where: { id: existing.id } });
  res.json({ ok: true });
});

export default router;
