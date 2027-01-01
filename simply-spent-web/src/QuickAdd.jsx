import { useState } from 'react'
import { Zap } from 'lucide-react'
import { toast } from 'sonner'
import { useData } from './ui.jsx'
import { parseEntry } from './lib/parser.js'
import { saveEntry } from './lib/api.js'
import { money, today } from './lib/core.js'
import { supabase } from './supabaseClient.js'

export default function QuickAdd() {
  const { user, books, categories, refresh, openEntry } = useData()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    if (!text.trim() || busy) return
    const entry = parseEntry(text, { books, categories, today: today() })
    if (entry.error) return toast.error(entry.error)
    // Unknown category: open the form with everything else filled in.
    if (entry.type !== 'TRANSFER' && !entry.category) {
      openEntry({ ...entry, category: '' })
      return setText('')
    }
    setBusy(true)
    try {
      await saveEntry(supabase, user.id, entry)
      await refresh()
      setText('')
      const book = (id) => books.find((b) => b.id === id)?.name
      toast.success(entry.type === 'TRANSFER'
        ? `Moved ${money(entry.amount)} from ${book(entry.from_book_id)} to ${book(entry.to_book_id)}`
        : `${money(entry.amount)} ${entry.category} added to ${book(entry.book_id)}`)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="card p-2! flex items-center gap-2">
      <Zap size={18} className="ml-2 shrink-0 text-brand" />
      <input className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none placeholder:text-muted" aria-label="Quick add"
        placeholder="Quick add: 250 lunch @cash" value={text} onChange={(e) => setText(e.target.value)} />
      <button className="btn-primary" disabled={!text.trim() || busy}>Add</button>
    </form>
  )
}
