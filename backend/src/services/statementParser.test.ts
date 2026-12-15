import test from 'node:test';
import assert from 'node:assert/strict';
import { categorizeTransaction } from './categorizer';
import { parseStatementFile } from './statementParser';

test('categorizer learns user merchant rules and overrides built-in rules', () => {
  const baseline = categorizeTransaction('COSTCO WHOLESALE #0412', -154.22);
  assert.equal(baseline.category, 'Food');
  assert.equal(baseline.subCategory, 'Groceries');

  const learned = categorizeTransaction('COSTCO WHOLESALE #0412', -154.22, [
    { pattern: 'costco wholesale', category: 'Shopping', subCategory: 'Home Goods' },
  ]);
  assert.equal(learned.category, 'Shopping');
  assert.equal(learned.subCategory, 'Home Goods');
  assert.equal(learned.confidence, 1);
  assert.equal(learned.matchedBy, 'learned');
});

test('parses Chase Checking CSV, detects bank, period, and duplicates', async () => {
  const csv = [
    'Details,Posting Date,Description,Amount,Type,Balance,Check or Slip #',
    'CREDIT,12/01/2026,"ACME CORP PAYROLL DIRECT DEP",3450.00,ACH_CREDIT,8950.00,',
    'DEBIT,12/02/2026,"TRADER JOES #104",-84.50,DEBIT_CARD,8865.50,',
    'DEBIT,12/02/2026,"TRADER JOES #104",-84.50,DEBIT_CARD,8865.50,',
  ].join('\n');

  const res = await parseStatementFile(Buffer.from(csv, 'utf8'), 'chase-dec.csv', [], new Set());
  assert.equal(res.bankDetected, 'Chase (Checking)');
  assert.equal(res.accountTypeSuggested, 'CHECKING');
  assert.equal(res.periodStart, '2026-12-01');
  assert.equal(res.periodEnd, '2026-12-02');
  assert.equal(res.totalRows, 3);
  assert.equal(res.duplicateCount, 1);
  assert.equal(res.transactions[0].category, 'Income');
  assert.equal(res.transactions[1].category, 'Food');
  assert.equal(res.transactions[1].subCategory, 'Groceries');
  assert.equal(res.transactions[2].isDuplicate, true);
});

test('parses Capital One Debit/Credit CSV', async () => {
  const csv = [
    'Transaction Date,Posted Date,Card No.,Description,Category,Debit,Credit',
    '2026-12-05,2026-12-06,8812,BLUE BOTTLE COFFEE,Dining,7.50,',
    '2026-12-08,2026-12-09,8812,CAPITAL ONE MOBILE PYMT,Payment/Credit,,250.00',
  ].join('\n');

  const res = await parseStatementFile(Buffer.from(csv, 'utf8'), 'capone.csv', [], new Set());
  assert.equal(res.bankDetected, 'Capital One');
  assert.equal(res.accountTypeSuggested, 'CREDIT');
  assert.equal(res.transactions.length, 2);
  assert.equal(res.transactions[0].amount, -7.5);
  assert.equal(res.transactions[0].subCategory, 'Coffee & Cafes');
  assert.equal(res.transactions[1].amount, 250);
});

test('parses OFX/QFX statement format', async () => {
  const ofx = `OFXHEADER:100
<OFX>
<SIGNONMSGSRSV1><SONRS><FI><ORG>Vanguard</ORG></FI></SONRS></SIGNONMSGSRSV1>
<BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>USD
<BANKACCTFROM><BANKID>123456<ACCTID>9988<ACCTTYPE>CHECKING</BANKACCTFROM>
<BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261210120000<TRNAMT>-22.99<FITID>101<NAME>NETFLIX.COM</NAME></STMTTRN>
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261211120000<TRNAMT>120.00<FITID>102<NAME>STRIPE PAYOUT</NAME></STMTTRN>
</BANKTRANLIST>
</STMTRS></STMTTRNRS></BANKMSGSRSV1>
</OFX>`;

  const res = await parseStatementFile(Buffer.from(ofx, 'utf8'), 'statement.ofx', [], new Set());
  assert.equal(res.fileType, 'ofx');
  assert.equal(res.currency, 'USD');
  assert.equal(res.transactions.length, 2);
  assert.equal(res.transactions[0].category, 'Subscriptions');
  assert.equal(res.transactions[1].category, 'Income');
});
