import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { Download, SearchX } from 'lucide-react'
import { useData, Header, Empty, BookChips, EntryList } from '../ui.jsx'
import { entries, periodRange, PERIODS, toCSV, money, totals, today } from '../lib/core.js'

export default function ActivityPage() {
  const { books, transactions, transfers, openEntry } = useData()
  const [params] = useSearchParams()
  const [bookId, setBookId] = useState(params.get('book'))
  const [period, setPeriod] = useState(params.get('period') || 'all')
  const [category, setCategory] = useState(params.get('category') || '')
  const [type, setType] = useState('')
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(100)
  const { from, to } = periodRange(period)
  const q = search.trim().toLowerCase()
  const bookName = (id) => books.find((b) => b.id === id)?.name || ''
  const list = entries(transactions, transfers, bookId).filter((e) =>
    e.day >= from && e.day <= to &&
    (!type || e.type === type) &&
    (!category || e.category === category) &&
    (!q || `${e.category || 'transfer'} ${e.notes} ${e.amount} ${bookName(e.book_id || e.from_book_id)} ${bookName(e.to_book_id)}`.toLowerCase().includes(q)))
  const sum = totals(list.filter((e) => e.kind === 'tx').map((e) => ({ amount: e.amount, transaction_type: e.type, transaction_date: e.day })))
  const names = [...new Set(transactions.map((t) => t.category))].sort()

  const exportCsv = () => {
    const url = URL.createObjectURL(new Blob(['﻿', toCSV(list, books)], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `simplyspent-${today()}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      <Header title="Activity" subtitle={`${list.length} ${list.length === 1 ? 'entry' : 'entries'} · in ${money(sum.income)} · out ${money(sum.expense)}`}>
        <button className="btn-soft" onClick={exportCsv} disabled={!list.length}><Download size={16} /> Export CSV</button>
      </Header>
      <BookChips books={books} value={bookId} onChange={setBookId} />
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <input className="input col-span-2 md:col-span-1" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="input" value={period} onChange={(e) => setPeriod(e.target.value)}>
          {PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
        </select>
        <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">All types</option><option value="EXPENSE">Expenses</option><option value="INCOME">Income</option><option value="TRANSFER">Transfers</option>
        </select>
        <select className="input col-span-2 md:col-span-1" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {names.map((n) => <option key={n}>{n}</option>)}
        </select>
      </div>
      {list.length
        ? <EntryList items={list.slice(0, limit)} onSelect={openEntry} />
        : <div className="card"><Empty icon={SearchX} title="No entries match">Try a different search or period.</Empty></div>}
      {list.length > limit && <button className="btn-soft w-full" onClick={() => setLimit(limit + 100)}>Show more ({list.length - limit} left)</button>}
    </>
  )
}
