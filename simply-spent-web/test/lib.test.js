import { test } from 'node:test'
import assert from 'node:assert/strict'
import { money, addMonths, periodRange, totals, balanceHistory, forecast, recurring, toCSV, bookCode } from '../src/lib/core.js'
import { parseEntry } from '../src/lib/parser.js'
import { buildReport } from '../src/lib/report.js'
import { fetchAll } from '../src/lib/api.js'

const books = [
  { id: 'a', name: 'SBI', code: 'sbi', is_default: true, opening_balance: 1000 },
  { id: 'b', name: 'Cash', code: 'cash', is_default: false, opening_balance: 0 },
]
const categories = [
  { name: 'Food & Dining', type: 'EXPENSE', keywords: ['food', 'lunch'] },
  { name: 'Salary', type: 'INCOME', keywords: ['salary'] },
]
const ctx = { books, categories, today: '2027-01-01' }
const tx = (id, date, amount, type = 'EXPENSE', book_id = 'a', category = 'Food & Dining') => ({ id, book_id, amount, transaction_type: type, category, notes: '', transaction_date: `${date}T00:00:00Z` })

test('money uses Indian grouping', () => {
  assert.equal(money(12345678.5), '₹1,23,45,678.50')
  assert.equal(money(-1000), '-₹1,000')
  assert.equal(money(-0.001), '₹0')
})

test('dates clamp at month end and part months compare like for like', () => {
  assert.equal(addMonths('2027-01-31', 1), '2027-02-28')
  assert.deepEqual(periodRange('month', '2027-03-15'), { from: '2027-03-01', to: '2027-03-31', prevFrom: '2027-02-01', prevTo: '2027-02-15' })
})

test('parser: expense, income, book, date', () => {
  assert.deepEqual(parseEntry('250 food lunch', ctx), { type: 'EXPENSE', amount: 250, day: '2027-01-01', notes: 'lunch', book_id: 'a', category: 'Food & Dining', words: ['food', 'lunch'] })
  const salary = parseEntry('+50,000 salary @cash', ctx)
  assert.equal(salary.type, 'INCOME')
  assert.equal(salary.amount, 50000)
  assert.equal(salary.book_id, 'b')
  assert.equal(parseEntry('lunch 2k yesterday', ctx).day, '2026-12-31')
  assert.equal(parseEntry('2k lunch', ctx).amount, 2000)
  assert.equal(parseEntry('90 lunch 25/12', ctx).day, '2026-12-25')
})

test('parser: transfers and errors', () => {
  assert.deepEqual(parseEntry('transfer 2000 sbi cash', ctx), { type: 'TRANSFER', amount: 2000, day: '2027-01-01', notes: '', from_book_id: 'a', to_book_id: 'b' })
  assert.match(parseEntry('transfer 20 sbi sbi', ctx).error, /two different/)
  assert.match(parseEntry('lunch', ctx).error, /No amount/)
  assert.match(parseEntry('5 lunch @axis', ctx).error, /No book/)
  assert.equal(parseEntry('300 mystery', ctx).category, null)
})

test('totals and balances ignore transfers across all books and add paise exactly', () => {
  const data = { books, transactions: [tx(1, '2026-12-01', 0.1), tx(2, '2026-12-02', 0.2)], transfers: [{ id: 1, from_book_id: 'a', to_book_id: 'b', amount: 500, transfer_date: '2026-12-03' }], reconciliations: [] }
  assert.equal(totals(data.transactions).expense, 0.3)
  assert.equal(balanceHistory(data, null, 1, '2027-01-01')[0].balance, 999.7)
  assert.equal(balanceHistory(data, 'b', 1, '2027-01-01')[0].balance, 500)
})

test('report statement reconciles and runs a balance', () => {
  const data = { books, budgets: [], transactions: [tx(1, '2026-11-10', 100), tx(2, '2026-12-05', 200), tx(3, '2026-12-06', 50, 'INCOME', 'a', 'Salary')], transfers: [{ id: 1, from_book_id: 'a', to_book_id: 'b', amount: 300, transfer_date: '2026-12-07' }], reconciliations: [{ id: 1, book_id: 'a', statement_date: '2026-12-08', adjustment: -10 }] }
  const r = buildReport(data, { bookIds: ['a'], from: '2026-12-01', to: '2026-12-31' }, '2027-01-01')
  assert.equal(r.opening, 900)
  assert.equal(r.closing, 440)
  assert.deepEqual(r.books[0].rows.map((x) => x.balance), [700, 750, 450, 440])
  assert.equal(r.previous.expense, 100)
})

test('forecast and recurring', () => {
  const rent = ['2026-10-03', '2026-11-03', '2026-12-03'].map((d, i) => tx(i + 1, d, 15000))
  assert.equal(recurring(rent, '2027-01-01')[0].nextDay, '2027-01-03')
  assert.equal(forecast([], '2027-01-01').projected, 0)
})

test('csv neutralises formulas; book codes stay unique', () => {
  const csv = toCSV([{ kind: 'tx', day: '2027-01-01', type: 'EXPENSE', amount: 1, category: 'Other', book_id: 'a', notes: '=HYPERLINK("x")' }], books)
  assert.match(csv, /"'=HYPERLINK\(""x""\)"/)
  assert.equal(bookCode('S.B.I', ['sbi']), 'sbi2')
})

test('fetchAll pages past the 1000 row limit', async () => {
  const rows = Array.from({ length: 2300 }, (_, i) => i)
  const got = await fetchAll(() => ({ range: async (a, b) => ({ data: rows.slice(a, b + 1), error: null }) }))
  assert.equal(got.length, 2300)
})
