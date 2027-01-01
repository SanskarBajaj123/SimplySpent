import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handleUpdate } from '../api/_lib/bot.js'

// Records every query so the tests can prove each one is scoped to one user or chat.
function fakeDb(tables) {
  const log = []
  let nextId = 100
  const from = (table) => {
    const q = { table, filters: {}, op: 'select', single: false }
    log.push(q)
    const api = {
      select: () => api, order: () => api, limit: () => api, range: () => api, gt: () => api, gte: () => api,
      eq: (k, v) => ((q.filters[k] = v), api),
      single: () => ((q.single = true), api), maybeSingle: () => ((q.single = true), api),
      insert: (row) => ((q.op = 'insert'), (q.row = row), api),
      update: (row) => ((q.op = 'update'), (q.row = row), api),
      upsert: (row) => ((q.op = 'upsert'), (q.row = row), api),
      delete: () => ((q.op = 'delete'), api),
      then: (ok, bad) => {
        const rows = tables[table] || (tables[table] = [])
        const match = rows.filter((r) => Object.entries(q.filters).every(([k, v]) => r[k] === v))
        let data = match
        let error = null
        if (q.op === 'insert') {
          if (table === 'telegram_updates' && rows.some((r) => r.update_id === q.row.update_id)) error = { code: '23505', message: 'dup' }
          else rows.push((data = { id: nextId++, ...q.row }))
          data = [data]
        } else if (q.op === 'upsert') rows.push(q.row)
        else if (q.op === 'update') match.forEach((r) => Object.assign(r, q.row))
        else if (q.op === 'delete') tables[table] = rows.filter((r) => !match.includes(r))
        return Promise.resolve({ data: q.single ? data[0] || null : data, error }).then(ok, bad)
      },
    }
    return api
  }
  return { tables, log, from, rpc: async () => ({ data: [{ id: 'a', name: 'SBI', balance: 750 }], error: null }) }
}

const setup = () => {
  const db = fakeDb({
    telegram_links: [{ user_id: 'me', chat_id: 7 }],
    books: [{ id: 'a', user_id: 'me', name: 'SBI', code: 'sbi', is_default: true }],
    categories: [{ id: 1, user_id: 'me', name: 'Food & Dining', type: 'EXPENSE', icon: 'F', keywords: ['food'] }],
    transactions: [{ id: 5, user_id: 'someone-else', amount: 99 }],
  })
  const sent = []
  let update = 0
  const telegram = async (method, payload) => sent.push({ method, ...payload })
  const say = (text, chat = 7) => handleUpdate({ update_id: ++update, message: { text, chat: { id: chat, type: 'private' } } }, { db, telegram })
  const press = (data) => handleUpdate({ update_id: ++update, callback_query: { id: 'c', data, message: { message_id: 1, chat: { id: 7, type: 'private' } } } }, { db, telegram })
  return { db, sent, say, press, telegram }
}

test('saves an entry for the linked user and offers undo', async () => {
  const { db, sent, say } = setup()
  await say('250 food')
  const row = db.tables.transactions.at(-1)
  assert.equal(row.user_id, 'me')
  assert.equal(row.source, 'telegram')
  assert.match(sent.at(-1).text, /₹250/)
  assert.equal(sent.at(-1).reply_markup.inline_keyboard[0][0].callback_data, `u:t:${row.id}`)
})

test('asks for an unknown category and remembers the word', async () => {
  const { db, sent, say, press } = setup()
  await say('80 samosa')
  const data = sent.at(-1).reply_markup.inline_keyboard[0][0].callback_data
  await press(data)
  assert.equal(db.tables.transactions.at(-1).category, 'Food & Dining')
  assert.ok(db.tables.categories[0].keywords.includes('samosa'))
})

test('unlinked chats cannot read or write', async () => {
  const { db, sent, say } = setup()
  await say('250 food', 999)
  assert.match(sent.at(-1).text, /not connected/)
  assert.equal(db.tables.transactions.length, 1)
})

test("cannot undo another user's entry, and every data query is scoped", async () => {
  const { db, press, say } = setup()
  await press('u:t:5')
  assert.equal(db.tables.transactions.length, 1)
  await say('/month')
  await say('/undo')
  for (const q of db.log) {
    if (['transactions', 'transfers', 'books', 'categories'].includes(q.table)) {
      assert.equal(q.op === 'insert' ? q.row.user_id : q.filters.user_id, 'me', `${q.op} ${q.table}`)
    }
  }
})

test('a repeated update is ignored', async () => {
  const { db, telegram } = setup()
  const update = { update_id: 1, message: { text: '250 food', chat: { id: 7, type: 'private' } } }
  await handleUpdate(update, { db, telegram })
  await handleUpdate(update, { db, telegram })
  assert.equal(db.tables.transactions.length, 2)
})
