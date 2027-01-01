// Turns a report model into a pdfmake document. Loaded only when a PDF is downloaded.
import { money, shortMoney } from './core.js'

const BRAND = '#4f46e5'
const GOOD = '#047857'
const BAD = '#be123c'
const MUTED = '#64697d'
const LINE = '#e3e5ee'
const PALETTE = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6', '#64748b']
const WIDTH = 515

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const date = (day) => `${Number(day.slice(8))} ${MONTHS[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`
// The built-in font has no emoji or arrows, so strip what it cannot draw.
const clean = (s) => String(s ?? '').replace(/[^\u0020-\u024F\u20B9\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026]/g, '').trim()

const heading = (text) => ({ text, style: 'h2', margin: [0, 18, 0, 8] })
const right = (text, extra) => ({ text, alignment: 'right', ...extra })

const layout = {
  hLineWidth: (i, node) => (i === 0 || i === node.table.body.length ? 0 : 0.5),
  vLineWidth: () => 0,
  hLineColor: () => LINE,
  paddingTop: () => 5,
  paddingBottom: () => 5,
}

const table = (head, rows, widths) => ({
  table: { headerRows: 1, widths, dontBreakRows: true, body: [head.map((h) => (typeof h === 'string' ? { text: h, style: 'th' } : { ...h, style: 'th' })), ...rows] },
  layout,
})

function cards(items) {
  return {
    columns: items.map((c) => ({
      table: { widths: ['*'], body: [[{ stack: [{ text: c.label, color: MUTED, fontSize: 8 }, { text: c.value, fontSize: 15, bold: true, color: c.color || '#161823', margin: [0, 3, 0, 0] }, { text: c.note || ' ', fontSize: 7, color: MUTED }], fillColor: '#f4f5fa', margin: [8, 7, 8, 6] }]] },
      layout: 'noBorders',
    })),
    columnGap: 8,
  }
}

const change = (now, before) => (before ? `${now >= before ? 'up' : 'down'} ${Math.abs(((now - before) / before) * 100).toFixed(0)}% vs previous` : '')

function categoryBars(categories) {
  if (!categories.length) return { text: 'No expenses in this period.', color: MUTED }
  const max = categories[0].amount
  return {
    table: {
      widths: [120, '*', 35, 80],
      body: categories.map((c, i) => [
        clean(c.category),
        { canvas: [{ type: 'rect', x: 0, y: 2, w: Math.max(3, (c.amount / max) * 220), h: 7, r: 3, color: PALETTE[i % PALETTE.length] }] },
        right(`${(c.share * 100).toFixed(0)}%`, { color: MUTED }),
        right(money(c.amount), { bold: true }),
      ]),
    },
    layout: 'noBorders',
  }
}

function trendChart(trend) {
  const max = Math.max(1, ...trend.flatMap((t) => [t.income, t.expense]))
  const height = 110
  const slot = (WIDTH - 40) / Math.max(trend.length, 1)
  const bar = Math.min(12, Math.max(2, slot / 2 - 1))
  const every = Math.ceil(trend.length / 12)
  let svg = `<svg width="${WIDTH}" height="${height + 30}" viewBox="0 0 ${WIDTH} ${height + 30}">`
  for (let i = 0; i <= 2; i += 1) {
    const y = 5 + (height * i) / 2
    svg += `<line x1="40" y1="${y}" x2="${WIDTH}" y2="${y}" stroke="${LINE}" stroke-width="0.5"/>`
    svg += `<text x="34" y="${y + 3}" font-size="7" fill="${MUTED}" text-anchor="end">${shortMoney((max * (2 - i)) / 2)}</text>`
  }
  trend.forEach((t, i) => {
    const x = 40 + slot * i + (slot - bar * 2) / 2
    for (const [value, color, offset] of [[t.income, '#10b981', 0], [t.expense, '#f43f5e', bar]]) {
      const h = (value / max) * height
      if (h > 0) svg += `<rect x="${x + offset}" y="${5 + height - h}" width="${bar}" height="${h}" fill="${color}"/>`
    }
    if (i % every === 0) svg += `<text x="${x + bar}" y="${height + 17}" font-size="7" fill="${MUTED}" text-anchor="middle">${t.label}</text>`
  })
  return { svg: `${svg}</svg>` }
}

const bookTable = (books) => table(
  ['Book', right('Opening'), right('In'), right('Out'), right('Transfers'), right('Closing')],
  books.map((b) => [clean(b.name), right(money(b.opening)), right(money(b.income), { color: GOOD }), right(money(b.expense), { color: BAD }), right(money(b.transferIn - b.transferOut + b.adjustment, { sign: true })), right(money(b.closing), { bold: true })]),
  ['*', 78, 68, 68, 68, 80],
)

