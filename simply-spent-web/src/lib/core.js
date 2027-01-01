// Pure money/date logic, shared with the mobile app (keep both copies identical).

const pad = (n) => String(n).padStart(2, '0')
export const dayOf = (value) => String(value).slice(0, 10)
export const toDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const today = () => toDay(new Date())
export const toTimestamp = (day) => `${day}T00:00:00.000Z`
export const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s

const parts = (day) => day.split('-').map(Number)
export const addDays = (day, n) => {
  const [y, m, d] = parts(day)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}
export const addMonths = (day, n) => {
  const [y, m, d] = parts(day)
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate()
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10)
}
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000)
const daysInMonth = (day) => {
  const [y, m] = parts(day)
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const monthLabel = (ym) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(2, 4)}`
export const dayLabel = (day, now = today()) => {
  if (day === now) return 'Today'
  if (day === addDays(now, -1)) return 'Yesterday'
  const [y, m, d] = parts(day)
  return `${d} ${MONTHS[m - 1]}${y === parts(now)[0] ? '' : ` ${y}`}`
}

// Indian digit grouping, without relying on Intl (older Android engines lack it).
export const money = (value, { sign = false } = {}) => {
  const n = Number(value) || 0
  const [int, frac] = Math.abs(n).toFixed(2).split('.')
  const head = int.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')
  const grouped = head ? `${head},${int.slice(-3)}` : int
  const prefix = n < 0 && (int !== '0' || frac !== '00') ? '-' : sign && n > 0 ? '+' : ''
  return `${prefix}₹${grouped}${frac === '00' ? '' : `.${frac}`}`
}
export const shortMoney = (value) => {
  const n = Number(value) || 0
  const a = Math.abs(n)
  const s = n < 0 ? '-' : ''
  if (a >= 1e7) return `${s}₹${+(a / 1e7).toFixed(1)}Cr`
  if (a >= 1e5) return `${s}₹${+(a / 1e5).toFixed(1)}L`
  if (a >= 1e3) return `${s}₹${+(a / 1e3).toFixed(1)}K`
  return `${s}₹${Math.round(a)}`
}

const cents = (n) => Math.round(Number(n) * 100)

export const PERIODS = [
  { value: 'month', label: 'This month' },
  { value: 'last', label: 'Last month' },
  { value: 'quarter', label: '3 months' },
  { value: 'year', label: 'This year' },
  { value: 'all', label: 'All time' },
]

// The previous range covers the same elapsed span, so a part-month compares fairly.
export function periodRange(period, now = today()) {
  const monthStart = `${now.slice(0, 7)}-01`
  if (period === 'month') {
    return { from: monthStart, to: `${now.slice(0, 7)}-${pad(daysInMonth(now))}`, prevFrom: addMonths(monthStart, -1), prevTo: addMonths(now, -1) }
  }
  if (period === 'last') {
    const from = addMonths(monthStart, -1)
    return { from, to: addDays(monthStart, -1), prevFrom: addMonths(from, -1), prevTo: addDays(from, -1) }
  }
  if (period === 'quarter') {
    const from = addMonths(monthStart, -2)
    return { from, to: `${now.slice(0, 7)}-${pad(daysInMonth(now))}`, prevFrom: addMonths(from, -3), prevTo: addMonths(now, -3) }
  }
  if (period === 'year') {
    const y = Number(now.slice(0, 4))
    return { from: `${y}-01-01`, to: `${y}-12-31`, prevFrom: `${y - 1}-01-01`, prevTo: addMonths(now, -12) }
  }
  return { from: '0000-01-01', to: '9999-12-31', prevFrom: null, prevTo: null }
}

const inRange = (day, from, to) => from !== null && day >= from && day <= to

export function totals(transactions, from = '0000-01-01', to = '9999-12-31') {
  let income = 0
  let expense = 0
  for (const t of transactions) {
    if (!inRange(dayOf(t.transaction_date), from, to)) continue
    if (t.transaction_type === 'INCOME') income += cents(t.amount)
    else expense += cents(t.amount)
  }
  return { income: income / 100, expense: expense / 100, net: (income - expense) / 100 }
}

export function byCategory(transactions, type, from, to) {
  const map = new Map()
  for (const t of transactions) {
    if (t.transaction_type !== type || !inRange(dayOf(t.transaction_date), from, to)) continue
    map.set(t.category, (map.get(t.category) || 0) + cents(t.amount))
  }
  const sum = [...map.values()].reduce((a, b) => a + b, 0)
  return [...map]
    .map(([category, c]) => ({ category, amount: c / 100, share: sum ? c / sum : 0 }))
    .sort((a, b) => b.amount - a.amount)
}

export function monthlySeries(transactions, count = 6, now = today()) {
  const start = `${now.slice(0, 7)}-01`
  return Array.from({ length: count }, (_, i) => {
    const month = addMonths(start, i - count + 1).slice(0, 7)
    return { month, ...totals(transactions, `${month}-01`, `${month}-31`) }
  })
}

// End-of-day balance for one book, or all books when bookId is null (transfers then cancel out).
export function balanceHistory({ books, transactions, transfers, reconciliations }, bookId = null, count = 12, now = today()) {
  const mine = (id) => !bookId || id === bookId
  const deltas = []
  for (const t of transactions) {
    if (mine(t.book_id)) deltas.push([dayOf(t.transaction_date), (t.transaction_type === 'INCOME' ? 1 : -1) * cents(t.amount)])
  }
  for (const x of transfers) {
    if (!bookId) continue
    if (x.to_book_id === bookId) deltas.push([dayOf(x.transfer_date), cents(x.amount)])
    if (x.from_book_id === bookId) deltas.push([dayOf(x.transfer_date), -cents(x.amount)])
  }
  for (const r of reconciliations) {
    if (mine(r.book_id)) deltas.push([r.statement_date, cents(r.adjustment)])
  }
  const opening = books.filter((b) => mine(b.id)).reduce((s, b) => s + cents(b.opening_balance), 0)
  const start = `${now.slice(0, 7)}-01`
  return Array.from({ length: count }, (_, i) => {
    const month = addMonths(start, i - count + 1).slice(0, 7)
    const end = i === count - 1 ? '9999-12-31' : `${month}-31`
    return { month, balance: deltas.reduce((s, [day, c]) => (day <= end ? s + c : s), opening) / 100 }
  })
}

const median = (list) => {
  const s = [...list].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

// Same category and note, in 3+ of the last 6 months, about once a month, steady amount.
export function recurring(transactions, now = today()) {
  const from = addMonths(`${now.slice(0, 7)}-01`, -5)
  const groups = new Map()
  for (const t of transactions) {
    const day = dayOf(t.transaction_date)
    if (t.transaction_type !== 'EXPENSE' || day < from || day > now) continue
    const key = `${t.category}|${(t.notes || '').trim().toLowerCase()}`
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(t)
  }
  const out = []
  for (const list of groups.values()) {
    const months = new Set(list.map((t) => dayOf(t.transaction_date).slice(0, 7)))
    if (months.size < 3 || list.length > months.size + 1) continue
    const typical = median(list.map((t) => Number(t.amount)))
    if (!list.every((t) => Math.abs(Number(t.amount) - typical) <= typical * 0.15)) continue
    const lastDay = list.map((t) => dayOf(t.transaction_date)).sort().pop()
    out.push({ category: list[0].category, notes: list[0].notes || '', amount: typical, lastDay, nextDay: addMonths(lastDay, 1) })
  }
  return out.sort((a, b) => b.amount - a.amount)
}

// Month-end spend: spent so far plus the recent daily average for the days left.
export function forecast(transactions, now = today()) {
  const monthStart = `${now.slice(0, 7)}-01`
  const spent = totals(transactions, monthStart, `${now.slice(0, 7)}-31`).expense
  const left = daysInMonth(now) - Number(now.slice(8))
  const first = transactions.reduce((min, t) => (dayOf(t.transaction_date) < min ? dayOf(t.transaction_date) : min), now)
  const from = first > addDays(now, -89) ? first : addDays(now, -89)
  const daily = totals(transactions, from, now).expense / Math.max(daysBetween(from, now) + 1, 14)
  return { spent, projected: Math.round(spent + daily * left), daysLeft: left }
}

export function budgetProgress(budgets, transactions, now = today()) {
  const spent = new Map(byCategory(transactions, 'EXPENSE', `${now.slice(0, 7)}-01`, `${now.slice(0, 7)}-31`).map((c) => [c.category, c.amount]))
  return budgets
    .map((b) => ({ category: b.category, limit: Number(b.amount), spent: spent.get(b.category) || 0 }))
    .sort((a, b) => b.spent / b.limit - a.spent / a.limit)
}

const csvCell = (value) => {
  let s = String(value ?? '')
  // Stop spreadsheet apps treating user text as a formula.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCSV(entries, books) {
  const name = new Map(books.map((b) => [b.id, b.name]))
  const rows = [['Date', 'Type', 'Amount', 'Category', 'Book', 'To book', 'Notes']]
  for (const e of entries) {
    rows.push(e.kind === 'transfer'
      ? [e.day, 'TRANSFER', e.amount, '', name.get(e.from_book_id), name.get(e.to_book_id), e.notes]
      : [e.day, e.type, e.amount, e.category, name.get(e.book_id), '', e.notes])
  }
  return rows.map((r) => r.map(csvCell).join(',')).join('\n')
}

// One newest-first list of transactions and transfers, optionally for a single book.
export function entries(transactions, transfers, bookId = null) {
  const list = []
  for (const t of transactions) {
    if (bookId && t.book_id !== bookId) continue
    list.push({ kind: 'tx', key: `t${t.id}`, id: t.id, day: dayOf(t.transaction_date), type: t.transaction_type, amount: Number(t.amount), category: t.category, notes: t.notes || '', book_id: t.book_id })
  }
  for (const x of transfers) {
    if (bookId && x.from_book_id !== bookId && x.to_book_id !== bookId) continue
    list.push({ kind: 'transfer', key: `x${x.id}`, id: x.id, day: dayOf(x.transfer_date), type: 'TRANSFER', amount: Number(x.amount), notes: x.notes || '', from_book_id: x.from_book_id, to_book_id: x.to_book_id })
  }
  return list.sort((a, b) => (a.day === b.day ? b.id - a.id : a.day < b.day ? 1 : -1))
}

export const bookCode = (name, taken = []) => {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 16) || 'book'
  let code = base
  for (let i = 2; taken.includes(code); i += 1) code = `${base}${i}`
  return code
}
