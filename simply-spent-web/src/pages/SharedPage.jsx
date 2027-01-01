import { useCallback, useEffect, useState } from 'react'
import { Users } from 'lucide-react'
import { useData, Header, Empty, EntryList } from '../ui.jsx'
import { loadSharing, shareWith, revokeShare } from '../lib/api.js'
import { entries, totals, money } from '../lib/core.js'
import { supabase } from '../supabaseClient.js'

export default function SharedPage() {
  const { user, books } = useData()
  const [sharing, setSharing] = useState(null)
  const [username, setUsername] = useState('')
  const [bookId, setBookId] = useState('')
  const [message, setMessage] = useState('')
  const [owner, setOwner] = useState(null)

  const load = useCallback(() => loadSharing(supabase, user.id).then(setSharing).catch((e) => setMessage(e.message)), [user.id])
  useEffect(() => { load() }, [load])

  const act = async (work, done) => {
    try {
      await work()
      setMessage(done)
      await load()
    } catch (e) {
      setMessage(e.message)
    }
  }

  if (!sharing) return <p className="text-muted">{message || 'Loading…'}</p>
  const selected = owner || sharing.owners[0]?.id
  const theirs = sharing.transactions.filter((t) => t.user_id === selected)
  const name = sharing.owners.find((o) => o.id === selected)?.username
  const sum = totals(theirs)

  return (
    <>
      <Header title="Shared" subtitle="Give someone read-only access to your entries." />
      <form className="card space-y-3" onSubmit={(e) => { e.preventDefault(); act(async () => { await shareWith(supabase, user.id, username, bookId); setUsername('') }, 'Shared.') }}>
        <div className="flex flex-wrap gap-2">
          <input className="input flex-1" placeholder="Their username" required value={username} onChange={(e) => setUsername(e.target.value)} />
          <select className="input w-auto!" value={bookId} onChange={(e) => setBookId(e.target.value)}>
            <option value="">All books</option>
            {books.map((b) => <option key={b.id} value={b.id}>Only {b.name}</option>)}
          </select>
          <button className="btn-primary">Share</button>
        </div>
        {message && <p className="text-sm text-muted">{message}</p>}
        {sharing.given.map((s) => (
          <div key={s.id} className="flex justify-between border-t border-line pt-3 text-sm">
            <span>{s.profiles?.username} · {s.book_id ? books.find((b) => b.id === s.book_id)?.name : 'All books'}</span>
            <button type="button" className="text-bad" onClick={() => act(() => revokeShare(supabase, s.id), 'Access removed.')}>Remove</button>
          </div>
        ))}
      </form>

      <h2 className="font-semibold">Shared with you</h2>
      {sharing.owners.length ? (
        <>
          <div className="flex gap-2 overflow-x-auto">
            {sharing.owners.map((o) => <button key={o.id} className={`chip ${selected === o.id ? 'chip-on' : ''}`} onClick={() => setOwner(o.id)}>{o.username}</button>)}
          </div>
          <p className="text-sm text-muted">In {money(sum.income)} · out {money(sum.expense)}</p>
          <EntryList items={entries(theirs, []).map((e) => ({ ...e, owner: name }))} />
        </>
      ) : <div className="card"><Empty icon={Users} title="Nothing shared with you yet">When someone shares their books, they appear here.</Empty></div>}
    </>
  )
}
