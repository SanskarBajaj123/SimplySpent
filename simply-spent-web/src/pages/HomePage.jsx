import { useState } from 'react'
import { Link } from 'react-router'
import { Plus, ReceiptText, TriangleAlert } from 'lucide-react'
import { useData, Header, Empty, EntryList } from '../ui.jsx'
import { BookIcon } from '../icons.jsx'
import QuickAdd from '../QuickAdd.jsx'
import { money, totals, periodRange, entries, forecast, budgetProgress, balanceHistory } from '../lib/core.js'

// A small balance trend; the Analytics page has the full chart.
function Sparkline({ points }) {
  const values = points.map((p) => p.balance)
  const min = Math.min(...values)
  const span = Math.max(...values) - min
  if (!span) return null
  const path = values.map((v, i) => `${i ? 'L' : 'M'}${(i / (values.length - 1)) * 100} ${28 - ((v - min) / span) * 26}`).join(' ')
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="h-12 w-full text-brand sm:w-56" role="img" aria-label={`Balance over ${points.length} months`}>
      <path d={path} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

export default function HomePage() {
  const data = useData()
  const { books, transactions, transfers, budgets, openEntry } = data
  const [bookId, setBookId] = useState(null)
  const active = books.filter((b) => !b.archived_at)
  const scoped = bookId ? transactions.filter((t) => t.book_id === bookId) : transactions
  const { from, to } = periodRange('month')
  const month = totals(scoped, from, to)
  const ahead = forecast(scoped)
  const total = books.filter((b) => !bookId || b.id === bookId).reduce((s, b) => s + Number(b.balance), 0)
  const recent = entries(transactions, transfers, bookId).slice(0, 8)
  const tight = budgetProgress(budgets, transactions).filter((b) => b.spent >= b.limit * 0.8)
  const dateLine = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <>
      <Header title="Overview" subtitle={dateLine} />

      <QuickAdd />

      <section className="card p-0!">
        <div className="flex flex-wrap items-end justify-between gap-4 p-5">
          <div>
            <p className="text-sm text-muted">{bookId ? books.find((b) => b.id === bookId)?.name : 'Total balance'}</p>
            <p className={`mt-1 text-4xl font-bold tracking-tight ${total < 0 ? 'text-bad' : ''}`}>{money(total)}</p>
          </div>
          <Sparkline points={balanceHistory(data, bookId, 12)} />
        </div>
        <dl className="grid grid-cols-3 divide-x divide-line border-t border-line text-sm">
          {[['Money in', month.income, 'text-good'], ['Money out', month.expense, ''], ['Forecast', ahead.projected, '']].map(([label, value, tone]) => (
            <div key={label} className="px-5 py-3">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className={`font-semibold ${tone}`}>{money(value)}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="flex gap-3 overflow-x-auto pb-1">
        {active.map((b) => (
          <button key={b.id} aria-pressed={bookId === b.id} onClick={() => setBookId(bookId === b.id ? null : b.id)} className={`card min-w-44 shrink-0 p-4! text-left transition ${bookId === b.id ? 'border-brand!' : 'hover:bg-soft'}`}>
            <span className="flex items-center gap-2 text-sm text-muted"><BookIcon type={b.type} />{b.name}</span>
            <span className={`mt-2 block text-xl font-bold ${b.balance < 0 ? 'text-bad' : ''}`}>{money(b.balance)}</span>
          </button>
        ))}
        <Link to="/books" className="flex min-w-32 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-dashed border-line text-sm font-semibold text-muted hover:bg-soft"><Plus size={16} /> Add book</Link>
      </section>

      {tight.length > 0 && (
        <Link to="/analytics" className="flex gap-3 rounded-xl border border-bad/30 bg-bad/5 p-4 text-sm">
          <TriangleAlert size={18} className="shrink-0 text-bad" />
          <span>{tight.map((b) => `${b.category}: ${money(b.spent)} of ${money(b.limit)}`).join('; ')}</span>
        </Link>
      )}

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-semibold">Recent activity</h2>
          <Link to="/activity" className="text-sm font-semibold text-brand">View all</Link>
        </div>
        {recent.length
          ? <EntryList items={recent} onSelect={openEntry} />
          : <div className="card"><Empty icon={ReceiptText} title="No entries yet">Record your first expense or income.<div><button className="btn-primary mt-4" onClick={() => openEntry(null, bookId)}>Add entry</button></div></Empty></div>}
      </section>
    </>
  )
}
