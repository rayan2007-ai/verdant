import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { computeUserBaseline, simulateWishlistPurchase } from '../services/projectionEngine';

const router = Router();
router.use(requireAuth);

const wishlistSchema = z.object({
  name: z.string().min(1).max(100),
  estimatedCost: z.number().positive(),
  priority: z.enum(['NEED', 'WANT', 'DREAM']).default('WANT'),
  targetDate: z.string(),
  category: z.string().default('Shopping'),
  notes: z.string().max(400).optional().nullable(),
  isShared: z.boolean().default(false),
  sharedWith: z.string().max(80).optional().nullable(),
  status: z.enum(['PLANNED', 'PURCHASED', 'ARCHIVED']).default('PLANNED'),
});

router.get('/', async (req: AuthRequest, res: Response) => {
  const [items, baseline] = await Promise.all([
    prisma.wishlistItem.findMany({
      where: { userId: req.userId },
      orderBy: [{ status: 'asc' }, { targetDate: 'asc' }],
    }),
    computeUserBaseline(req.userId!),
  ]);

  const enriched = items.map((item) => {
    const targetIso = item.targetDate.toISOString().slice(0, 10);
    const sim = simulateWishlistPurchase(baseline, {
      name: item.name,
      estimatedCost: item.estimatedCost,
      targetDate: targetIso,
      priority: item.priority,
    });
    return {
      ...item,
      targetDate: targetIso,
      simulation: sim,
    };
  });

  res.json({ items: enriched, baseline });
});

router.post('/', async (req: AuthRequest, res: Response) => {
  const parsed = wishlistSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid wishlist item', details: parsed.error.flatten() });
    return;
  }

  const data = parsed.data;
  const item = await prisma.wishlistItem.create({
    data: {
      userId: req.userId!,
      name: data.name.trim(),
      estimatedCost: data.estimatedCost,
      priority: data.priority,
      targetDate: new Date(`${data.targetDate.slice(0, 10)}T00:00:00.000Z`),
      category: data.category,
      notes: data.notes ?? null,
      isShared: data.isShared,
      sharedWith: data.sharedWith ?? null,
      status: data.status,
    },
  });

  res.status(201).json({
    item: {
      ...item,
      targetDate: item.targetDate.toISOString().slice(0, 10),
    },
  });
});

router.patch('/:id', async (req: AuthRequest, res: Response) => {
  const parsed = wishlistSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid wishlist update' });
    return;
  }

  const existing = await prisma.wishlistItem.findFirst({
    where: { id: String(req.params.id), userId: req.userId },
  });
  if (!existing) {
    res.status(404).json({ error: 'Wishlist item not found' });
    return;
  }

  const d = parsed.data;
  const item = await prisma.wishlistItem.update({
    where: { id: existing.id },
    data: {
      ...(d.name ? { name: d.name.trim() } : {}),
      ...(d.estimatedCost !== undefined ? { estimatedCost: d.estimatedCost } : {}),
      ...(d.priority ? { priority: d.priority } : {}),
      ...(d.targetDate ? { targetDate: new Date(`${d.targetDate.slice(0, 10)}T00:00:00.000Z`) } : {}),
      ...(d.category ? { category: d.category } : {}),
      ...(d.notes !== undefined ? { notes: d.notes } : {}),
      ...(d.isShared !== undefined ? { isShared: d.isShared } : {}),
      ...(d.sharedWith !== undefined ? { sharedWith: d.sharedWith } : {}),
      ...(d.status ? { status: d.status } : {}),
    },
  });

  res.json({
    item: {
      ...item,
      targetDate: item.targetDate.toISOString().slice(0, 10),
    },
  });
});

router.delete('/:id', async (req: AuthRequest, res: Response) => {
  const existing = await prisma.wishlistItem.findFirst({
    where: { id: String(req.params.id), userId: req.userId },
  });
  if (!existing) {
    res.status(404).json({ error: 'Wishlist item not found' });
    return;
  }
  await prisma.wishlistItem.delete({ where: { id: existing.id } });
  res.json({ ok: true });
});

router.post('/simulate', async (req: AuthRequest, res: Response) => {
  const schema = z.object({
    name: z.string().default('Planned Purchase'),
    estimatedCost: z.number().positive(),
    targetDate: z.string(),
    priority: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid simulation parameters' });
    return;
  }
  const baseline = await computeUserBaseline(req.userId!);
  const simulation = simulateWishlistPurchase(baseline, parsed.data);
  res.json({ baseline, simulation });
});

export default router;
