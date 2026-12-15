export const CATEGORY_TAXONOMY: Record<string, string[]> = {
  Housing: ['Rent & Mortgage', 'Utilities', 'Internet & Phone', 'Maintenance & Home', 'Insurance'],
  Food: ['Groceries', 'Dining Out', 'Coffee & Cafes', 'Delivery', 'Bars & Bakery'],
  Transport: ['Gas & Fuel', 'Rideshare & Taxi', 'Public Transit', 'Parking & Tolls', 'Auto & Maintenance', 'Flights & Travel'],
  Shopping: ['General Retail', 'Clothing & Apparel', 'Electronics', 'Home Goods', 'Personal Care'],
  Subscriptions: ['Streaming & Media', 'Software & Cloud', 'Fitness & Wellness', 'News & Memberships'],
  Entertainment: ['Movies & Events', 'Gaming', 'Hobbies', 'Vacation & Lodging'],
  Healthcare: ['Pharmacy', 'Doctor & Dental', 'Health Insurance', 'Vision & Therapy'],
  Income: ['Salary & Payroll', 'Freelance & Side Hustle', 'Interest & Dividends', 'Refunds & Cashback'],
  Transfers: ['Credit Card Payment', 'Internal Transfer', 'Savings & Investing', 'Peer Transfer'],
  Other: ['ATM & Cash', 'Fees & Charges', 'Gifts & Donations', 'Education', 'Uncategorized'],
};

interface CategoryRule {
  patterns: RegExp[];
  category: string;
  subCategory: string;
  confidence: number;
  typeHint?: 'INCOME' | 'EXPENSE' | 'TRANSFER';
}

