import { useState } from 'react'
import { Link } from 'react-router'
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, ArcElement, PointElement, LineElement, Filler, Tooltip, Legend } from 'chart.js'
import { Bar, Line, Doughnut } from 'react-chartjs-2'
import { ChartPie } from 'lucide-react'
import { useData, Header, Empty, BookChips, COLORS } from '../ui.jsx'
import { money, shortMoney, monthLabel, dayLabel, PERIODS, periodRange, totals, byCategory, monthlySeries, balanceHistory, recurring, forecast, budgetProgress } from '../lib/core.js'

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, PointElement, LineElement, Filler, Tooltip, Legend)

// lowerIsBetter flips the colour, since rising expenses are bad news.
function Stat({ label, value, previous, lowerIsBetter }) {
  const change = previous ? (value - previous) / Math.abs(previous) : null
  const good = change !== null && (lowerIsBetter ? change <= 0 : change >= 0)
  return (
    <div className="card p-4!">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-lg font-bold tabular-nums md:text-2xl">{money(value)}</p>
      {change !== null && <p className={`text-xs ${good ? 'text-good' : 'text-bad'}`}>{change >= 0 ? 'Up' : 'Down'} {Math.abs(change * 100).toFixed(0)}% on last period</p>}
    </div>
  )
}

export default function AnalyticsPage() {
  const data = useData()
  const { books, transactions, budgets, dark } = data
  const [bookId, setBookId] = useState(null)
  const [period, setPeriod] = useState('month')
  const scoped = bookId ? transactions.filter((t) => t.book_id === bookId) : transactions
  const range = periodRange(period)
  const now = totals(scoped, range.from, range.to)
  const before = range.prevFrom ? totals(scoped, range.prevFrom, range.prevTo) : null
  const categories = byCategory(scoped, 'EXPENSE', range.from, range.to)
  const sources = byCategory(scoped, 'INCOME', range.from, range.to)
  const flow = monthlySeries(scoped, 6)
  const history = balanceHistory(data, bookId, 12)
  const repeats = recurring(scoped)
  const ahead = forecast(scoped)
  const limits = budgetProgress(budgets, transactions)

  const ink = dark ? '#9a9e98' : '#64645f'
  const grid = dark ? '#2a2e2a' : '#e4e4df'
  const brand = dark ? '#3fbf8f' : '#0f6b4f'
  const out = dark ? '#6b706a' : '#c9c9c2'
  ChartJS.defaults.font.family = "'Manrope Variable', system-ui, sans-serif"
  const axes = {
    maintainAspectRatio: false,
    plugins: { legend: { labels: { color: ink, usePointStyle: true } }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${money(c.parsed.y)}` } } },
    scales: {
      x: { ticks: { color: ink }, grid: { display: false } },
      y: { ticks: { color: ink, callback: shortMoney }, grid: { color: grid } },
    },
  }

  return (
    <>
      <Header title="Analytics" subtitle="Transfers between your books are not counted as income or expense." />
      <BookChips books={books} value={bookId} onChange={setBookId} />
      <div className="flex gap-2 overflow-x-auto">
        {PERIODS.map((p) => <button key={p.value} className={`chip ${period === p.value ? 'chip-on' : ''}`} onClick={() => setPeriod(p.value)}>{p.label}</button>)}
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Stat label="Money in" value={now.income} previous={before?.income} />
        <Stat label="Money out" value={now.expense} previous={before?.expense} lowerIsBetter />
        <Stat label="Saved" value={now.net} previous={before?.net} />
      </div>

      <section className="card">
        <h2 className="mb-3 font-semibold">Where it went</h2>
        {categories.length ? (
          <div className="grid gap-5 md:grid-cols-[220px_1fr]">
            <div className="h-52">
              <Doughnut data={{ labels: categories.map((c) => c.category), datasets: [{ data: categories.map((c) => c.amount), backgroundColor: categories.map((_, i) => COLORS[i % COLORS.length]), borderWidth: 0 }] }}
                options={{ maintainAspectRatio: false, cutout: '68%', plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => money(c.parsed) } } } }} />
            </div>
            <ul className="space-y-1">
              {categories.map((c, i) => (
                <li key={c.category}>
                  <Link className="flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-soft" to={`/activity?category=${encodeURIComponent(c.category)}&period=${period}${bookId ? `&book=${bookId}` : ''}`}>
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                    <span className="flex-1">{c.category}</span>
                    <span className="text-muted">{(c.share * 100).toFixed(0)}%</span>
                    <span className="w-24 text-right font-semibold tabular-nums">{money(c.amount)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : <Empty icon={ChartPie} title="No expenses in this period">Pick another period or add an entry.</Empty>}
        {sources.length > 0 && <p className="mt-4 text-sm text-muted">Income from {sources.map((s) => `${s.category} ${money(s.amount)}`).join(', ')}</p>}
      </section>

      <section className="card">
        <h2 className="mb-3 font-semibold">Money in and out, last 6 months</h2>
        <div className="h-64">
          <Bar data={{ labels: flow.map((m) => monthLabel(m.month)), datasets: [
            { label: 'In', data: flow.map((m) => m.income), backgroundColor: brand, borderRadius: 3 },
            { label: 'Out', data: flow.map((m) => m.expense), backgroundColor: out, borderRadius: 3 },
          ] }} options={axes} />
        </div>
      </section>

      <section className="card">
        <h2 className="mb-3 font-semibold">Balance over 12 months</h2>
        <div className="h-64">
          <Line data={{ labels: history.map((m) => monthLabel(m.month)), datasets: [{ label: 'Balance', data: history.map((m) => m.balance), borderColor: brand, backgroundColor: dark ? 'rgba(63,191,143,.08)' : 'rgba(15,107,79,.06)', fill: true, tension: 0.2, borderWidth: 2, pointRadius: 2 }] }} options={axes} />
        </div>
      </section>

      <section className="card">
        <h2 className="font-semibold">Budgets this month</h2>
        <p className="mb-3 text-sm text-muted">All books. At this pace you will spend about {money(ahead.projected)}{bookId ? ' from this book' : ''} by month end ({ahead.daysLeft} days left).</p>
        {limits.length ? limits.map((b) => (
          <div key={b.category} className="mb-3">
            <div className="flex justify-between text-sm"><span>{b.category}</span><span className={b.spent > b.limit ? 'text-bad' : 'text-muted'}>{money(b.spent)} of {money(b.limit)}</span></div>
            <div className="mt-1 h-2 rounded-full bg-soft"><div className={`h-2 rounded-full ${b.spent > b.limit ? 'bg-bad' : 'bg-brand'}`} style={{ width: `${Math.min(100, (b.spent / b.limit) * 100)}%` }} /></div>
          </div>
        )) : <p className="text-sm">No budgets yet. <Link className="text-brand" to="/settings">Set one</Link>.</p>}
      </section>

      <section className="card">
        <h2 className="mb-1 font-semibold">Recurring expenses</h2>
        <p className="mb-3 text-sm text-muted">Found when a similar amount repeats in at least 3 months.</p>
        {repeats.length ? repeats.map((r) => (
          <div key={`${r.category}${r.notes}`} className="flex justify-between border-t border-line py-2 text-sm first:border-0">
            <span>{r.category}{r.notes && ` · ${r.notes}`}<span className="block text-xs text-muted">Next around {dayLabel(r.nextDay)}</span></span>
            <span className="font-semibold">{money(r.amount)}</span>
          </div>
        )) : <p className="text-sm text-muted">Nothing repeating yet.</p>}
      </section>
    </>
  )
}
