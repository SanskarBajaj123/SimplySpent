// Data access, shared with the mobile app (keep both copies identical).
import { bookCode, toTimestamp } from './core.js'

const check = ({ data, error }) => {
  if (error) throw new Error(error.message)
  return data
}

// Supabase returns at most 1000 rows per request, so page through everything.
export async function fetchAll(query) {
  const rows = []
  for (let from = 0; ; from += 1000) {
    const page = check(await query().range(from, from + 999))
    rows.push(...page)
    if (page.length < 1000) return rows
  }
}

export async function loadData(db, userId) {
  const own = (table, order) => () => db.from(table).select('*').eq('user_id', userId).order(order)
  const [books, transactions, transfers, reconciliations, categories, budgets] = await Promise.all([
    db.rpc('book_balances').then(check),
    fetchAll(own('transactions', 'id')),
    fetchAll(own('transfers', 'id')),
    fetchAll(own('reconciliations', 'id')),
    fetchAll(own('categories', 'id')),
    db.from('budgets').select('*').eq('user_id', userId).then(check),
  ])
  return { books, transactions, transfers, reconciliations, categories, budgets }
}

export async function saveEntry(db, userId, e) {
  const transfer = e.type === 'TRANSFER'
  const table = transfer ? 'transfers' : 'transactions'
  const row = transfer
    ? { from_book_id: e.from_book_id, to_book_id: e.to_book_id, amount: e.amount, notes: e.notes || null, transfer_date: toTimestamp(e.day) }
    : { book_id: e.book_id, amount: e.amount, transaction_type: e.type, category: e.category, notes: e.notes || null, transaction_date: toTimestamp(e.day) }
  check(e.id
    ? await db.from(table).update(row).eq('id', e.id)
    : await db.from(table).insert({ ...row, user_id: userId }))
}

export const deleteEntry = async (db, e) =>
  check(await db.from(e.kind === 'transfer' ? 'transfers' : 'transactions').delete().eq('id', e.id))

export async function saveBook(db, userId, book, books) {
  const row = { name: book.name.trim(), type: book.type, color: book.color, opening_balance: book.opening_balance }
  if (book.id) return check(await db.from('books').update(row).eq('id', book.id))
  const code = bookCode(row.name, books.map((b) => b.code))
  return check(await db.from('books').insert({ ...row, code, user_id: userId }))
}

export const archiveBook = async (db, id, archived) =>
  check(await db.from('books').update({ archived_at: archived ? new Date().toISOString() : null }).eq('id', id))
export const removeBook = async (db, id) => check(await db.from('books').delete().eq('id', id))
export const setDefaultBook = async (db, id) => check(await db.rpc('set_default_book', { p_book: id }))
export const reconcile = async (db, bookId, actual, day, apply) =>
  check(await db.rpc('reconcile_book', { p_book: bookId, p_actual: actual, p_date: day, p_apply: apply }))
export const undoReconciliation = async (db, id) => check(await db.from('reconciliations').delete().eq('id', id))

export const addCategory = async (db, userId, name, type, icon) =>
  check(await db.from('categories').insert({ user_id: userId, name: name.trim(), type, icon: icon || '🏷️', keywords: [name.trim().toLowerCase()] }))
export const removeCategory = async (db, id) => check(await db.from('categories').delete().eq('id', id))

export async function saveBudget(db, userId, category, amount) {
  if (amount > 0) return check(await db.from('budgets').upsert({ user_id: userId, category, amount }))
  return check(await db.from('budgets').delete().eq('user_id', userId).eq('category', category))
}

export async function loadSharing(db, userId) {
  const [given, received] = await Promise.all([
    db.from('shared_access').select('id, book_id, viewer_user_id, profiles!shared_access_viewer_user_id_fkey(username)').eq('owner_user_id', userId).then(check),
    db.from('shared_access').select('owner_user_id, profiles!shared_access_owner_user_id_fkey(username)').eq('viewer_user_id', userId).then(check),
  ])
  const owners = [...new Map(received.map((r) => [r.owner_user_id, r.profiles?.username || 'Unknown'])).entries()]
  const transactions = owners.length
    ? await fetchAll(() => db.from('transactions').select('*').in('user_id', owners.map(([id]) => id)).order('transaction_date', { ascending: false }).order('id'))
    : []
  return { given, owners: owners.map(([id, username]) => ({ id, username })), transactions }
}

export async function shareWith(db, userId, username, bookId) {
  const found = check(await db.from('profiles').select('id').eq('username', username.trim()).maybeSingle())
  if (!found) throw new Error('No user with that username.')
  if (found.id === userId) throw new Error('That is your own username.')
  const { error } = await db.from('shared_access').insert({ owner_user_id: userId, viewer_user_id: found.id, book_id: bookId || null })
  if (error) throw new Error(error.code === '23505' ? 'Already shared with this user.' : error.message)
}
export const revokeShare = async (db, id) => check(await db.from('shared_access').delete().eq('id', id))

export const telegramStatus = async (db, userId) =>
  check(await db.from('telegram_links').select('linked_at').eq('user_id', userId).maybeSingle())
export const telegramCode = async (db) => check(await db.rpc('create_telegram_code'))
export const telegramUnlink = async (db, userId) => check(await db.from('telegram_links').delete().eq('user_id', userId))
