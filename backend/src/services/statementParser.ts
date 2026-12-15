import crypto from 'crypto';
import * as XLSX from 'xlsx';
import pdfParse from 'pdf-parse';
import { categorizeTransaction, LearnedRule } from './categorizer';

export interface ParsedTransactionRow {
  tempId: string;
  date: string; // ISO YYYY-MM-DD
  description: string;
  merchant: string;
  normalizedMerchant: string;
  amount: number; // positive = inflow, negative = outflow
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  category: string;
  subCategory: string;
  balanceAfter: number | null;
  confidence: number;
  dedupeHash: string;
  isDuplicate: boolean;
  duplicateReason?: string;
}

export interface StatementParseResult {
  fileName: string;
  fileType: 'csv' | 'xlsx' | 'pdf' | 'ofx' | 'qfx';
  bankDetected: string;
  accountTypeSuggested: 'CHECKING' | 'SAVINGS' | 'CREDIT' | 'INVESTMENT';
  currency: string;
  periodStart: string | null;
  periodEnd: string | null;
  totalRows: number;
  duplicateCount: number;
  transactions: ParsedTransactionRow[];
  warnings: string[];
}

interface RawRow {
  date: Date;
  description: string;
  amount: number;
  balanceAfter: number | null;
  bankCategory?: string;
}

export function computeDedupeHash(dateIso: string, amount: number, description: string): string {
  const cents = Math.round(amount * 100);
  const normDesc = description
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 64);
  return crypto.createHash('sha256').update(`${dateIso}|${cents}|${normDesc}`).digest('hex');
}

function parseAmount(val: unknown): number | null {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? Math.round(val * 100) / 100 : null;
  }
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed || trimmed === '-' || trimmed === '--') return null;

  const isParenNeg = /^\(.*\)$/.test(trimmed);
  const isTrailingMinus = /-$/.test(trimmed);
  const cleaned = trimmed.replace(/[$,()\s]/g, '').replace(/-$/, '');
  const num = Number.parseFloat(cleaned);
  if (!Number.isFinite(num)) return null;

  const signed = (isParenNeg || isTrailingMinus) && num > 0 ? -num : num;
  return Math.round(signed * 100) / 100;
}

function parseFlexibleDate(val: unknown, fallbackYear?: number): Date | null {
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return new Date(Date.UTC(val.getFullYear(), val.getMonth(), val.getDate()));
  }
  if (typeof val === 'number' && val > 20000 && val < 80000) {
    // Excel serial date
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed) {
      return new Date(Date.UTC(parsed.y, parsed.m - 1, parsed.d));
    }
  }
  if (typeof val !== 'string') return null;
  const s = val.trim();
  if (!s) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) {
    return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  }

  // MM/DD/YYYY or MM-DD-YYYY or MM/DD/YY
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (m) {
    let year = Number(m[3]);
    if (year < 100) year += year >= 70 ? 1900 : 2000;
    const month = Number(m[1]);
    const day = Number(m[2]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return new Date(Date.UTC(year, month - 1, day));
    }
  }

  // MM/DD (common in PDF statements where year is in header)
  m = s.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (m && fallbackYear) {
    const month = Number(m[1]);
    const day = Number(m[2]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return new Date(Date.UTC(fallbackYear, month - 1, day));
    }
  }

  // OFX date YYYYMMDD...
  m = s.match(/^(\d{4})(\d{2})(\d{2})/);
  if (m) {
    return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  }

  // Month name formats: Jan 15, 2026 or 15 Jan 2026
  const parsed = Date.parse(s);
  if (!Number.isNaN(parsed)) {
    const d = new Date(parsed);
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  }

  return null;
}

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function parseCsvMatrix(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  const clean = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cell.trim());
        cell = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(cell.trim());
        if (row.some((c) => c !== '')) rows.push(row);
        row = [];
        cell = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(cell.trim());
        if (row.some((c) => c !== '')) rows.push(row);
        row = [];
        cell = '';
      } else {
        cell += ch;
      }
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c !== '')) rows.push(row);
  }
  return rows;
}

