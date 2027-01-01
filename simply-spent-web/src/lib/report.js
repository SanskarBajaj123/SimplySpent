// Builds the numbers behind a PDF report, shared with the mobile app (keep copies identical).
import { addDays, addMonths, daysBetween, dayOf, totals, byCategory, entries, budgetProgress, monthLabel, today } from './core.js'

export const REPORT_STYLES = [
  { value: 'summary', title: 'Summary', text: 'One or two pages: balances, money in and out, where it went.' },
  { value: 'detailed', title: 'Full analytics', text: 'Summary plus trends, biggest expenses, budgets and every entry.' },
  { value: 'statement', title: 'Book statements', text: 'A bank-style statement per book with a running balance.' },
]

const cents = (n) => Math.round(Number(n) * 100)
const sum = (list, pick) => list.reduce((s, x) => s + cents(pick(x)), 0) / 100

export function monthRange(ym) {
  const from = `${ym}-01`
  return { from, to: addDays(addMonths(from, 1), -1) }
}

// Every change to one book's balance, oldest first.
function movements(data, book) {
  const name = (id) => data.books.find((b) => b.id === id)?.name || 'Other book'
  const out = []
  for (const t of data.transactions) {
    if (t.book_id !== book.id) continue
    const income = t.transaction_type === 'INCOME'
    out.push({ day: dayOf(t.transaction_date), order: t.id, kind: income ? 'income' : 'expense', label: t.category, notes: t.notes || '', amount: (income ? 1 : -1) * Number(t.amount) })
  }
  for (const x of data.transfers) {
    const into = x.to_book_id === book.id
    if (!into && x.from_book_id !== book.id) continue
    out.push({ day: dayOf(x.transfer_date), order: x.id, kind: 'transfer', label: into ? `Transfer from ${name(x.from_book_id)}` : `Transfer to ${name(x.to_book_id)}`, notes: x.notes || '', amount: (into ? 1 : -1) * Number(x.amount) })
  }
  for (const r of data.reconciliations) {
    if (r.book_id === book.id && Number(r.adjustment)) out.push({ day: r.statement_date, order: r.id, kind: 'adjustment', label: 'Reconciliation adjustment', notes: r.notes || '', amount: Number(r.adjustment) })
  }
  return out.sort((a, b) => (a.day === b.day ? a.order - b.order : a.day < b.day ? -1 : 1))
}

function statement(data, book, from, to) {
  const all = movements(data, book)
  const opening = (cents(book.opening_balance) + all.filter((m) => m.day < from).reduce((s, m) => s + cents(m.amount), 0)) / 100
  let running = cents(opening)
  const rows = all.filter((m) => m.day >= from && m.day <= to).map((m) => {
    running += cents(m.amount)
    return { ...m, balance: running / 100 }
  })
  const of = (kind, sign) => Math.abs(sum(rows.filter((r) => r.kind === kind && (!sign || Math.sign(r.amount) === sign)), (r) => r.amount))
  return {
    id: book.id, name: book.name, color: book.color, opening, closing: running / 100, rows,
    income: of('income'), expense: of('expense'), transferIn: of('transfer', 1), transferOut: of('transfer', -1),
    adjustment: sum(rows.filter((r) => r.kind === 'adjustment'), (r) => r.amount),
  }
}

export function buildReport(data, { bookIds, from, to }, now = today()) {
  const books = data.books.filter((b) => bookIds.includes(b.id))
  const chosen = new Set(bookIds)
  const transactions = data.transactions.filter((t) => chosen.has(t.book_id))
  const days = [...transactions.map((t) => dayOf(t.transaction_date)), ...data.transfers.map((x) => dayOf(x.transfer_date))].sort()
  // "All time" starts at the first entry.
  if (from === '0000-01-01') from = days[0] || now
  if (to === '9999-12-31') to = days.at(-1) > now ? days.at(-1) : now

  const inside = transactions.filter((t) => dayOf(t.transaction_date) >= from && dayOf(t.transaction_date) <= to)
  const wholeMonth = from.endsWith('-01') && to === monthRange(from.slice(0, 7)).to
  const length = daysBetween(from, to) + 1
  const prevFrom = wholeMonth ? addMonths(from, -1) : addDays(from, -length)
  const prevTo = addDays(from, -1)
  const perBook = books.map((b) => statement(data, b, from, to))

  // Monthly bars for long ranges, daily bars for up to about a month.
  const trend = []
  if (length <= 31) {
    for (let day = from; day <= to; day = addDays(day, 1)) trend.push({ label: String(Number(day.slice(8))), ...totals(inside, day, day) })
  } else {
    for (let m = `${from.slice(0, 7)}-01`; m <= to && trend.length < 36; m = addMonths(m, 1)) {
      trend.push({ label: monthLabel(m.slice(0, 7)), ...totals(inside, m, `${m.slice(0, 7)}-31`) })
    }
  }

  const name = new Map(data.books.map((b) => [b.id, b.name]))
  const list = entries(transactions, data.transfers.filter((x) => chosen.has(x.from_book_id) || chosen.has(x.to_book_id)))
    .filter((e) => e.day >= from && e.day <= to)
    .reverse()
    .map((e) => ({
      ...e,
      label: e.kind === 'transfer' ? 'Transfer' : e.category,
      book: e.kind === 'transfer' ? `${name.get(e.from_book_id)} to ${name.get(e.to_book_id)}` : name.get(e.book_id),
    }))

  return {
    from, to, generated: now,
    bookNames: books.map((b) => b.name),
    books: perBook,
    opening: sum(perBook, (b) => b.opening),
    closing: sum(perBook, (b) => b.closing),
    totals: totals(inside),
    previous: totals(transactions, prevFrom, prevTo),
    expenses: byCategory(inside, 'EXPENSE', from, to),
    incomes: byCategory(inside, 'INCOME', from, to),
    top: inside.filter((t) => t.transaction_type === 'EXPENSE').sort((a, b) => Number(b.amount) - Number(a.amount)).slice(0, 5)
      .map((t) => ({ day: dayOf(t.transaction_date), category: t.category, notes: t.notes || '', amount: Number(t.amount), book: name.get(t.book_id) })),
    dailyAverage: totals(inside).expense / Math.max(daysBetween(from, to < now ? to : now) + 1, 1),
    // Budgets are monthly and cover all books, so they only apply to a single full month.
    budgets: wholeMonth && data.budgets.length ? budgetProgress(data.budgets, data.transactions, from) : [],
    trend,
    entries: list,
  }
}
