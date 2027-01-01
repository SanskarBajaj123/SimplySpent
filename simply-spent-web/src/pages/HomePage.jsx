import { useState } from 'react'
import { Link } from 'react-router'
import { useData, Header, Empty, EntryList, BOOK_TYPES } from '../ui.jsx'
import QuickAdd from '../QuickAdd.jsx'
import { money, totals, periodRange, entries, forecast, budgetProgress } from '../lib/core.js'

export default function HomePage() {
  const { user, books, transactions, transfers, budgets, openEntry } = useData()
  const [bookId, setBookId] = useState(null)
  const active = books.filter((b) => !b.archived_at)
  const scoped = bookId ? transactions.filter((t) => t.book_id === bookId) : transactions
  const { from, to } = periodRange('month')
  const month = totals(scoped, from, to)
  const ahead = forecast(scoped)
  const total = books.filter((b) => !bookId || b.id === bookId).reduce((s, b) => s + Number(b.balance), 0)
  const recent = entries(transactions, transfers, bookId).slice(0, 8)
  const tight = budgetProgress(budgets, transactions).filter((b) => b.spent >= b.limit * 0.8)
  const name = user.user_metadata?.username || user.email.split('@')[0]

  return (
    <>
      <Header title={`Hi, ${name}`} subtitle="Here is where your money stands." />

      <QuickAdd />

      <section className="rounded-3xl bg-gradient-to-br from-indigo-600 to-violet-700 p-6 text-white">
        <p className="text-sm text-white/70">{bookId ? books.find((b) => b.id === bookId)?.name : 'Total across all books'}</p>
        <p className="mt-1 text-4xl font-bold tabular-nums">{money(total)}</p>
        <div className="mt-5 grid grid-cols-3 gap-3 text-sm">
          <div><p className="text-white/70">In this month</p><p className="font-semibold">{money(month.income)}</p></div>
          <div><p className="text-white/70">Out this month</p><p className="font-semibold">{money(month.expense)}</p></div>
          <div><p className="text-white/70">Month-end forecast</p><p className="font-semibold">{money(ahead.projected)}</p></div>
        </div>
      </section>

      <section className="flex gap-3 overflow-x-auto pb-1">
        {active.map((b) => (
          <button key={b.id} onClick={() => setBookId(bookId === b.id ? null : b.id)} className={`card min-w-40 shrink-0 text-left ${bookId === b.id ? 'border-brand! ring-2 ring-brand/30' : ''}`}>
            <span className="flex items-center gap-2 text-sm text-muted"><span className="h-2.5 w-2.5 rounded-full" style={{ background: b.color }} />{BOOK_TYPES[b.type]} {b.name}</span>
            <span className={`mt-2 block text-xl font-bold tabular-nums ${b.balance < 0 ? 'text-bad' : ''}`}>{money(b.balance)}</span>
          </button>
        ))}
        <Link to="/books" className="card grid min-w-32 shrink-0 place-items-center border-dashed text-sm font-medium text-brand">+ Add book</Link>
      </section>

      {tight.length > 0 && (
        <Link to="/analytics" className="block rounded-2xl bg-bad/10 p-4 text-sm text-bad">
          {tight.map((b) => `${b.category}: ${money(b.spent)} of ${money(b.limit)}`).join(' · ')}
        </Link>
      )}

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-semibold">Recent</h2>
          <Link to="/activity" className="text-sm text-brand">See all</Link>
        </div>
        {recent.length
          ? <EntryList items={recent} onSelect={openEntry} />
          : <div className="card"><Empty icon="📝" title="Nothing here yet"><button className="btn-primary mt-3" onClick={() => openEntry(null, bookId)}>Add your first entry</button></Empty></div>}
      </section>
    </>
  )
}