function detectBankAndMapGrid(matrix: string[][]): {
  bankDetected: string;
  accountTypeSuggested: 'CHECKING' | 'SAVINGS' | 'CREDIT' | 'INVESTMENT';
  rows: RawRow[];
  warnings: string[];
} {
  const warnings: string[] = [];
  if (matrix.length === 0) {
    return { bankDetected: 'Generic', accountTypeSuggested: 'CHECKING', rows: [], warnings: ['Empty spreadsheet'] };
  }

  // Find header row (skip BoA summary preamble lines like "Description,,Summary Amt.")
  let headerIdx = 0;
  for (let i = 0; i < Math.min(matrix.length, 15); i++) {
    const joined = matrix[i].join(',').toLowerCase();
    if (
      (joined.includes('date') && (joined.includes('description') || joined.includes('payee') || joined.includes('memo'))) ||
      (joined.includes('posting date') && joined.includes('amount')) ||
      (joined.includes('transaction date') && (joined.includes('debit') || joined.includes('amount')))
    ) {
      headerIdx = i;
      break;
    }
  }

  const firstRow = matrix[headerIdx].map((h) => h.toLowerCase().trim());
  const joinedHeader = firstRow.join('|');

  let bankDetected = 'Generic CSV';
  let accountTypeSuggested: 'CHECKING' | 'SAVINGS' | 'CREDIT' | 'INVESTMENT' = 'CHECKING';

  // Detect Wells Fargo headerless format: 5 cols -> Date, Amount, *, CheckNum, Description
  const looksLikeDate = parseFlexibleDate(matrix[0][0]) !== null;
  if (looksLikeDate && matrix[0].length >= 4 && parseAmount(matrix[0][1]) !== null) {
    bankDetected = 'Wells Fargo';
    const rows: RawRow[] = [];
    for (const r of matrix) {
      const date = parseFlexibleDate(r[0]);
      const amount = parseAmount(r[1]);
      const description = (r[4] || r[3] || r[2] || '').trim();
      if (date && amount !== null && description) {
        rows.push({ date, description, amount, balanceAfter: null });
      }
    }
    return { bankDetected, accountTypeSuggested, rows, warnings };
  }

  // Detect specific bank headers
  if (joinedHeader.includes('details') && joinedHeader.includes('posting date') && joinedHeader.includes('slip')) {
    bankDetected = 'Chase (Checking)';
    accountTypeSuggested = 'CHECKING';
  } else if (joinedHeader.includes('transaction date') && joinedHeader.includes('post date') && joinedHeader.includes('category') && joinedHeader.includes('memo')) {
    bankDetected = 'Chase (Credit Card)';
    accountTypeSuggested = 'CREDIT';
  } else if (joinedHeader.includes('running bal') || (joinedHeader.includes('payee') && joinedHeader.includes('reference number'))) {
    bankDetected = 'Bank of America';
    accountTypeSuggested = 'CHECKING';
  } else if (joinedHeader.includes('card no.') && joinedHeader.includes('debit') && joinedHeader.includes('credit')) {
    bankDetected = 'Capital One';
    accountTypeSuggested = 'CREDIT';
  } else if (joinedHeader.includes('status') && joinedHeader.includes('debit') && joinedHeader.includes('credit')) {
    bankDetected = 'Citi';
    accountTypeSuggested = 'CREDIT';
  }

  // Generic flexible column index finder (prioritizes candidate order & exact matches)
  const findCol = (candidates: string[]) => {
    for (const c of candidates) {
      const exact = firstRow.findIndex((h) => h === c);
      if (exact !== -1) return exact;
    }
    for (const c of candidates) {
      const partial = firstRow.findIndex((h) => h.includes(c));
      if (partial !== -1) return partial;
    }
    return -1;
  };

  const dateCol = findCol(['transaction date', 'posting date', 'posted date', 'date']);
  const descCol = findCol(['description', 'payee', 'merchant', 'name', 'memo', 'details']);
  const amountCol = findCol(['amount', 'amt']);
  const debitCol = findCol(['debit', 'withdrawal', 'outflow', 'charge']);
  const creditCol = findCol(['credit', 'deposit', 'inflow', 'payment']);
  const balanceCol = findCol(['running bal', 'balance']);
  const categoryCol = findCol(['category']);
  const typeCol = findCol(['type', 'details']);

  if (dateCol === -1 || descCol === -1 || (amountCol === -1 && debitCol === -1 && creditCol === -1)) {
    warnings.push('Could not reliably match standard CSV columns (Date, Description, Amount/Debit/Credit).');
    return { bankDetected, accountTypeSuggested, rows: [], warnings };
  }

  const rows: RawRow[] = [];
  for (let i = headerIdx + 1; i < matrix.length; i++) {
    const r = matrix[i];
    if (!r || r.length === 0) continue;

    const date = parseFlexibleDate(r[dateCol]);
    const description = (r[descCol] || '').trim();
    if (!date || !description) continue;

    // Skip BoA beginning balance summary rows
    if (/beginning balance/i.test(description)) continue;

    let amount: number | null = null;
    if (amountCol !== -1) {
      amount = parseAmount(r[amountCol]);
      // Some banks list positive amounts with a Type column ("DEBIT"/"CREDIT")
      if (amount !== null && typeCol !== -1) {
        const t = (r[typeCol] || '').toLowerCase();
        if ((t === 'debit' || t === 'dr') && amount > 0) amount = -amount;
        if ((t === 'credit' || t === 'cr') && amount < 0) amount = Math.abs(amount);
      }
    } else {
      const debit = debitCol !== -1 ? parseAmount(r[debitCol]) : null;
      const credit = creditCol !== -1 ? parseAmount(r[creditCol]) : null;
      if (debit !== null && debit !== 0) {
        amount = -Math.abs(debit);
      } else if (credit !== null && credit !== 0) {
        amount = Math.abs(credit);
      }
    }

    if (amount === null) continue;

    const balanceAfter = balanceCol !== -1 ? parseAmount(r[balanceCol]) : null;
    const bankCategory = categoryCol !== -1 ? r[categoryCol] : undefined;

    rows.push({ date, description, amount, balanceAfter, bankCategory });
  }

  return { bankDetected, accountTypeSuggested, rows, warnings };
}

