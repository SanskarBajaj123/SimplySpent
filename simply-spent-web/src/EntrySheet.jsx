import { useState } from 'react'
import { toast } from 'sonner'
import { Sheet, BookChips, useData } from './ui.jsx'
import { saveEntry, deleteEntry } from './lib/api.js'
import { today, addDays, isDay } from './lib/core.js'
import { supabase } from './supabaseClient.js'
import { CategoryIcon } from './icons.jsx'

export default function EntrySheet({ entry, bookId, onClose }) {
  const saved = Boolean(entry?.id)
  const { user, books, categories, refresh } = useData()
  const active = books.filter((b) => !b.archived_at || b.id === entry?.book_id || b.id === entry?.from_book_id || b.id === entry?.to_book_id)
  const first = bookId || active.find((b) => b.is_default)?.id || active[0]?.id
  const [form, setForm] = useState(() => ({
    id: entry?.id,
    type: entry?.type || 'EXPENSE',
    amount: entry ? String(entry.amount) : '',
    category: entry?.category || '',
    notes: entry?.notes || '',
    day: entry?.day || today(),
    book_id: entry?.book_id || first,
    from_book_id: entry?.from_book_id || first,
    to_book_id: entry?.to_book_id || active.find((b) => b.id !== first)?.id,
  }))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)
  const set = (patch) => { setForm((f) => ({ ...f, ...patch })); setError('') }
  const transfer = form.type === 'TRANSFER'
  const options = categories.filter((c) => c.type === form.type)
  // Keep the saved category selectable even if it was deleted from the list.
  const names = options.map((c) => c.name)
  if (entry?.category && entry.type === form.type && !names.includes(entry.category)) options.push({ id: 'old', name: entry.category })

  const run = async (work) => {
    setBusy(true)
    try {
      await work()
      await refresh()
      toast.success('Saved')
      onClose()
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }

  const submit = (e) => {
    e.preventDefault()
    const amount = Math.round(Number(form.amount) * 100) / 100
    if (!(amount > 0)) return setError('Enter an amount above 0.')
    if (!transfer && !form.category) return setError('Pick a category.')
    if (transfer && (!form.to_book_id || form.from_book_id === form.to_book_id)) return setError('Pick two different books.')
    if (!isDay(form.day)) return setError('Pick a date.')
    return run(() => saveEntry(supabase, user.id, { ...form, amount }))
  }

  // An existing entry cannot change between transaction and transfer.
  const types = [['EXPENSE', 'Expense'], ['INCOME', 'Income'], ['TRANSFER', 'Transfer']]
    .filter(([t]) => !saved || (t === 'TRANSFER') === (entry.type === 'TRANSFER'))

  return (
    <Sheet title={saved ? 'Edit entry' : 'Add entry'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-soft p-1">
          {types.map(([value, label]) => (
            <button type="button" key={value} onClick={() => set({ type: value, category: '' })} className={`rounded-lg py-2 text-sm font-semibold ${form.type === value ? 'bg-card shadow' : 'text-muted'}`}>{label}</button>
          ))}
        </div>

        <label className="flex items-center justify-center gap-1 text-4xl font-bold">
          <span className="text-muted">₹</span>
          <input autoFocus={!entry} inputMode="decimal" aria-label="Amount" placeholder="0" value={form.amount}
            onChange={(e) => /^\d{0,10}(\.\d{0,2})?$/.test(e.target.value) && set({ amount: e.target.value })}
            className="w-48 border-0 bg-transparent text-center outline-none placeholder:text-muted/50" />
        </label>

        {transfer ? (
          <>
            <div><span className="label">From</span><BookChips all={false} books={active} value={form.from_book_id} onChange={(id) => set({ from_book_id: id })} /></div>
            <div><span className="label">To</span><BookChips all={false} books={active} value={form.to_book_id} onChange={(id) => set({ to_book_id: id })} /></div>
            {active.length < 2 && <p className="text-sm text-muted">Add a second book to move money between books.</p>}
          </>
        ) : (
          <>
            <div><span className="label">Book</span><BookChips all={false} books={active} value={form.book_id} onChange={(id) => set({ book_id: id })} /></div>
            <div>
              <span className="label">Category</span>
              <div className="flex flex-wrap gap-2">
                {options.map((c) => (
                  <button type="button" key={c.id} className={`chip ${form.category === c.name ? 'chip-on' : ''}`} onClick={() => set({ category: c.name })}><CategoryIcon name={c.name} size={15} />{c.name}</button>
                ))}
              </div>
            </div>
          </>
        )}

        <div>
          <span className="label">Date</span>
          <div className="flex gap-2">
            {[['Today', today()], ['Yesterday', addDays(today(), -1)]].map(([label, day]) => (
              <button type="button" key={label} className={`chip ${form.day === day ? 'chip-on' : ''}`} onClick={() => set({ day })}>{label}</button>
            ))}
            <input type="date" aria-label="Date" className="input py-1.5!" value={form.day} onChange={(e) => set({ day: e.target.value })} />
          </div>
        </div>

        <input className="input" placeholder="Note (optional)" maxLength={200} value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
        {error && <p className="rounded-xl bg-bad/10 p-3 text-sm text-bad">{error}</p>}

        <div className="flex gap-2">
          {saved && (
            <button type="button" className="btn-danger" disabled={busy} onClick={() => (confirm ? run(() => deleteEntry(supabase, entry)) : setConfirm(true))}>
              {confirm ? 'Confirm delete' : 'Delete'}
            </button>
          )}
          <button className="btn-primary flex-1" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Sheet>
  )
}