const BUILTIN_RULES: CategoryRule[] = [
  // Income
  {
    patterns: [/payroll/i, /direct dep/i, /salary/i, /adp /i, /gusto/i, /workday/i, /paycheck/i],
    category: 'Income',
    subCategory: 'Salary & Payroll',
    confidence: 0.96,
    typeHint: 'INCOME',
  },
  {
    patterns: [/stripe payout/i, /upwork/i, /fiverr/i, /freelance/i, /consulting/i, /invoice pmt/i],
    category: 'Income',
    subCategory: 'Freelance & Side Hustle',
    confidence: 0.9,
    typeHint: 'INCOME',
  },
  {
    patterns: [/interest payment/i, /dividend/i, /yield/i, /apy interest/i],
    category: 'Income',
    subCategory: 'Interest & Dividends',
    confidence: 0.94,
    typeHint: 'INCOME',
  },
  {
    patterns: [/cashback/i, /cash back/i, /rebate/i, /refund/i],
    category: 'Income',
    subCategory: 'Refunds & Cashback',
    confidence: 0.85,
    typeHint: 'INCOME',
  },

  // Transfers
  {
    patterns: [/payment thank you/i, /autopay/i, /chase card/i, /citi card/i, /capital one pmt/i, /amex epayment/i, /credit crd/i, /card payment/i],
    category: 'Transfers',
    subCategory: 'Credit Card Payment',
    confidence: 0.95,
    typeHint: 'TRANSFER',
  },
  {
    patterns: [/online transfer/i, /internal transfer/i, /xfer/i, /ach transfer/i, /transfer to/i, /transfer from/i],
    category: 'Transfers',
    subCategory: 'Internal Transfer',
    confidence: 0.92,
    typeHint: 'TRANSFER',
  },
  {
    patterns: [/vanguard/i, /fidelity/i, /schwab/i, /wealthfront/i, /betterment/i, /robinhood/i, /coinbase/i, /marcus savings/i],
    category: 'Transfers',
    subCategory: 'Savings & Investing',
    confidence: 0.9,
    typeHint: 'TRANSFER',
  },
  {
    patterns: [/venmo/i, /zelle/i, /cash app/i, /paypal transfer/i],
    category: 'Transfers',
    subCategory: 'Peer Transfer',
    confidence: 0.85,
    typeHint: 'TRANSFER',
  },

  // Housing
  {
    patterns: [/rent/i, /mortgage/i, /avalon/i, /equity residential/i, /greystar/i, /landlord/i, /hoa /i, /property mgmt/i],
    category: 'Housing',
    subCategory: 'Rent & Mortgage',
    confidence: 0.96,
  },
  {
    patterns: [/coned/i, /pg&e/i, /pge/i, /duke energy/i, /electric/i, /water util/i, /gas bill/i, /national grid/i, /municipal util/i],
    category: 'Housing',
    subCategory: 'Utilities',
    confidence: 0.93,
  },
  {
    patterns: [/comcast/i, /xfinity/i, /verizon/i, /at&t/i, /t-mobile/i, /tmobile/i, /spectrum/i, /google fiber/i, /mint mobile/i],
    category: 'Housing',
    subCategory: 'Internet & Phone',
    confidence: 0.93,
  },
  {
    patterns: [/home depot/i, /lowe'?s/i, /ace hardware/i, /ikea/i, /wayfair/i],
    category: 'Housing',
    subCategory: 'Maintenance & Home',
    confidence: 0.86,
  },
  {
    patterns: [/geico/i, /state farm/i, /progressive/i, /lemonade ins/i, /allstate/i, /renters ins/i],
    category: 'Housing',
    subCategory: 'Insurance',
    confidence: 0.91,
  },

  // Food
  {
    patterns: [/whole foods/i, /trader joe/i, /kroger/i, /safeway/i, /publix/i, /wegmans/i, /aldi/i, /costco/i, /sprouts/i, /heb /i, /target grocery/i, /instacart/i, /fresh market/i],
    category: 'Food',
    subCategory: 'Groceries',
    confidence: 0.94,
  },
  {
    patterns: [/starbucks/i, /blue bottle/i, /peet'?s/i, /philz/i, /dunkin/i, /coffee/i, /cafe/i, /espresso/i, /roasters/i],
    category: 'Food',
    subCategory: 'Coffee & Cafes',
    confidence: 0.93,
  },
  {
    patterns: [/doordash/i, /uber eats/i, /ubereats/i, /grubhub/i, /postmates/i, /seamless/i, /caviar/i],
    category: 'Food',
    subCategory: 'Delivery',
    confidence: 0.95,
  },
  {
    patterns: [/chipotle/i, /sweetgreen/i, /cava/i, /panera/i, /shake shack/i, /mcdonald/i, /chick-fil-a/i, /sushi/i, /bistro/i, /ramen/i, /taco/i, /pizza/i, /restaurant/i, /kitchen/i, /grill/i, /diner/i, /thai/i, /indian/i, /trattoria/i, /osteria/i],
    category: 'Food',
    subCategory: 'Dining Out',
    confidence: 0.89,
  },
  {
    patterns: [/bakery/i, /patisserie/i, /brewery/i, /taproom/i, /pub /i, /wine/i, /cocktail/i],
    category: 'Food',
    subCategory: 'Bars & Bakery',
    confidence: 0.86,
  },

  // Subscriptions
  {
    patterns: [/netflix/i, /spotify/i, /hulu/i, /disney\+/i, /disney plus/i, /hbo/i, /max\.com/i, /apple\.com\/bill/i, /youtube premium/i, /audible/i, /paramount/i, /peacock/i],
    category: 'Subscriptions',
    subCategory: 'Streaming & Media',
    confidence: 0.96,
  },
  {
    patterns: [/icloud/i, /dropbox/i, /notion/i, /figma/i, /github/i, /openai/i, /chatgpt/i, /claude/i, /anthropic/i, /adobe/i, /microsoft 365/i, /1password/i, /google one/i, /aws/i],
    category: 'Subscriptions',
    subCategory: 'Software & Cloud',
    confidence: 0.95,
  },
  {
    patterns: [/equinox/i, /peloton/i, /planet fitness/i, /orangetheory/i, /classpass/i, /ymca/i, /soulcycle/i, /gym/i, /fitness/i, /headspace/i, /calm\.com/i],
    category: 'Subscriptions',
    subCategory: 'Fitness & Wellness',
    confidence: 0.92,
  },
  {
    patterns: [/nytimes/i, /new york times/i, /wsj/i, /wall street journal/i, /substack/i, /medium/i, /patreon/i, /economist/i, /amazon prime/i],
    category: 'Subscriptions',
    subCategory: 'News & Memberships',
    confidence: 0.92,
  },

  // Transport
  {
    patterns: [/uber(?! eats)/i, /lyft/i, /curb/i, /taxi/i],
    category: 'Transport',
    subCategory: 'Rideshare & Taxi',
    confidence: 0.94,
  },
  {
    patterns: [/shell/i, /chevron/i, /exxon/i, /mobil/i, /bp /i, /arco/i, /sunoco/i, /texaco/i, /76 /i, /gas/i, /fuel/i, /evgo/i, /chargepoint/i, /supercharger/i],
    category: 'Transport',
    subCategory: 'Gas & Fuel',
    confidence: 0.93,
  },
  {
    patterns: [/mta/i, /bart/i, /metro/i, /transit/i, /caltrain/i, /amtrak/i, /nj transit/i, /mbta/i, /clipper/i, /omny/i],
    category: 'Transport',
    subCategory: 'Public Transit',
    confidence: 0.93,
  },
  {
    patterns: [/parking/i, /spothero/i, /parkwhiz/i, /ezpass/i, /e-zpass/i, /fastrak/i, /toll/i],
    category: 'Transport',
    subCategory: 'Parking & Tolls',
    confidence: 0.91,
  },
  {
    patterns: [/delta/i, /united air/i, /american air/i, /southwest/i, /jetblue/i, /alaska air/i, /expedia/i],
    category: 'Transport',
    subCategory: 'Flights & Travel',
    confidence: 0.91,
  },

  // Healthcare
  {
    patterns: [/cvs/i, /walgreens/i, /rite aid/i, /pharmacy/i, /duane reade/i],
    category: 'Healthcare',
    subCategory: 'Pharmacy',
    confidence: 0.92,
  },
  {
    patterns: [/medical/i, /clinic/i, /hospital/i, /dental/i, /dentist/i, /kaiser/i, /one medical/i, /urgent care/i, /quest diag/i, /labcorp/i],
    category: 'Healthcare',
    subCategory: 'Doctor & Dental',
    confidence: 0.92,
  },
  {
    patterns: [/optometry/i, /warby parker/i, /therapy/i, /betterhelp/i],
    category: 'Healthcare',
    subCategory: 'Vision & Therapy',
    confidence: 0.9,
  },

  // Shopping
  {
    patterns: [/amazon/i, /amzn/i, /target(?! grocery)/i, /walmart/i, /best buy/i, /apple store/i, /nordstrom/i, /uniqlo/i, /zara/i, /j\.?crew/i, /nike/i, /lululemon/i, /rei /i, /sephora/i, /ulta/i, /etsy/i],
    category: 'Shopping',
    subCategory: 'General Retail',
    confidence: 0.87,
  },

  // Entertainment
  {
    patterns: [/amc/i, /regal/i, /alamo/i, /ticketmaster/i, /stubhub/i, /seatgeek/i, /concert/i, /museum/i, /cinema/i],
    category: 'Entertainment',
    subCategory: 'Movies & Events',
    confidence: 0.91,
  },
  {
    patterns: [/steam/i, /playstation/i, /nintendo/i, /xbox/i, /twitch/i],
    category: 'Entertainment',
    subCategory: 'Gaming',
    confidence: 0.93,
  },
  {
    patterns: [/airbnb/i, /vrbo/i, /marriott/i, /hilton/i, /hyatt/i, /hotel/i, /resort/i],
    category: 'Entertainment',
    subCategory: 'Vacation & Lodging',
    confidence: 0.91,
  },

  // Other
  {
    patterns: [/atm /i, /cash withdrawal/i, /teller/i],
    category: 'Other',
    subCategory: 'ATM & Cash',
    confidence: 0.92,
  },
  {
    patterns: [/overdraft/i, /monthly fee/i, /foreign trans/i, /wire fee/i, /late fee/i, /annual fee/i],
    category: 'Other',
    subCategory: 'Fees & Charges',
    confidence: 0.92,
  },
  {
    patterns: [/donation/i, /gofundme/i, /red cross/i, /charity/i, /wikimedia/i],
    category: 'Other',
    subCategory: 'Gifts & Donations',
    confidence: 0.9,
  },
];

export function extractMerchantName(rawDescription: string): {
  merchant: string;
  normalizedMerchant: string;
} {
  let cleaned = rawDescription
    .replace(/^(POS PURCHASE|DEBIT CARD PURCHASE|RECURRING DEBIT|ACH WITHDRAWAL|ACH DEPOSIT|ONLINE PAYMENT|CARD PURCHASE|PURCHASE AUTHORIZED ON \d+\/\d+)\s+/i, '')
    .replace(/^(SQ \*|TST\*|PAYPAL \*|SP \*|DD \*|UBER \*|AMZN MKTP US\*)/i, (m) => {
      if (/AMZN/i.test(m)) return 'Amazon ';
      if (/DD \*/i.test(m)) return 'DoorDash ';
      if (/UBER \*/i.test(m)) return 'Uber ';
      return '';
    })
    .replace(/\s+#\d+\b/g, '')
    .replace(/\b\d{4,}\b/g, '')
    .replace(/\b(CA|NY|TX|WA|IL|FL|MA|CO|GA|OR|VA|NJ|PA|US|USA)\s*$/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (!cleaned) cleaned = rawDescription.trim();

  // Title-case cleanly while preserving short acronyms
  const merchant = cleaned
    .split(/\s+/)
    .slice(0, 4)
    .map((word) => {
      if (word.length <= 3 && word === word.toUpperCase() && /^[A-Z]+$/.test(word)) {
        return word;
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');

  const normalizedMerchant = cleaned
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return { merchant: merchant || rawDescription.slice(0, 32), normalizedMerchant };
}

export interface LearnedRule {
  pattern: string;
  category: string;
  subCategory: string;
}

export interface CategorizationResult {
  merchant: string;
  normalizedMerchant: string;
  category: string;
  subCategory: string;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  confidence: number;
  matchedBy: 'learned' | 'rule' | 'fallback';
}

export function categorizeTransaction(
  description: string,
  amount: number,
  learnedRules: LearnedRule[] = [],
  bankCategoryHint?: string
): CategorizationResult {
  const { merchant, normalizedMerchant } = extractMerchantName(description);
  const defaultType: 'INCOME' | 'EXPENSE' | 'TRANSFER' = amount >= 0 ? 'INCOME' : 'EXPENSE';

  // 1. Check user's learned rules first
  const sortedRules = [...learnedRules].sort((a, b) => b.pattern.length - a.pattern.length);
  for (const rule of sortedRules) {
    const p = rule.pattern.toLowerCase().trim();
    if (p && (normalizedMerchant.includes(p) || description.toLowerCase().includes(p))) {
      const inferredType: 'INCOME' | 'EXPENSE' | 'TRANSFER' =
        rule.category === 'Transfers'
          ? 'TRANSFER'
          : rule.category === 'Income' || amount > 0
            ? 'INCOME'
            : 'EXPENSE';
      return {
        merchant,
        normalizedMerchant,
        category: rule.category,
        subCategory: rule.subCategory,
        type: inferredType,
        confidence: 1.0,
        matchedBy: 'learned',
      };
    }
  }

  // 2. Built-in pattern rules
  for (const rule of BUILTIN_RULES) {
    if (rule.patterns.some((rx) => rx.test(description) || rx.test(normalizedMerchant))) {
      let txType: 'INCOME' | 'EXPENSE' | 'TRANSFER' = defaultType;
      if (rule.typeHint === 'TRANSFER') {
        txType = 'TRANSFER';
      } else if (rule.typeHint === 'INCOME' && amount > 0) {
        txType = 'INCOME';
      } else if (amount < 0) {
        txType = 'EXPENSE';
      }

      return {
        merchant,
        normalizedMerchant,
        category: rule.category,
        subCategory: rule.subCategory,
        type: txType,
        confidence: rule.confidence,
        matchedBy: 'rule',
      };
    }
  }

  // 3. Bank CSV category hint fallback (Chase/Capital One provide a Category column)
  if (bankCategoryHint) {
    const hint = bankCategoryHint.toLowerCase();
    if (hint.includes('grocer') || hint.includes('food') || hint.includes('dining') || hint.includes('restaurant')) {
      return {
        merchant,
        normalizedMerchant,
        category: 'Food',
        subCategory: hint.includes('grocer') ? 'Groceries' : 'Dining Out',
        type: defaultType,
        confidence: 0.72,
        matchedBy: 'rule',
      };
    }
    if (hint.includes('travel') || hint.includes('gas') || hint.includes('auto') || hint.includes('transport')) {
      return {
        merchant,
        normalizedMerchant,
        category: 'Transport',
        subCategory: hint.includes('gas') ? 'Gas & Fuel' : 'Flights & Travel',
        type: defaultType,
        confidence: 0.72,
        matchedBy: 'rule',
      };
    }
    if (hint.includes('shop') || hint.includes('merchandise')) {
      return {
        merchant,
        normalizedMerchant,
        category: 'Shopping',
        subCategory: 'General Retail',
        type: defaultType,
        confidence: 0.7,
        matchedBy: 'rule',
      };
    }
    if (hint.includes('health') || hint.includes('medical')) {
      return {
        merchant,
        normalizedMerchant,
        category: 'Healthcare',
        subCategory: 'Doctor & Dental',
        type: defaultType,
        confidence: 0.72,
        matchedBy: 'rule',
      };
    }
    if (hint.includes('entertainment')) {
      return {
        merchant,
        normalizedMerchant,
        category: 'Entertainment',
        subCategory: 'Movies & Events',
        type: defaultType,
        confidence: 0.72,
        matchedBy: 'rule',
      };
    }
  }

  // 4. Fallback
  if (amount > 0) {
    return {
      merchant,
      normalizedMerchant,
      category: 'Income',
      subCategory: 'Refunds & Cashback',
      type: 'INCOME',
      confidence: 0.55,
      matchedBy: 'fallback',
    };
  }

  return {
    merchant,
    normalizedMerchant,
    category: 'Other',
    subCategory: 'Uncategorized',
    type: 'EXPENSE',
    confidence: 0.4,
    matchedBy: 'fallback',
  };
}
