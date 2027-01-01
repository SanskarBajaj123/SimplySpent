// One-line entry parser, shared by the web app, mobile app and Telegram bot (keep copies identical).
//   250 food lunch            expense in the default book
//   +50000 salary @sbi        income
//   450 petrol yesterday @cash
//   transfer 2000 sbi cash
import { addDays, isDay } from './core.js'

const AMOUNT = /^(\+|-)?(?:₹|rs\.?)?(\d[\d,]*(?:\.\d{1,2})?)(k|l)?$/i
const MULTIPLIER = { k: 1000, l: 100000 }

function readAmount(token) {
  const m = AMOUNT.exec(token)
  if (!m) return null
  const value = Number(m[2].replace(/,/g, '')) * (MULTIPLIER[m[3]?.toLowerCase()] || 1)
  return value > 0 && value < 1e10 ? { value: Math.round(value * 100) / 100, sign: m[1] || '' } : null
}

function readDay(token, today) {
  const t = token.toLowerCase()
  if (t === 'today') return today
  if (t === 'yesterday') return addDays(today, -1)
  if (isDay(t)) return t
  const m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/.exec(t)
  if (!m) return null
  const pad = (n) => String(n).padStart(2, '0')
  const day = `${m[3] || today.slice(0, 4)}-${pad(m[2])}-${pad(m[1])}`
  if (!isDay(day)) return null
  // A date without a year means the most recent one, not a future one.
  return !m[3] && day > today ? `${Number(today.slice(0, 4)) - 1}${day.slice(4)}` : day
}

const simple = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '')

export function findBook(books, token) {
  const t = simple(token)
  if (!t) return null
  const live = books.filter((b) => !b.archived_at)
  const exact = live.find((b) => b.code === t || simple(b.name) === t)
  if (exact) return exact
  const starts = live.filter((b) => b.code.startsWith(t) || simple(b.name).startsWith(t))
  return starts.length === 1 ? starts[0] : null
}

export function findCategory(categories, words, types) {
  for (const type of types) {
    const list = categories.filter((c) => c.type === type)
    for (const word of words) {
      const w = word.toLowerCase()
      const hit = list.find((c) => simple(c.name) === simple(w)) || list.find((c) => c.keywords?.includes(w))
      if (hit) return hit
    }
  }
  return null
}

// Returns { error } or an entry: { type, amount, day, notes, book_id | from_book_id + to_book_id, category }.
// category is null when no word matched, so the caller can ask.
export function parseEntry(text, { books, categories, today }) {
  const tokens = String(text).trim().split(/\s+/).filter(Boolean)
  const transfer = tokens[0]?.toLowerCase() === 'transfer'
  if (transfer) tokens.shift()

  let amount = null
  let day = null
  const named = []
  const words = []
  for (const token of tokens) {
    const number = !amount && readAmount(token)
    const date = !day && readDay(token, today)
    if (date) day = date
    else if (number) amount = number
    else if (token.startsWith('@')) named.push(token.slice(1))
    else words.push(token)
  }
  if (!amount) return { error: 'No amount found. Try: 250 food lunch' }
  day = day || today

  if (transfer) {
    const found = []
    const rest = []
    for (const word of [...named, ...words]) {
      const book = found.length < 2 && word.toLowerCase() !== 'to' && word.toLowerCase() !== 'from' ? findBook(books, word) : null
      if (book) found.push(book)
      else if (!['to', 'from'].includes(word.toLowerCase())) rest.push(word)
    }
    if (found.length < 2 || found[0].id === found[1].id) return { error: 'Name two different books. Try: transfer 2000 sbi cash' }
    return { type: 'TRANSFER', amount: amount.value, day, notes: rest.join(' '), from_book_id: found[0].id, to_book_id: found[1].id }
  }

  let book = null
  if (named.length) {
    book = findBook(books, named[0])
    if (!book) return { error: `No book called "${named[0]}". Your books: ${books.filter((b) => !b.archived_at).map((b) => `@${b.code}`).join(' ')}` }
  } else {
    book = books.find((b) => b.is_default) || books[0]
  }
  if (!book) return { error: 'Create a book first.' }

  const types = amount.sign === '+' ? ['INCOME'] : amount.sign === '-' ? ['EXPENSE'] : ['EXPENSE', 'INCOME']
  const category = findCategory(categories, words, types)
  // Drop a leading category name from the note; keep descriptive keywords such as "lunch".
  const notes = category && words[0] && simple(category.name).startsWith(simple(words[0])) ? words.slice(1) : words
  return {
    type: category?.type || (amount.sign === '+' ? 'INCOME' : 'EXPENSE'),
    amount: amount.value,
    day,
    notes: notes.join(' ').slice(0, 200),
    book_id: book.id,
    category: category?.name || null,
    words: words.map((w) => w.toLowerCase()),
  }
}
