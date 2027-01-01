// HTML version of the report, printed to PDF by expo-print.
import { money } from './core.js'

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const COLORS = ['#2f7d62', '#3b6ea8', '#b7791f', '#a8503c', '#6d5a9e', '#4f8a8b', '#8a6d3b', '#7a7f78']

const table = (head, rows) => `<table><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`
const cards = (items) => `<div class="cards">${items.map(([label, value, color]) => `<div><small>${label}</small><b style="color:${color || '#171716'}">${value}</b></div>`).join('')}</div>`

function summary(r) {
  const max = r.expenses[0]?.amount || 1
  return cards([['Money in', money(r.totals.income), '#047857'], ['Money out', money(r.totals.expense), '#be123c'], ['Saved', money(r.totals.net)], ['Closing balance', money(r.closing), '#0f6b4f']])
    + `<h2>Books</h2>${table(['Book', 'Opening', 'In', 'Out', 'Closing'], r.books.map((b) => [esc(b.name), money(b.opening), money(b.income), money(b.expense), `<b>${money(b.closing)}</b>`]))}`
    + `<h2>Where the money went</h2>${r.expenses.length ? table(['Category', '', 'Share', 'Amount'], r.expenses.map((c, i) => [esc(c.category), `<span class="bar" style="width:${Math.max(2, (c.amount / max) * 160)}px;background:${COLORS[i % COLORS.length]}"></span>`, `${(c.share * 100).toFixed(0)}%`, money(c.amount)])) : '<p>No expenses in this period.</p>'}`
}

function detailed(r) {
  let out = summary(r)
  out += `<h2>Trend</h2>${table(['Period', 'In', 'Out'], r.trend.filter((x) => x.income || x.expense).map((x) => [esc(x.label), money(x.income), money(x.expense)]))}`
  if (r.top.length) out += `<h2>Biggest expenses</h2>${table(['Date', 'Category', 'Note', 'Amount'], r.top.map((x) => [x.day, esc(x.category), esc(x.notes), money(x.amount)]))}`
  if (r.budgets.length) out += `<h2>Budgets (all books)</h2>${table(['Category', 'Spent', 'Budget'], r.budgets.map((b) => [esc(b.category), money(b.spent), money(b.limit)]))}`
  return `${out}<h2>All entries</h2>${table(['Date', 'Category', 'Book', 'Note', 'Amount'], r.entries.map((e) => [e.day, esc(e.label), esc(e.book), esc(e.notes), `${e.type === 'INCOME' ? '+' : e.type === 'EXPENSE' ? '-' : ''}${money(e.amount)}`]))}`
}

const statement = (r) => r.books.map((b, i) => `<section${i ? ' class="break"' : ''}><h2>${esc(b.name)}</h2>${cards([['Opening', money(b.opening)], ['Total in', money(b.income + b.transferIn), '#047857'], ['Total out', money(b.expense + b.transferOut), '#be123c'], ['Closing', money(b.closing), '#0f6b4f']])}${table(['Date', 'Particulars', 'In', 'Out', 'Balance'], [[r.from, 'Opening balance', '', '', money(b.opening)], ...b.rows.map((m) => [m.day, `${esc(m.label)} <i>${esc(m.notes)}</i>`, m.amount > 0 ? money(m.amount) : '', m.amount < 0 ? money(-m.amount) : '', money(m.balance)])])}</section>`).join('')

export function reportHtml(r, style) {
  const body = { summary, detailed, statement }[style](r)
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@page{size:A4;margin:14mm}body{font-family:sans-serif;color:#171716;font-size:11px}h1{color:#0f6b4f;margin:0}h2{font-size:14px;margin:18px 0 8px}
.meta{color:#64645f;border-bottom:2px solid #0f6b4f;padding-bottom:8px;margin-bottom:12px}.cards{display:flex;gap:8px}.cards div{flex:1;background:#f7f7f5;border-radius:8px;padding:8px}
.cards small{display:block;color:#64645f}.cards b{font-size:15px}table{width:100%;border-collapse:collapse}th{text-align:left;color:#64645f;font-size:9px}td,th{padding:5px 4px;border-bottom:1px solid #e4e4df}
tr{page-break-inside:avoid}.bar{display:inline-block;height:7px;border-radius:4px;-webkit-print-color-adjust:exact}.break{page-break-before:always}i{color:#64645f}
</style></head><body><h1>SimplySpent</h1><div class="meta">${r.from} to ${r.to} • ${r.bookNames.map(esc).join(', ')}</div>${body}</body></html>`
}
