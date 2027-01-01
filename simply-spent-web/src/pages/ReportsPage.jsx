import { useState } from 'react'
import { Download } from 'lucide-react'
import { toast } from 'sonner'
import { useData, Header } from '../ui.jsx'
import { money, today, addMonths, isDay, periodRange } from '../lib/core.js'
import { BookIcon } from '../icons.jsx'
import { buildReport, monthRange, REPORT_STYLES } from '../lib/report.js'

const MODES = [['month', 'A month'], ['custom', 'Date range'], ['year', 'This year'], ['all', 'All time']]

export default function ReportsPage() {
  const data = useData()
  const [mode, setMode] = useState('month')
  const [month, setMonth] = useState(today().slice(0, 7))
  const [custom, setCustom] = useState({ from: addMonths(today(), -1), to: today() })
  const [picked, setPicked] = useState(() => data.books.filter((b) => !b.archived_at).map((b) => b.id))
  const [style, setStyle] = useState('detailed')
  const [busy, setBusy] = useState(false)

  const range = mode === 'month' ? (/^\d{4}-\d{2}$/.test(month) ? monthRange(month) : null)
    : mode === 'custom' ? (isDay(custom.from) && isDay(custom.to) && custom.from <= custom.to ? custom : null)
      : periodRange(mode)
  const report = range && picked.length ? buildReport(data, { bookIds: picked, from: range.from, to: range.to }) : null
  const toggle = (id) => setPicked((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]))

  const download = async () => {
    setBusy(true)
    try {
      const [{ default: pdfMake }, { default: fonts }, { reportDoc, reportFileName }] = await Promise.all([
        import('pdfmake/build/pdfmake'), import('pdfmake/build/vfs_fonts'), import('../lib/reportPdf.js'),
      ])
      pdfMake.addVirtualFileSystem(fonts)
      await pdfMake.createPdf(reportDoc(report, style)).download(reportFileName(report, style))
    } catch (e) {
      toast.error(`Could not create the PDF: ${e.message}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Header title="Reports" subtitle="Download a PDF for any period and any set of books." />

      <section className="card space-y-3">
        <h2 className="font-semibold">Period</h2>
        <div className="flex flex-wrap gap-2">
          {MODES.map(([v, l]) => <button key={v} className={`chip ${mode === v ? 'chip-on' : ''}`} onClick={() => setMode(v)}>{l}</button>)}
        </div>
        {mode === 'month' && <input type="month" aria-label="Month" className="input max-w-60" value={month} onChange={(e) => setMonth(e.target.value)} />}
        {mode === 'custom' && (
          <div className="flex flex-wrap items-center gap-2">
            <input type="date" aria-label="From date" className="input w-auto!" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
            <span className="text-muted">to</span>
            <input type="date" aria-label="To date" className="input w-auto!" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
          </div>
        )}
      </section>

      <section className="card space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Books</h2>
          <button className="text-sm text-brand" onClick={() => setPicked(picked.length === data.books.length ? [] : data.books.map((b) => b.id))}>
            {picked.length === data.books.length ? 'Clear' : 'Select all'}
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {data.books.map((b) => (
            <button key={b.id} aria-pressed={picked.includes(b.id)} className={`chip ${picked.includes(b.id) ? 'chip-on' : ''}`} onClick={() => toggle(b.id)}>
              <BookIcon type={b.type} />{b.name}
            </button>
          ))}
        </div>
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold">Layout</h2>
        <div className="grid gap-3 md:grid-cols-3">
          {REPORT_STYLES.map((s) => (
            <button key={s.value} aria-pressed={style === s.value} onClick={() => setStyle(s.value)} className={`rounded-xl border p-4 text-left ${style === s.value ? 'border-brand bg-brand/5' : 'border-line hover:bg-soft'}`}>
              <span className="block font-semibold">{s.title}</span>
              <span className="mt-1 block text-sm text-muted">{s.text}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="card flex flex-wrap items-center justify-between gap-4">
        {report ? (
          <p className="text-sm text-muted">
            {report.entries.length} {report.entries.length === 1 ? 'entry' : 'entries'} · in <b className="text-good">{money(report.totals.income)}</b> · out <b className="text-bad">{money(report.totals.expense)}</b> · closing <b className="text-text">{money(report.closing)}</b>
          </p>
        ) : <p className="text-sm text-bad">{picked.length ? 'Pick a valid period.' : 'Pick at least one book.'}</p>}
        <button className="btn-primary" disabled={!report || busy} onClick={download}><Download size={16} /> {busy ? 'Preparing…' : 'Download PDF'}</button>
      </section>
    </>
  )
}
