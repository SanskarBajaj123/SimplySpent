import { createContext, useContext, useEffect } from 'react'
import { money, dayLabel } from './lib/core.js'

export const DataContext = createContext(null)
export const useData = () => useContext(DataContext)

export const COLORS = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6', '#64748b']
export const BOOK_TYPES = { bank: '🏦', cash: '💵', card: '💳', wallet: '👛' }

export function Sheet({ title, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-line bg-card p-5 sm:rounded-3xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button className="btn-soft px-3! py-1.5!" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Empty({ icon, title, children }) {
  return (
    <div className="py-10 text-center">
      <div className="text-3xl">{icon}</div>
      <p className="mt-2 font-semibold">{title}</p>
      {children && <div className="mt-1 text-sm text-muted">{children}</div>}
    </div>
  )
}

export function Header({ title, subtitle, children }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
      </div>
      {children}
    </div>
  )
}

export function BookChips({ books, value, onChange, all = true }) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-1">
      {all && <button type="button" className={`chip ${!value ? 'chip-on' : ''}`} onClick={() => onChange(null)}>All books</button>}
      {books.map((b) => (
        <button type="button" key={b.id} className={`chip ${value === b.id ? 'chip-on' : ''}`} onClick={() => onChange(b.id)}>
          {BOOK_TYPES[b.type]} {b.name}
        </button>
      ))}
    </div>
  )
}

export function EntryList({ items, onSelect }) {
  const { books, categories } = useData()
  const bookName = (id) => books.find((b) => b.id === id)?.name || '—'
  const icon = (e) => (e.kind === 'transfer' ? '🔄' : categories.find((c) => c.name === e.category && c.type === e.type)?.icon || '🏷️')
  const days = []
  for (const e of items) {
    if (days.at(-1)?.day !== e.day) days.push({ day: e.day, list: [] })
    days.at(-1).list.push(e)
  }
  return days.map(({ day, list }) => (
    <div key={day} className="mb-3">
      <p className="label px-1">{dayLabel(day)}</p>
      <div className="divide-y divide-line rounded-2xl border border-line bg-card">
        {list.map((e) => (
          <button key={e.key} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-soft/60 disabled:hover:bg-transparent" onClick={() => onSelect?.(e)} disabled={!onSelect}>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-soft text-lg">{icon(e)}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{e.kind === 'transfer' ? `${bookName(e.from_book_id)} → ${bookName(e.to_book_id)}` : e.category}</span>
              <span className="block truncate text-xs text-muted">{[e.kind === 'transfer' ? 'Transfer' : e.owner || bookName(e.book_id), e.notes].filter(Boolean).join(' · ')}</span>
            </span>
            <span className={`font-semibold tabular-nums ${e.type === 'INCOME' ? 'text-good' : e.type === 'EXPENSE' ? 'text-text' : 'text-muted'}`}>
              {e.type === 'INCOME' ? '+' : e.type === 'EXPENSE' ? '−' : ''}{money(e.amount)}
            </span>
          </button>
        ))}
      </div>
    </div>
  ))
}
