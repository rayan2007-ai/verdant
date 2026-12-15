import bcrypt from 'bcryptjs';
import { prisma } from './lib/prisma';
import { categorizeTransaction } from './services/categorizer';
import { computeDedupeHash } from './services/statementParser';

export async function ensureDemoUserData(userId?: string): Promise<string> {
  const email = 'demo@verdant.finance';
  let user = userId
    ? await prisma.user.findUnique({ where: { id: userId } })
    : await prisma.user.findUnique({ where: { email } });

  if (!user) {
    const passwordHash = await bcrypt.hash('demo1234', 10);
    user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        name: 'Alex Morgan',
        currency: 'USD',
        savingsGoalPct: 25,
        emergencyFundMonths: 6,
      },
    });
  }

  const now = new Date();
  const baseYear = now.getUTCFullYear();
  const baseMonth = now.getUTCMonth(); // 0-indexed
  const todayDay = now.getUTCDate();

  const existingAccounts = await prisma.account.count({ where: { userId: user.id } });
  if (existingAccounts === 0) {
    const checking = await prisma.account.create({
      data: {
        userId: user.id,
        name: 'Chase Total Checking',
        institution: 'Chase',
        type: 'CHECKING',
        currency: 'USD',
        balance: 8420.5,
        lastFour: '4821',
        color: '#059669',
      },
    });

    const credit = await prisma.account.create({
      data: {
        userId: user.id,
        name: 'Sapphire Preferred',
        institution: 'Chase',
        type: 'CREDIT',
        currency: 'USD',
        balance: -1645.2,
        lastFour: '9014',
        color: '#D97706',
      },
    });

    const savings = await prisma.account.create({
      data: {
        userId: user.id,
        name: 'Marcus High-Yield Savings',
        institution: 'Goldman Sachs',
        type: 'SAVINGS',
        currency: 'USD',
        balance: 24650.0,
        lastFour: '3319',
        color: '#0D9488',
      },
    });

    interface SeedTx {
      accountId: string;
      date: string;
      description: string;
      amount: number;
      tags: string[];
      isRecurring?: boolean;
    }

    const seedTxs: SeedTx[] = [];

    for (let mOffset = 5; mOffset >= 0; mOffset--) {
      const d = new Date(Date.UTC(baseYear, baseMonth - mOffset, 1));
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth() + 1;
      const ym = `${y}-${String(m).padStart(2, '0')}`;
      const maxDay = mOffset === 0 ? todayDay : 28;

      const addIfReached = (day: number, tx: Omit<SeedTx, 'date'>) => {
        if (day <= maxDay) {
          seedTxs.push({
            ...tx,
            date: `${ym}-${String(day).padStart(2, '0')}`,
          });
        }
      };

      // Bi-weekly payroll
      addIfReached(1, {
        accountId: checking.id,
        description: 'ACME CORP PAYROLL DIRECT DEP',
        amount: 3450.0,
        tags: ['income', 'salary'],
        isRecurring: true,
      });
      addIfReached(15, {
        accountId: checking.id,
        description: 'ACME CORP PAYROLL DIRECT DEP',
        amount: 3450.0,
        tags: ['income', 'salary'],
        isRecurring: true,
      });

      if (mOffset % 2 === 1) {
        addIfReached(19, {
          accountId: checking.id,
          description: 'STRIPE PAYOUT DESIGN CONSULTING',
          amount: 850.0,
          tags: ['freelance'],
        });
      }

      // Rent & Utilities
      addIfReached(1, {
        accountId: checking.id,
        description: 'AVALON BAY RENT PAYMENT',
        amount: -2150.0,
        tags: ['fixed'],
        isRecurring: true,
      });
      addIfReached(6, {
        accountId: checking.id,
        description: 'CONED ELECTRIC & GAS UTILITY',
        amount: -(118 + (mOffset % 3) * 19),
        tags: ['utilities'],
        isRecurring: true,
      });
      addIfReached(8, {
        accountId: credit.id,
        description: 'VERIZON WIRELESS & FIBER',
        amount: -115.0,
        tags: ['utilities'],
        isRecurring: true,
      });

      // Subscriptions (including overlapping streaming + pricey software/gym for Phase 2 auditor)
      addIfReached(4, {
        accountId: credit.id,
        description: 'NETFLIX.COM STREAMING',
        amount: -22.99,
        tags: ['subscription'],
        isRecurring: true,
      });
      addIfReached(5, {
        accountId: credit.id,
        description: 'HULU PLUS NO ADS',
        amount: -17.99,
        tags: ['subscription'],
        isRecurring: true,
      });
      addIfReached(7, {
        accountId: credit.id,
        description: 'SPOTIFY USA PREMIUM',
        amount: -11.99,
        tags: ['subscription'],
        isRecurring: true,
      });
      addIfReached(10, {
        accountId: credit.id,
        description: 'EQUINOX FITNESS CLUB',
        amount: -210.0,
        tags: ['fitness', 'subscription'],
        isRecurring: true,
      });
      addIfReached(11, {
        accountId: credit.id,
        description: 'ADOBE CREATIVE CLOUD',
        amount: -59.99,
        tags: ['work', 'subscription'],
        isRecurring: true,
      });
      addIfReached(12, {
        accountId: credit.id,
        description: 'OPENAI CHATGPT PLUS',
        amount: -20.0,
        tags: ['work', 'subscription'],
        isRecurring: true,
      });
      addIfReached(14, {
        accountId: credit.id,
        description: 'APPLE.COM/BILL ICLOUD+',
        amount: -9.99,
        tags: ['subscription'],
        isRecurring: true,
      });

      // Groceries
      addIfReached(3, {
        accountId: credit.id,
        description: 'TRADER JOES #104',
        amount: -(94.4 + mOffset * 4.2),
        tags: ['groceries'],
      });
      addIfReached(11, {
        accountId: credit.id,
        description: 'WHOLE FOODS MARKET',
        amount: -(128.65 + (mOffset % 2) * 21.5),
        tags: ['groceries'],
      });
      addIfReached(20, {
        accountId: credit.id,
        description: 'TRADER JOES #104',
        amount: -(86.2 + mOffset * 3.1),
        tags: ['groceries'],
      });
      addIfReached(26, {
        accountId: credit.id,
        description: 'COSTCO WHOLESALE',
        amount: -(164.8 + (mOffset % 3) * 18),
        tags: ['groceries'],
      });

      // Frequent small "Latte Factor" purchases & Dining
      addIfReached(2, {
        accountId: credit.id,
        description: 'STARBUCKS STORE #4921',
        amount: -6.75,
        tags: ['coffee'],
      });
      addIfReached(5, {
        accountId: credit.id,
        description: 'BLUE BOTTLE COFFEE',
        amount: -7.5,
        tags: ['coffee'],
      });
      addIfReached(9, {
        accountId: credit.id,
        description: 'SWEETGREEN SALAD',
        amount: -18.45,
        tags: ['lunch'],
      });
      addIfReached(13, {
        accountId: credit.id,
        description: 'STARBUCKS STORE #4921',
        amount: -6.45,
        tags: ['coffee'],
      });
      addIfReached(17, {
        accountId: credit.id,
        description: 'BLUE BOTTLE COFFEE',
        amount: -8.25,
        tags: ['coffee'],
      });
      addIfReached(16, {
        accountId: credit.id,
        description: 'DOORDASH*THAI KITCHEN',
        amount: -(42.8 + mOffset * 2.5),
        tags: ['delivery'],
      });
      addIfReached(21, {
        accountId: credit.id,
        description: 'OSTERIA MOZZA DINING',
        amount: -(92.0 + (mOffset % 2) * 24),
        tags: ['dining'],
      });
      addIfReached(24, {
        accountId: credit.id,
        description: 'CHIPOTLE ONLINE',
        amount: -16.85,
        tags: ['lunch'],
      });

      // Transport
      addIfReached(5, {
        accountId: credit.id,
        description: 'MTA NYCT PAYGO TRANSIT',
        amount: -34.0,
        tags: ['commute'],
      });
      addIfReached(14, {
        accountId: credit.id,
        description: 'UBER TRIP HELP.UBER.COM',
        amount: -(28.4 + mOffset * 2),
        tags: ['rideshare'],
      });
      addIfReached(22, {
        accountId: credit.id,
        description: 'SHELL OIL 574421',
        amount: -52.3,
        tags: ['fuel'],
      });

      // Healthcare & Shopping (with an anomaly spike in month 0)
      addIfReached(11, {
        accountId: credit.id,
        description: 'CVS/PHARMACY #0214',
        amount: -29.4,
        tags: ['health'],
      });
      if (mOffset === 0) {
        addIfReached(9, {
          accountId: credit.id,
          description: 'BEST BUY APPLE ACCESSORIES',
          amount: -489.0,
          tags: ['electronics', 'anomaly'],
        });
      }
      if (mOffset % 2 === 0) {
        addIfReached(13, {
          accountId: credit.id,
          description: 'AMZN MKTP US*2K81A9',
          amount: -(78.9 + mOffset * 11),
          tags: ['shopping'],
        });
      }
      if (mOffset === 2) {
        addIfReached(18, {
          accountId: credit.id,
          description: 'DELTA AIR LINES',
          amount: -384.0,
          tags: ['vacation', 'travel'],
        });
        addIfReached(20, {
          accountId: credit.id,
          description: 'AIRBNB * HM92831',
          amount: -440.0,
          tags: ['vacation', 'travel'],
        });
      }
      if (mOffset === 1) {
        addIfReached(17, {
          accountId: credit.id,
          description: 'UNIQLO SOHO NYC',
          amount: -134.5,
          tags: ['clothing'],
        });
      }

      // Savings transfer & HYSA interest
      addIfReached(16, {
        accountId: checking.id,
        description: 'ONLINE TRANSFER TO MARCUS SAVINGS',
        amount: -900.0,
        tags: ['savings'],
        isRecurring: true,
      });
      addIfReached(16, {
        accountId: savings.id,
        description: 'ONLINE TRANSFER FROM CHASE CHECKING',
        amount: 900.0,
        tags: ['savings'],
        isRecurring: true,
      });
      addIfReached(27, {
        accountId: savings.id,
        description: 'MARCUS APY INTEREST PAYMENT',
        amount: 88.4 + (5 - mOffset) * 3.1,
        tags: ['interest'],
        isRecurring: true,
      });
    }

    await prisma.transaction.createMany({
      data: seedTxs.map((tx) => {
        const cat = categorizeTransaction(tx.description, tx.amount);
        return {
          userId: user!.id,
          accountId: tx.accountId,
          date: new Date(`${tx.date}T00:00:00.000Z`),
          description: tx.description,
          merchant: cat.merchant,
          normalizedMerchant: cat.normalizedMerchant,
          amount: tx.amount,
          type: cat.type,
          category: cat.category,
          subCategory: cat.subCategory,
          tags: JSON.stringify(tx.tags),
          isRecurring: Boolean(tx.isRecurring),
          confidence: cat.confidence,
          dedupeHash: computeDedupeHash(tx.date, tx.amount, tx.description),
        };
      }),
    });
  }

  // Seed Phase 3 Wishlist items if none exist
  const existingWishlist = await prisma.wishlistItem.count({ where: { userId: user.id } });
  if (existingWishlist === 0) {
    const plusMonths = (m: number) => new Date(Date.UTC(baseYear, baseMonth + m, 15));
    await prisma.wishlistItem.createMany({
      data: [
        {
          userId: user.id,
          name: 'MacBook Pro 14" M4',
          estimatedCost: 2000,
          priority: 'NEED',
          targetDate: plusMonths(3),
          category: 'Shopping',
          notes: 'Primary workstation upgrade for freelance design projects',
          isShared: false,
          status: 'PLANNED',
        },
        {
          userId: user.id,
          name: 'Ergonomic Task Chair',
          estimatedCost: 680,
          priority: 'WANT',
          targetDate: plusMonths(2),
          category: 'Housing',
          notes: 'Home office posture upgrade',
          isShared: false,
          status: 'PLANNED',
        },
        {
          userId: user.id,
          name: 'Japan Autumn Trip (10 Days)',
          estimatedCost: 3400,
          priority: 'DREAM',
          targetDate: plusMonths(9),
          category: 'Entertainment',
          notes: 'Flights + rail pass + Kyoto ryokan',
          isShared: true,
          sharedWith: 'Partner (Jamie)',
          status: 'PLANNED',
        },
      ],
    });
  }

  // Seed Phase 3 Debt items if none exist
  const existingDebts = await prisma.debtItem.count({ where: { userId: user.id } });
  if (existingDebts === 0) {
    await prisma.debtItem.createMany({
      data: [
        {
          userId: user.id,
          name: 'Sapphire Preferred Card',
          balance: 1645.2,
          apr: 21.49,
          minPayment: 65,
        },
        {
          userId: user.id,
          name: 'Civic Auto Loan',
          balance: 7850.0,
          apr: 5.9,
          minPayment: 260,
        },
        {
          userId: user.id,
          name: 'Federal Student Loan',
          balance: 11200.0,
          apr: 4.5,
          minPayment: 145,
        },
      ],
    });
  }

  // Seed a default custom scenario if none exist
  const existingScenarios = await prisma.scenario.count({ where: { userId: user.id } });
  if (existingScenarios === 0) {
    await prisma.scenario.create({
      data: {
        userId: user.id,
        name: 'Lean Subscriptions + Side Consulting',
        incomeDeltaMonthly: 400,
        expenseReductionPct: 10,
        extraSavingsMonthly: 200,
        appliedSavingsMonthly: 185,
        horizonMonths: 12,
      },
    });
  }

  return user.id;
}

if (require.main === module) {
  ensureDemoUserData()
    .then((id) => {
      console.log('Seeded demo user:', id);
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