function parseOfxContent(content: string): {
  bankDetected: string;
  accountTypeSuggested: 'CHECKING' | 'SAVINGS' | 'CREDIT' | 'INVESTMENT';
  currency: string;
  rows: RawRow[];
  warnings: string[];
} {
  const warnings: string[] = [];
  const getTag = (block: string, tag: string): string | undefined => {
    const rx = new RegExp(`<${tag}>([^<\\r\\n]+)`, 'i');
    const m = block.match(rx);
    return m ? m[1].trim() : undefined;
  };

  const currency = getTag(content, 'CURDEF') || 'USD';
  const acctTypeRaw = (getTag(content, 'ACCTTYPE') || '').toUpperCase();
  const isCreditCard = /CREDITCARDMSGSRSV1/i.test(content) || acctTypeRaw === 'CREDITLINE';
  const accountTypeSuggested: 'CHECKING' | 'SAVINGS' | 'CREDIT' | 'INVESTMENT' = isCreditCard
    ? 'CREDIT'
    : acctTypeRaw === 'SAVINGS'
      ? 'SAVINGS'
      : 'CHECKING';

  const org = getTag(content, 'ORG') || getTag(content, 'FI') || '';
  const bankDetected = org ? `${org} (OFX)` : 'OFX / QFX Bank';

  const trnBlocks = content.split(/<STMTTRN>/i).slice(1);
  const rows: RawRow[] = [];

  for (const rawBlock of trnBlocks) {
    const block = rawBlock.split(/<\/STMTTRN>/i)[0];
    const dtStr = getTag(block, 'DTPOSTED') || getTag(block, 'DTUSER');
    const amtStr = getTag(block, 'TRNAMT');
    const name = getTag(block, 'NAME') || '';
    const memo = getTag(block, 'MEMO') || '';
    const trnType = (getTag(block, 'TRNTYPE') || '').toUpperCase();

    const date = parseFlexibleDate(dtStr);
    let amount = parseAmount(amtStr);
    const description = [name, memo && memo !== name ? memo : ''].filter(Boolean).join(' - ').trim();

    if (!date || amount === null || !description) continue;
    if (trnType === 'DEBIT' && amount > 0) amount = -amount;

    rows.push({ date, description, amount, balanceAfter: null });
  }

  if (rows.length === 0) {
    warnings.push('No <STMTTRN> transaction blocks found in OFX/QFX file.');
  }

  return { bankDetected, accountTypeSuggested, currency, rows, warnings };
}