function summary(r) {
  return [
    cards([
      { label: 'Money in', value: money(r.totals.income), color: GOOD, note: change(r.totals.income, r.previous.income) },
      { label: 'Money out', value: money(r.totals.expense), color: BAD, note: change(r.totals.expense, r.previous.expense) },
      { label: 'Saved', value: money(r.totals.net), note: r.totals.income ? `${((r.totals.net / r.totals.income) * 100).toFixed(0)}% of money in` : '' },
      { label: 'Closing balance', value: money(r.closing), color: BRAND, note: `opening ${money(r.opening)}` },
    ]),
    heading('Books'),
    bookTable(r.books),
    heading('Where the money went'),
    categoryBars(r.expenses),
  ]
}

function detailed(r) {
  const out = [...summary(r), heading('Money in (green) and out (red)'), trendChart(r.trend)]
  out.push({ text: `Average spend per day: ${money(Math.round(r.dailyAverage))}`, color: MUTED, margin: [0, 4, 0, 0] })
  if (r.incomes.length) out.push(heading('Income sources'), table(['Category', right('Share'), right('Amount')], r.incomes.map((c) => [clean(c.category), right(`${(c.share * 100).toFixed(0)}%`), right(money(c.amount))]), ['*', 60, 100]))
  if (r.top.length) out.push(heading('Biggest expenses'), table(['Date', 'Category', 'Note', 'Book', right('Amount')], r.top.map((t) => [date(t.day), clean(t.category), clean(t.notes), clean(t.book), right(money(t.amount))]), [65, 95, '*', 70, 70]))
  if (r.budgets.length) out.push(heading('Budgets (all books)'), table(['Category', right('Spent'), right('Budget'), right('Left')], r.budgets.map((b) => [clean(b.category), right(money(b.spent)), right(money(b.limit)), right(money(b.limit - b.spent), { color: b.spent > b.limit ? BAD : GOOD })]), ['*', 90, 90, 90]))
  out.push(heading('All entries'))
  out.push(r.entries.length
    ? table(['Date', 'Category', 'Book', 'Note', right('Amount')], r.entries.map((e) => [date(e.day), clean(e.label), clean(e.book), clean(e.notes), right(`${e.type === 'INCOME' ? '+' : e.type === 'EXPENSE' ? '-' : ''}${money(e.amount)}`, { color: e.type === 'INCOME' ? GOOD : e.type === 'EXPENSE' ? '#161823' : MUTED })]), [62, 95, 90, '*', 75])
    : { text: 'No entries in this period.', color: MUTED })
  return out
}

function statements(r) {
  return r.books.flatMap((b, i) => [
    { text: clean(b.name), style: 'h2', fontSize: 15, margin: [0, 6, 0, 8], ...(i ? { pageBreak: 'before' } : {}) },
    cards([
      { label: 'Opening balance', value: money(b.opening) },
      { label: 'Total in', value: money(b.income + b.transferIn), color: GOOD },
      { label: 'Total out', value: money(b.expense + b.transferOut), color: BAD },
      { label: 'Closing balance', value: money(b.closing), color: BRAND },
    ]),
    { margin: [0, 12, 0, 0], ...table(
      ['Date', 'Particulars', right('In'), right('Out'), right('Balance')],
      [
        [date(r.from), { text: 'Opening balance', color: MUTED }, '', '', right(money(b.opening))],
        ...b.rows.map((m) => [date(m.day), { text: [clean(m.label), m.notes ? { text: `  ${clean(m.notes)}`, color: MUTED } : ''] }, right(m.amount > 0 ? money(m.amount) : '', { color: GOOD }), right(m.amount < 0 ? money(-m.amount) : '', { color: BAD }), right(money(m.balance))]),
      ],
      [62, '*', 70, 70, 80],
    ) },
  ])
}

export function reportDoc(report, style) {
  const body = { summary, detailed, statement: statements }[style](report)
  const title = { summary: 'Summary report', detailed: 'Analytics report', statement: 'Book statements' }[style]
  return {
    pageSize: 'A4',
    pageMargins: [40, 40, 40, 45],
    info: { title: `SimplySpent ${title}` },
    content: [
      { columns: [{ text: 'SimplySpent', color: BRAND, bold: true, fontSize: 18 }, right(title, { fontSize: 12, bold: true, margin: [0, 5, 0, 0] })] },
      { text: `${date(report.from)} to ${date(report.to)}  •  ${report.bookNames.map(clean).join(', ')}`, color: MUTED, margin: [0, 3, 0, 8] },
      { canvas: [{ type: 'line', x1: 0, y1: 0, x2: WIDTH, y2: 0, lineWidth: 1.5, lineColor: BRAND }], margin: [0, 0, 0, 12] },
      ...body,
    ],
    footer: (page, pages) => ({ columns: [{ text: `Generated ${date(report.generated)}` }, right(`Page ${page} of ${pages}`)], margin: [40, 15, 40, 0], fontSize: 8, color: MUTED }),
    styles: { h2: { fontSize: 12, bold: true }, th: { bold: true, fontSize: 8, color: MUTED } },
    defaultStyle: { fontSize: 9, color: '#161823' },
  }
}

export const reportFileName = (report, style) => `SimplySpent-${style}-${report.from}-to-${report.to}.pdf`
