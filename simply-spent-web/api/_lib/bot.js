// Telegram bot logic. `db` uses the secret key, which bypasses row-level security,
// so EVERY query here must be limited to the linked user.
import { parseEntry } from '../../src/lib/parser.js'
import { money, totals, byCategory, toTimestamp, dayLabel } from '../../src/lib/core.js'
import { fetchAll } from '../../src/lib/api.js'

const HELP = `Send an expense or income in one line:
250 food lunch
250 food lunch @hdfc
+50000 salary @sbi
450 petrol yesterday @cash
transfer 2000 sbi cash

/balance  balances of all books
/month  this month so far
/undo  remove the last entry sent here
/books  your book names
/unlink  disconnect this chat`

export const todayIn = (timeZone, now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)

const check = ({ data, error }) => {
  if (error) throw new Error(error.message)
  return data
}

const grid = (buttons, perRow = 2) => {
  const rows = []
  for (let i = 0; i < buttons.length; i += perRow) rows.push(buttons.slice(i, i + perRow))
  return rows
}
const button = (text, data) => ({ text, callback_data: data })
const entryButtons = (id) => [[button('↩️ Undo', `u:t:${id}`), button('📚 Book', `bm:${id}`), button('🏷️ Category', `cm:${id}`)]]

async function context(db, userId, today) {
  const [books, categories] = await Promise.all([
    db.from('books').select('*').eq('user_id', userId).order('created_at').then(check),
    db.from('categories').select('*').eq('user_id', userId).order('id').then(check),
  ])
  return { books, categories, today }
}

const balancesFor = (db, userId) => db.rpc('book_balances', { p_user: userId }).then(check)

async function describe(db, userId, t, books, today) {
  const book = books.find((b) => b.id === t.book_id)
  const balance = (await balancesFor(db, userId)).find((b) => b.id === t.book_id)?.balance
  const sign = t.transaction_type === 'INCOME' ? '+' : '−'
  return `✅ ${sign}${money(t.amount)}  ${t.category}\n${book?.name} · ${dayLabel(String(t.transaction_date).slice(0, 10), today)}${t.notes ? ` · ${t.notes}` : ''}\nBalance: ${money(balance)}`
}

async function insertEntry(db, userId, entry) {
  return check(await db.from('transactions').insert({
    user_id: userId, book_id: entry.book_id, amount: entry.amount, transaction_type: entry.type,
    category: entry.category, notes: entry.notes || null, transaction_date: toTimestamp(entry.day), source: 'telegram',
  }).select().single())
}

async function link(db, chatId, code, send) {
  const row = check(await db.from('telegram_link_codes').select('user_id').eq('code', code).gt('expires_at', new Date().toISOString()).maybeSingle())
  if (!row) return send('That link has expired. In SimplySpent, open Settings and tap Connect Telegram again.')
  check(await db.from('telegram_links').delete().eq('chat_id', chatId))
  check(await db.from('telegram_links').upsert({ user_id: row.user_id, chat_id: chatId, linked_at: new Date().toISOString() }))
  check(await db.from('telegram_link_codes').delete().eq('user_id', row.user_id))
  return send(`Connected ✅\n\n${HELP}`)
}

async function balanceText(db, userId) {
  const books = (await balancesFor(db, userId)).filter((b) => !b.archived_at)
  const total = books.reduce((s, b) => s + Number(b.balance), 0)
  return `${books.map((b) => `${b.name}: ${money(b.balance)}`).join('\n')}\n\nTotal: ${money(total)}`
}

async function monthText(db, userId, today) {
  const start = `${today.slice(0, 7)}-01`
  const rows = await fetchAll(() => db.from('transactions').select('*').eq('user_id', userId).gte('transaction_date', toTimestamp(start)).order('id'))
  const sum = totals(rows, start, `${today.slice(0, 7)}-31`)
  const top = byCategory(rows, 'EXPENSE', start, `${today.slice(0, 7)}-31`).slice(0, 5)
  return [`This month`, `In: ${money(sum.income)}`, `Out: ${money(sum.expense)}`, `Saved: ${money(sum.net)}`, ...(top.length ? ['', ...top.map((c) => `${c.category}: ${money(c.amount)}`)] : [])].join('\n')
}

async function undoLast(db, userId) {
  const last = (table) => db.from(table).select('*').eq('user_id', userId).eq('source', 'telegram').order('created_at', { ascending: false }).limit(1).maybeSingle().then(check)
  const [t, x] = await Promise.all([last('transactions'), last('transfers')])
  if (!t && !x) return 'Nothing to undo.'
  const isTransfer = x && (!t || x.created_at > t.created_at)
  const row = isTransfer ? x : t
  check(await db.from(isTransfer ? 'transfers' : 'transactions').delete().eq('id', row.id).eq('user_id', userId))
  return `Removed ${isTransfer ? 'transfer' : row.category} of ${money(row.amount)}.`
}