async function parsePdfContent(buffer: Buffer): Promise<{
  bankDetected: string;
  accountTypeSuggested: 'CHECKING' | 'SAVINGS' | 'CREDIT' | 'INVESTMENT';
  currency: string;
  rows: RawRow[];
  warnings: string[];
}> {
  const warnings: string[] = [];
  const data = await pdfParse(buffer);
  const text = data.text || '';

  let bankDetected = 'PDF Statement';
  let accountTypeSuggested: 'CHECKING' | 'SAVINGS' | 'CREDIT' | 'INVESTMENT' = 'CHECKING';

  if (/chase/i.test(text)) bankDetected = 'Chase (PDF)';
  else if (/bank of america/i.test(text)) bankDetected = 'Bank of America (PDF)';
  else if (/wells fargo/i.test(text)) bankDetected = 'Wells Fargo (PDF)';
  else if (/citibank|citi card/i.test(text)) bankDetected = 'Citi (PDF)';
  else if (/capital one/i.test(text)) bankDetected = 'Capital One (PDF)';
  else if (/american express/i.test(text)) {
    bankDetected = 'American Express (PDF)';
    accountTypeSuggested = 'CREDIT';
  }

  if (/credit card|minimum payment due|credit limit|statement closing date/i.test(text)) {
    accountTypeSuggested = 'CREDIT';
  } else if (/savings account/i.test(text)) {
    accountTypeSuggested = 'SAVINGS';
  }

  const currency = /€|EUR\b/.test(text) ? 'EUR' : /£|GBP\b/.test(text) ? 'GBP' : 'USD';

  // Detect year from statement period text
  const yearMatch = text.match(/\b(20\d{2})\b/);
  const fallbackYear = yearMatch ? Number(yearMatch[1]) : new Date().getUTCFullYear();

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const rows: RawRow[] = [];
  // Matches: "03/15/2026  WHOLE FOODS MARKET  -64.20" or "03/15  STARBUCKS #1234  5.75  1,240.10"
  const lineRx = /^(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\d{4}-\d{2}-\d{2})\s+(.+?)\s+([-(]?\$?[\d,]+\.\d{2}\)?)(?:\s+([-(]?\$?[\d,]+\.\d{2}\)?))?$/;

  for (const line of lines) {
    const m = line.match(lineRx);
    if (!m) continue;
    const date = parseFlexibleDate(m[1], fallbackYear);
    const description = m[2].replace(/\s{2,}/g, ' ').trim();
    const rawAmt = parseAmount(m[3]);
    const maybeBalance = m[4] ? parseAmount(m[4]) : null;

    if (!date || rawAmt === null || !description) continue;
    if (/beginning balance|ending balance|total deposits|total withdrawals/i.test(description)) continue;

    // On credit card PDFs, positive numbers without '-' are usually charges unless marked CR / payment
    let amount = rawAmt;
    if (accountTypeSuggested === 'CREDIT' && amount > 0 && !/payment|credit|refund|thank you/i.test(description)) {
      amount = -amount;
    }

    rows.push({ date, description, amount, balanceAfter: maybeBalance });
  }

  if (rows.length === 0) {
    warnings.push(
      'Could not extract tabular transaction lines from this PDF. Scanned image PDFs require OCR; CSV or OFX exports give 100% accuracy.'
    );
  }

  return { bankDetected, accountTypeSuggested, currency, rows, warnings };
}

