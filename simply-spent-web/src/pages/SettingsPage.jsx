import { useCallback, useEffect, useState } from 'react'
import { Moon, Sun, LogOut, X } from 'lucide-react'
import { useData, Header } from '../ui.jsx'
import { CategoryIcon } from '../icons.jsx'
import { addCategory, removeCategory, saveBudget, telegramStatus, telegramCode, telegramUnlink } from '../lib/api.js'
import { supabase, config } from '../supabaseClient.js'

function Telegram() {
  const { user } = useData()
  const [link, setLink] = useState(undefined)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const load = useCallback(() => telegramStatus(supabase, user.id).then(setLink).catch((e) => setError(e.message)), [user.id])

  useEffect(() => {
    load()
    window.addEventListener('focus', load)
    return () => window.removeEventListener('focus', load)
  }, [load])

  const run = (work) => work().catch((e) => setError(e.message))

  return (
    <section className="card">
      <h2 className="font-semibold">Telegram bot</h2>
      <p className="mb-3 text-sm text-muted">Add entries by sending a message like <code>250 food lunch @cash</code>.</p>
      {link ? (
        <div className="flex items-center justify-between text-sm">
          <span className="text-good">Connected</span>
          <button className="btn-danger" onClick={() => run(async () => { await telegramUnlink(supabase, user.id); setCode(''); await load() })}>Disconnect</button>
        </div>
      ) : code ? (
        <div className="space-y-2 text-sm">
          {config.bot && <a className="btn-primary" target="_blank" rel="noreferrer" href={`https://t.me/${config.bot}?start=${code}`}>Open Telegram</a>}
          <p>{config.bot ? 'Or send' : 'Send'} this to the bot within 10 minutes:</p>
          <code className="block select-all rounded-lg bg-soft p-2">/start {code}</code>
        </div>
      ) : (
        <button className="btn-primary" disabled={link === undefined} onClick={() => run(async () => setCode(await telegramCode(supabase)))}>Connect Telegram</button>
      )}
      {error && <p className="mt-2 text-sm text-bad">{error}</p>}
    </section>
  )
}

export default function SettingsPage() {
  const { user, categories, budgets, refresh, dark, toggleTheme } = useData()
  const [type, setType] = useState('EXPENSE')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const list = categories.filter((c) => c.type === type)

  const run = async (work) => {
    setError('')
    try {
      await work()
      await refresh()
    } catch (e) {
      setError(e.message)
    }
  }

  return (
    <>
      <Header title="Settings" subtitle={user.email} />
      <Telegram />

      <section className="card">
        <h2 className="font-semibold">Categories and monthly budgets</h2>
        <div className="my-3 flex gap-2">
          {[['EXPENSE', 'Expense'], ['INCOME', 'Income']].map(([v, l]) => <button key={v} className={`chip ${type === v ? 'chip-on' : ''}`} onClick={() => setType(v)}>{l}</button>)}
        </div>
        {error && <p className="mb-2 text-sm text-bad">{error}</p>}
        {list.map((c) => {
          const budget = budgets.find((b) => b.category === c.name)
          return (
            <div key={c.id} className="flex items-center gap-3 border-t border-line py-2 text-sm">
              <span className="text-muted"><CategoryIcon name={c.name} size={16} /></span>
              <span className="flex-1">{c.name}</span>
              {type === 'EXPENSE' && (
                <input className="input w-28! py-1.5!" inputMode="decimal" placeholder="Budget" aria-label={`Budget for ${c.name}`}
                  key={budget?.amount ?? 'none'} defaultValue={budget ? Number(budget.amount) : ''}
                  onBlur={(e) => {
                    const amount = Number(e.target.value || 0)
                    if (Number.isFinite(amount) && amount !== Number(budget?.amount || 0)) run(() => saveBudget(supabase, user.id, c.name, amount))
                  }} />
              )}
              <button className="text-muted hover:text-bad" aria-label={`Delete ${c.name}`} onClick={() => window.confirm(`Remove ${c.name}? Existing entries keep it.`) && run(() => removeCategory(supabase, c.id))}><X size={16} /></button>
            </div>
          )
        })}
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); run(async () => { await addCategory(supabase, user.id, name, type); setName('') }) }}>
          <input className="input flex-1" placeholder="New category" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn-soft">Add</button>
        </form>
      </section>

      <section className="card flex items-center justify-between">
        <button className="btn-soft" onClick={toggleTheme}>{dark ? <Sun size={16} /> : <Moon size={16} />} {dark ? 'Light mode' : 'Dark mode'}</button>
        <button className="btn-danger" onClick={() => supabase.auth.signOut()}><LogOut size={16} /> Sign out</button>
      </section>
    </>
  )
}
