import { useState } from 'react'
import { Link } from 'react-router'
import { Plus } from 'lucide-react'
import { BookIcon } from '../icons.jsx'
import { useData, Header, Sheet, COLORS, BOOK_TYPES } from '../ui.jsx'
import { money, today, dayLabel, isDay } from '../lib/core.js'
import { saveBook, archiveBook, removeBook, setDefaultBook, reconcile, undoReconciliation } from '../lib/api.js'
import { supabase } from '../supabaseClient.js'

function useAction(onDone) {
  const { refresh } = useData()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (work) => {
    setBusy(true)
    setError('')
    try {
      await work()
      await refresh()
      onDone?.()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, setError, run }
}

function BookSheet({ book, onClose }) {
  const { user, books, transfers } = useData()
  const [form, setForm] = useState({ id: book?.id, name: book?.name || '', type: book?.type || 'bank', color: book?.color || COLORS[books.length % COLORS.length], opening: book ? String(book.opening_balance) : '' })
  const { busy, error, setError, run } = useAction(onClose)
  const used = book && (Number(book.entry_count) > 0 || transfers.some((x) => x.from_book_id === book.id || x.to_book_id === book.id))

  const submit = (e) => {
    e.preventDefault()
    const opening = Number(form.opening || 0)
    if (!Number.isFinite(opening)) return setError('Opening balance must be a number.')
    return run(() => saveBook(supabase, user.id, { ...form, opening_balance: opening }, books))
  }

  return (
    <Sheet title={book ? 'Edit book' : 'New book'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div><span className="label">Name</span><input className="input" autoFocus={!book} required maxLength={40} placeholder="SBI, HDFC, Cash…" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
        <div className="flex flex-wrap gap-2">
          {BOOK_TYPES.map((type) => <button type="button" key={type} className={`chip capitalize ${form.type === type ? 'chip-on' : ''}`} onClick={() => setForm({ ...form, type })}><BookIcon type={type} />{type}</button>)}
        </div>
        <div><span className="label">Opening balance (before your first entry)</span><input className="input" inputMode="decimal" placeholder="0" value={form.opening} onChange={(e) => setForm({ ...form, opening: e.target.value })} /></div>
        <div className="flex gap-2">
          {COLORS.map((c) => <button type="button" key={c} aria-label={`Colour ${c}`} className={`h-8 w-8 rounded-full ${form.color === c ? 'ring-2 ring-text ring-offset-2 ring-offset-card' : ''}`} style={{ background: c }} onClick={() => setForm({ ...form, color: c })} />)}
        </div>
        {error && <p className="rounded-xl bg-bad/10 p-3 text-sm text-bad">{error}</p>}
        <button className="btn-primary w-full" disabled={busy}>Save</button>
        {book && (
          <div className="flex flex-wrap gap-2 border-t border-line pt-4">
            {!book.is_default && <button type="button" className="btn-soft" disabled={busy} onClick={() => run(() => setDefaultBook(supabase, book.id))}>Make default</button>}
            {!book.is_default && <button type="button" className="btn-soft" disabled={busy} onClick={() => run(() => archiveBook(supabase, book.id, !book.archived_at))}>{book.archived_at ? 'Restore' : 'Archive'}</button>}
            {!book.is_default && !used && <button type="button" className="btn-danger" disabled={busy} onClick={() => window.confirm(`Delete ${book.name}?`) && run(() => removeBook(supabase, book.id))}>Delete</button>}
          </div>
        )}
      </form>
    </Sheet>
  )
}

function ReconcileSheet({ book, onClose }) {
  const { reconciliations, transactions, transfers } = useData()
  const [actual, setActual] = useState('')
  const [day, setDay] = useState(today())
  const { busy, error, setError, run } = useAction()
  const history = reconciliations.filter((r) => r.book_id === book.id).sort((a, b) => b.id - a.id)

  // Same sum as the database's book_balances(), so the preview matches what is saved.
  const upto = (d) => String(d).slice(0, 10) <= day
  let computed = Number(book.opening_balance)
  for (const t of transactions) if (t.book_id === book.id && upto(t.transaction_date)) computed += (t.transaction_type === 'INCOME' ? 1 : -1) * Number(t.amount)
  for (const x of transfers) if (upto(x.transfer_date)) computed += (x.to_book_id === book.id ? 1 : x.from_book_id === book.id ? -1 : 0) * Number(x.amount)
  for (const r of history) if (upto(r.statement_date)) computed += Number(r.adjustment)
  const difference = actual === '' ? null : Math.round((Number(actual) - computed) * 100) / 100

  const save = (apply) => {
    if (!Number.isFinite(difference) || !isDay(day)) return setError('Enter the balance and date from your statement.')
    return run(async () => {
      await reconcile(supabase, book.id, Number(actual), day, apply)
      setActual('')
    })
  }

  return (
    <Sheet title={`Reconcile ${book.name}`} onClose={onClose}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          <div><span className="label">Real balance</span><input className="input" autoFocus inputMode="decimal" placeholder="From your bank" value={actual} onChange={(e) => setActual(e.target.value)} /></div>
          <div><span className="label">On date</span><input type="date" className="input" value={day} onChange={(e) => setDay(e.target.value)} /></div>
        </div>
        <div className="rounded-xl bg-soft p-3 text-sm">
          <p>SimplySpent has <b>{money(computed)}</b></p>
          {Number.isFinite(difference) && <p className={difference === 0 ? 'text-good' : 'text-bad'}>{difference === 0 ? 'It matches.' : `Difference ${money(difference, { sign: true })}. Check for missing entries, or adjust.`}</p>}
        </div>
        {error && <p className="rounded-xl bg-bad/10 p-3 text-sm text-bad">{error}</p>}
        <div className="flex gap-2">
          <button className="btn-soft flex-1" disabled={busy} onClick={() => save(false)}>Record only</button>
          <button className="btn-primary flex-1" disabled={busy || !difference} onClick={() => save(true)}>Record and adjust</button>
        </div>
        {history.map((r) => (
          <div key={r.id} className="flex items-center justify-between border-t border-line pt-3 text-sm">
            <span>{dayLabel(r.statement_date)} · {money(r.actual_balance)}<span className="block text-xs text-muted">{Number(r.adjustment) ? `Adjusted ${money(r.adjustment, { sign: true })}` : Number(r.actual_balance) === Number(r.computed_balance) ? 'Matched' : `Was off by ${money(r.actual_balance - r.computed_balance, { sign: true })}`}</span></span>
            <button className="text-bad" disabled={busy} onClick={() => run(() => undoReconciliation(supabase, r.id))}>Remove</button>
          </div>
        ))}
      </div>
    </Sheet>
  )
}

export default function BooksPage() {
  const { books } = useData()
  const [editing, setEditing] = useState(undefined)
  const [checking, setChecking] = useState(null)
  const live = books.find((b) => b.id === checking)

  return (
    <>
      <Header title="Books" subtitle="One book for each account, card or wallet.">
        <button className="btn-primary" onClick={() => setEditing(null)}><Plus size={16} /> New book</button>
      </Header>
      <div className="grid gap-3 md:grid-cols-2">
        {books.map((b) => (
          <div key={b.id} className={`card ${b.archived_at ? 'opacity-60' : ''}`} >
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-semibold"><span className="h-2 w-2 rounded-full" style={{ background: b.color }} /><BookIcon type={b.type} />{b.name}</span>
              <span className="text-xs text-muted">{b.archived_at ? 'Archived' : b.is_default ? 'Default' : ''}</span>
            </div>
            <p className={`mt-2 text-2xl font-bold tabular-nums ${b.balance < 0 ? 'text-bad' : ''}`}>{money(b.balance)}</p>
            <p className="text-xs text-muted">{b.entry_count} {b.entry_count === 1 ? 'entry' : 'entries'} · Telegram @{b.code}</p>
            <div className="mt-4 flex gap-2">
              <button className="btn-soft py-1.5!" onClick={() => setChecking(b.id)}>Reconcile</button>
              <Link className="btn-soft py-1.5!" to={`/activity?book=${b.id}`}>Entries</Link>
              <button className="btn-soft py-1.5!" onClick={() => setEditing(b)}>Edit</button>
            </div>
          </div>
        ))}
      </div>
      {editing !== undefined && <BookSheet book={editing} onClose={() => setEditing(undefined)} />}
      {live && <ReconcileSheet book={live} onClose={() => setChecking(null)} />}
    </>
  )
}