export async function parseStatementFile(
  fileBuffer: Buffer,
  fileName: string,
  learnedRules: LearnedRule[],
  existingHashes: Set<string>
): Promise<StatementParseResult> {
  const ext = (fileName.split('.').pop() || '').toLowerCase();
  let fileType: StatementParseResult['fileType'] = 'csv';
  let bankDetected = 'Generic';
  let accountTypeSuggested: StatementParseResult['accountTypeSuggested'] = 'CHECKING';
  let currency = 'USD';
  let rawRows: RawRow[] = [];
  let warnings: string[] = [];

  if (ext === 'ofx' || ext === 'qfx') {
    fileType = ext;
    const res = parseOfxContent(fileBuffer.toString('utf8'));
    bankDetected = res.bankDetected;
    accountTypeSuggested = res.accountTypeSuggested;
    currency = res.currency;
    rawRows = res.rows;
    warnings = res.warnings;
  } else if (ext === 'xlsx' || ext === 'xls') {
    fileType = 'xlsx';
    const wb = XLSX.read(fileBuffer, { type: 'buffer', cellDates: true });
    const firstSheet = wb.Sheets[wb.SheetNames[0]];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(firstSheet, { header: 1, raw: false }) as string[][];
    const res = detectBankAndMapGrid(matrix.map((row) => row.map((c) => (c == null ? '' : String(c)))));
    bankDetected = res.bankDetected.replace('CSV', 'Excel');
    accountTypeSuggested = res.accountTypeSuggested;
    rawRows = res.rows;
    warnings = res.warnings;
  } else if (ext === 'pdf') {
    fileType = 'pdf';
    const res = await parsePdfContent(fileBuffer);
    bankDetected = res.bankDetected;
    accountTypeSuggested = res.accountTypeSuggested;
    currency = res.currency;
    rawRows = res.rows;
    warnings = res.warnings;
  } else {
    fileType = 'csv';
    const matrix = parseCsvMatrix(fileBuffer.toString('utf8'));
    const res = detectBankAndMapGrid(matrix);
    bankDetected = res.bankDetected;
    accountTypeSuggested = res.accountTypeSuggested;
    rawRows = res.rows;
    warnings = res.warnings;
  }

  // Sort chronologically
  rawRows.sort((a, b) => a.date.getTime() - b.date.getTime());

  const seenInFile = new Set<string>();
  let duplicateCount = 0;

  const transactions: ParsedTransactionRow[] = rawRows.map((row, idx) => {
    const dateIso = toIsoDate(row.date);
    const dedupeHash = computeDedupeHash(dateIso, row.amount, row.description);
    const inDb = existingHashes.has(dedupeHash);
    const inFile = seenInFile.has(dedupeHash);
    seenInFile.add(dedupeHash);

    const isDuplicate = inDb || inFile;
    if (isDuplicate) duplicateCount++;

    const cat = categorizeTransaction(row.description, row.amount, learnedRules, row.bankCategory);

    return {
      tempId: `row_${idx}_${dedupeHash.slice(0, 8)}`,
      date: dateIso,
      description: row.description,
      merchant: cat.merchant,
      normalizedMerchant: cat.normalizedMerchant,
      amount: row.amount,
      type: cat.type,
      category: cat.category,
      subCategory: cat.subCategory,
      balanceAfter: row.balanceAfter,
      confidence: cat.confidence,
      dedupeHash,
      isDuplicate,
      duplicateReason: inDb ? 'Already imported in this account' : inFile ? 'Duplicate row inside file' : undefined,
    };
  });

  const periodStart = transactions.length > 0 ? transactions[0].date : null;
  const periodEnd = transactions.length > 0 ? transactions[transactions.length - 1].date : null;

  return {
    fileName,
    fileType,
    bankDetected,
    accountTypeSuggested,
    currency,
    periodStart,
    periodEnd,
    totalRows: transactions.length,
    duplicateCount,
    transactions,
    warnings,
  };
}
