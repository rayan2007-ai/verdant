import { Router, Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { computeDedupeHash, parseStatementFile } from '../services/statementParser';
import { extractMerchantName } from '../services/categorizer';

const router = Router();
router.use(requireAuth);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

router.post('/parse', upload.single('file'), async (req: AuthRequest, res: Response) => {
  if (!req.file) {
    res.status(400).json({ error: 'No statement file uploaded' });
    return;
  }

  const accountId = typeof req.body.accountId === 'string' ? req.body.accountId : undefined;

  const [learnedRules, existingTx] = await Promise.all([
    prisma.merchantRule.findMany({ where: { userId: req.userId } }),
    prisma.transaction.findMany({
      where: {
        userId: req.userId,
        ...(accountId ? { accountId } : {}),
      },
      select: { dedupeHash: true },
    }),
  ]);

  const existingHashes = new Set(existingTx.map((t) => t.dedupeHash));

  try {
    const result = await parseStatementFile(
      req.file.buffer,
      req.file.originalname,
      learnedRules,
      existingHashes
    );
    res.json(result);
  } catch (err) {
    console.error('Statement parse error:', err);
    res.status(422).json({
      error: 'Failed to parse statement file. Please verify the file format.',
    });
  }
});

const importSchema = z.object({
  accountId: z.string().min(1),
  fileName: z.string().min(1),
  fileType: z.enum(['csv', 'xlsx', 'pdf', 'ofx', 'qfx']),
  bankDetected: z.string().default('Generic'),
  periodStart: z.string().nullable().optional(),
  periodEnd: z.string().nullable().optional(),
  updateAccountBalance: z.boolean().default(true),
  transactions: z.array(
    z.object({
      date: z.string(),
      description: z.string().min(1),
      merchant: z.string().optional(),
      amount: z.number(),
      type: z.enum(['INCOME', 'EXPENSE', 'TRANSFER']),
      category: z.string().min(1),
      subCategory: z.string().min(1),
      balanceAfter: z.number().nullable().optional(),
      confidence: z.number().optional(),
      tags: z.array(z.string()).optional(),
    })
  ),
});

router.post('/import', async (req: AuthRequest, res: Response) => {
  const parsed = importSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid import payload', details: parsed.error.flatten() });
    return;
  }

  const data = parsed.data;
  const account = await prisma.account.findFirst({
    where: { id: data.accountId, userId: req.userId },
  });
  if (!account) {
    res.status(404).json({ error: 'Target account not found' });
    return;
  }

  if (data.transactions.length === 0) {
    res.status(400).json({ error: 'No transactions selected for import' });
    return;
  }

  // Final server-side duplicate check for safety
  const existing = await prisma.transaction.findMany({
    where: { userId: req.userId, accountId: account.id },
    select: { dedupeHash: true },
  });
  const existingHashes = new Set(existing.map((t) => t.dedupeHash));

  const toInsert: Array<{
    userId: string;
    accountId: string;
    date: Date;
    description: string;
    merchant: string;
    normalizedMerchant: string;
    amount: number;
    type: string;
    category: string;
    subCategory: string;
    tags: string;
    balanceAfter: number | null;
    confidence: number;
    dedupeHash: string;
  }> = [];
  let duplicateRows = 0;

  for (const tx of data.transactions) {
    const hash = computeDedupeHash(tx.date, tx.amount, tx.description);
    if (existingHashes.has(hash)) {
      duplicateRows++;
      continue;
    }
    existingHashes.add(hash);
    const { merchant, normalizedMerchant } = extractMerchantName(tx.description);
    toInsert.push({
      userId: req.userId!,
      accountId: account.id,
      date: new Date(`${tx.date}T00:00:00.000Z`),
      description: tx.description,
      merchant: tx.merchant || merchant,
      normalizedMerchant,
      amount: tx.amount,
      type: tx.type,
      category: tx.category,
      subCategory: tx.subCategory,
      tags: JSON.stringify(tx.tags || []),
      balanceAfter: tx.balanceAfter ?? null,
      confidence: tx.confidence ?? 0.85,
      dedupeHash: hash,
    });
  }

  const result = await prisma.$transaction(async (txDb) => {
    const uploadRecord = await txDb.statementUpload.create({
      data: {
        userId: req.userId!,
        accountId: account.id,
        fileName: data.fileName,
        fileType: data.fileType,
        bankDetected: data.bankDetected,
        periodStart: data.periodStart ? new Date(`${data.periodStart}T00:00:00.000Z`) : null,
        periodEnd: data.periodEnd ? new Date(`${data.periodEnd}T00:00:00.000Z`) : null,
        totalRows: data.transactions.length,
        importedRows: toInsert.length,
        duplicateRows,
      },
    });

    if (toInsert.length > 0) {
      await txDb.transaction.createMany({
        data: toInsert.map((row) => ({ ...row, uploadId: uploadRecord.id })),
      });

      if (data.updateAccountBalance) {
        const lastWithBal = [...toInsert].reverse().find((r) => r.balanceAfter !== null);
        if (lastWithBal && lastWithBal.balanceAfter !== null) {
          await txDb.account.update({
            where: { id: account.id },
            data: { balance: lastWithBal.balanceAfter },
          });
        } else {
          const delta = toInsert.reduce((sum, r) => sum + r.amount, 0);
          await txDb.account.update({
            where: { id: account.id },
            data: { balance: Math.round((account.balance + delta) * 100) / 100 },
          });
        }
      }
    }

    return uploadRecord;
  });

  res.status(201).json({
    upload: result,
    importedCount: toInsert.length,
    skippedDuplicates: duplicateRows,
  });
});

router.get('/history', async (req: AuthRequest, res: Response) => {
  const uploads = await prisma.statementUpload.findMany({
    where: { userId: req.userId },
    orderBy: { createdAt: 'desc' },
    take: 25,
    include: {
      account: { select: { id: true, name: true, institution: true, type: true } },
    },
  });
  res.json({ uploads });
});

export default router;