async function onMessage({ db, userId, chatId, text, today, send }) {
  const command = text.startsWith('/') ? text.split(/[\s@]/)[0].toLowerCase() : null
  if (command === '/help' || command === '/start') return send(HELP)
  if (command === '/balance') return send(await balanceText(db, userId))
  if (command === '/month') return send(await monthText(db, userId, today))
  if (command === '/undo') return send(await undoLast(db, userId))
  if (command === '/unlink') {
    check(await db.from('telegram_links').delete().eq('user_id', userId))
    return send('Disconnected.')
  }

  const ctx = await context(db, userId, today)
  if (command === '/books') return send(ctx.books.filter((b) => !b.archived_at).map((b) => `@${b.code} — ${b.name}${b.is_default ? ' (default)' : ''}`).join('\n'))
  if (command) return send(HELP)

  const entry = parseEntry(text, ctx)
  if (entry.error) return send(entry.error)

  if (entry.type === 'TRANSFER') {
    const row = check(await db.from('transfers').insert({
      user_id: userId, from_book_id: entry.from_book_id, to_book_id: entry.to_book_id, amount: entry.amount,
      notes: entry.notes || null, transfer_date: toTimestamp(entry.day), source: 'telegram',
    }).select().single())
    const name = (id) => ctx.books.find((b) => b.id === id)?.name
    return send(`🔄 ${money(entry.amount)}  ${name(row.from_book_id)} → ${name(row.to_book_id)}`, [[button('↩️ Undo', `u:x:${row.id}`)]])
  }

  if (!entry.category) {
    // Unknown word: ask, and remember the answer for next time.
    const pending = check(await db.from('telegram_pending').insert({ chat_id: chatId, draft: entry }).select().single())
    const options = ctx.categories.filter((c) => c.type === entry.type)
    return send(`${money(entry.amount)}: which category?`, grid(options.map((c) => button(`${c.icon} ${c.name}`, `p:${pending.id}:${c.id}`))))
  }

  const row = await insertEntry(db, userId, entry)
  return send(await describe(db, userId, row, ctx.books, today), entryButtons(row.id))
}

async function onButton({ db, userId, chatId, data, today, edit }) {
  const [action, a, b] = data.split(':')

  if (action === 'u') {
    const table = a === 'x' ? 'transfers' : 'transactions'
    const gone = check(await db.from(table).delete().eq('id', Number(b)).eq('user_id', userId).select())
    return edit(gone.length ? `Removed ${money(gone[0].amount)}.` : 'Already removed.')
  }

  const ctx = await context(db, userId, today)

  if (action === 'p') {
    const pending = check(await db.from('telegram_pending').delete().eq('id', Number(a)).eq('chat_id', chatId).select())[0]
    const category = ctx.categories.find((c) => c.id === Number(b))
    if (!pending || !category) return edit('That request has expired. Send it again.')
    const row = await insertEntry(db, userId, { ...pending.draft, category: category.name })
    const word = pending.draft.words?.find((w) => /^[a-z]{3,20}$/.test(w))
    if (word && !category.keywords.includes(word)) {
      check(await db.from('categories').update({ keywords: [...category.keywords, word] }).eq('id', category.id).eq('user_id', userId))
    }
    return edit(await describe(db, userId, row, ctx.books, today), entryButtons(row.id))
  }

  const row = check(await db.from('transactions').select('*').eq('id', Number(a)).eq('user_id', userId).maybeSingle())
  if (!row) return edit('That entry no longer exists.')
  const text = await describe(db, userId, row, ctx.books, today)

  if (action === 'bm') return edit(text, grid(ctx.books.filter((x) => !x.archived_at).map((x) => button(x.name, `b:${row.id}:${x.id}`))))
  if (action === 'cm') return edit(text, grid(ctx.categories.filter((c) => c.type === row.transaction_type).map((c) => button(`${c.icon} ${c.name}`, `k:${row.id}:${c.id}`))))

  const patch = action === 'b' ? ctx.books.some((x) => x.id === b) && { book_id: b }
    : action === 'k' && ctx.categories.find((c) => c.id === Number(b)) && { category: ctx.categories.find((c) => c.id === Number(b)).name }
  if (!patch) return edit(text, entryButtons(row.id))
  check(await db.from('transactions').update(patch).eq('id', row.id).eq('user_id', userId))
  return edit(await describe(db, userId, { ...row, ...patch }, ctx.books, today), entryButtons(row.id))
}

// telegram(method, payload) calls the Bot API.
export async function handleUpdate(update, { db, telegram, timeZone = 'Asia/Kolkata' }) {
  const callback = update.callback_query
  const message = callback?.message || update.message
  if (!message?.chat || message.chat.type !== 'private') return
  const chatId = message.chat.id

  // Telegram retries on timeouts; handle each update once.
  const seen = await db.from('telegram_updates').insert({ update_id: update.update_id })
  if (seen.error) {
    if (seen.error.code === '23505') return
    throw new Error(seen.error.message)
  }

  const markup = (keyboard) => (keyboard ? { reply_markup: { inline_keyboard: keyboard } } : {})
  const send = (text, keyboard) => telegram('sendMessage', { chat_id: chatId, text, ...markup(keyboard) })
  const edit = (text, keyboard) => telegram('editMessageText', { chat_id: chatId, message_id: message.message_id, text, ...markup(keyboard) })

  try {
    if (callback) await telegram('answerCallbackQuery', { callback_query_id: callback.id })
    const text = (update.message?.text || '').trim()
    if (!callback && !text) return await send(HELP)

    const start = /^\/start\s+([a-f0-9]{20})$/.exec(text)
    if (start) return await link(db, chatId, start[1], send)

    const owner = check(await db.from('telegram_links').select('user_id').eq('chat_id', chatId).maybeSingle())
    if (!owner) return await send('This chat is not connected. In SimplySpent, open Settings and tap Connect Telegram.')

    const args = { db, userId: owner.user_id, chatId, today: todayIn(timeZone) }
    if (callback) return await onButton({ ...args, data: callback.data || '', edit })
    return await onMessage({ ...args, text, send })
  } catch (e) {
    console.error('telegram update failed:', e.message)
    await send('Something went wrong, nothing may have been saved. Check /balance and try again.')
  }
}
