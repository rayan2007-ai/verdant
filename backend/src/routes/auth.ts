import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import {
  AuthRequest,
  clearAuthCookie,
  requireAuth,
  setAuthCookie,
  signToken,
} from '../middleware/auth';
import { ensureDemoUserData } from '../seed';

const router = Router();

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().min(1).max(80),
  currency: z.string().length(3).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post('/register', async (req, res: Response) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
    return;
  }

  const { email, password, name, currency } = parsed.data;
  const normalizedEmail = email.toLowerCase().trim();

  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists' });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: {
      email: normalizedEmail,
      passwordHash,
      name: name.trim(),
      currency: currency?.toUpperCase() || 'USD',
      accounts: {
        create: {
          name: 'Primary Checking',
          institution: 'My Bank',
          type: 'CHECKING',
          currency: currency?.toUpperCase() || 'USD',
          balance: 0,
          color: '#059669',
        },
      },
    },
    select: { id: true, email: true, name: true, currency: true, savingsGoalPct: true, createdAt: true },
  });

  const token = signToken(user.id);
  setAuthCookie(res, token);
  res.status(201).json({ user });
});

router.post('/login', async (req, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid credentials format' });
    return;
  }

  const normalizedEmail = parsed.data.email.toLowerCase().trim();
  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });

  if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  const token = signToken(user.id);
  setAuthCookie(res, token);
  res.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      currency: user.currency,
      savingsGoalPct: user.savingsGoalPct,
      createdAt: user.createdAt,
    },
  });
});

router.post('/demo', async (_req, res: Response) => {
  const userId = await ensureDemoUserData();
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, name: true, currency: true, savingsGoalPct: true, createdAt: true },
  });

  if (!user) {
    res.status(500).json({ error: 'Failed to initialize demo workspace' });
    return;
  }

  const token = signToken(user.id);
  setAuthCookie(res, token);
  res.json({ user });
});

router.post('/logout', (_req, res: Response) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

router.get('/me', requireAuth, async (req: AuthRequest, res: Response) => {
  const user = await prisma.user.findUnique({
    where: { id: req.userId },
    select: { id: true, email: true, name: true, currency: true, savingsGoalPct: true, createdAt: true },
  });
  if (!user) {
    clearAuthCookie(res);
    res.status(401).json({ error: 'Session user not found' });
    return;
  }
  res.json({ user });
});

router.patch('/profile', requireAuth, async (req: AuthRequest, res: Response) => {
  const schema = z.object({
    name: z.string().min(1).max(80).optional(),
    currency: z.string().length(3).optional(),
    savingsGoalPct: z.number().min(1).max(90).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid profile update' });
    return;
  }

  const user = await prisma.user.update({
    where: { id: req.userId },
    data: {
      ...(parsed.data.name ? { name: parsed.data.name.trim() } : {}),
      ...(parsed.data.currency ? { currency: parsed.data.currency.toUpperCase() } : {}),
      ...(parsed.data.savingsGoalPct !== undefined ? { savingsGoalPct: parsed.data.savingsGoalPct } : {}),
    },
    select: { id: true, email: true, name: true, currency: true, savingsGoalPct: true, createdAt: true },
  });

  res.json({ user });
});

export default router;
