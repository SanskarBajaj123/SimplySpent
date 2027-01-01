import { useState } from 'react'
import { Alert, Pressable, View } from 'react-native'
import { Screen, Card, Chips, Button, Field, Sheet, T, COLORS, BOOK_TYPES, useData, useTheme } from '../ui'
import { BookIcon } from '../icons'
import { money, today, dayLabel, isDay } from '../lib/core'
import { saveBook, archiveBook, removeBook, setDefaultBook, reconcile, undoReconciliation } from '../lib/api'
import { supabase } from '../supabaseClient'

function useAction() {
  const { refresh } = useData()
  const [busy, setBusy] = useState(false)
  const run = async (work, done) => {
    setBusy(true)
    try {
      await work()
      await refresh()
      done?.()
    } catch (e) {
      Alert.alert('Something went wrong', e.message)
    } finally {
      setBusy(false)
    }
  }
  return [busy, run]
}

function BookSheet({ book, onClose }) {
  const t = useTheme()
  const { user, books, transfers } = useData()
  const [form, setForm] = useState({ id: book?.id, name: book?.name || '', type: book?.type || 'bank', color: book?.color || COLORS[books.length % COLORS.length], opening: book ? String(book.opening_balance) : '' })
  const [busy, run] = useAction()
  const used = book && (Number(book.entry_count) > 0 || transfers.some((x) => x.from_book_id === book.id || x.to_book_id === book.id))

  const save = () => {
    const opening = Number(form.opening || 0)
    if (!form.name.trim() || !Number.isFinite(opening)) return Alert.alert('Enter a name and a valid opening balance.')
    return run(() => saveBook(supabase, user.id, { ...form, opening_balance: opening }, books), onClose)
  }

  return (
    <Sheet title={book ? 'Edit book' : 'New book'} onClose={onClose}>
      <Field label="Name" placeholder="SBI, HDFC, Cash…" value={form.name} onChangeText={(name) => setForm({ ...form, name })} maxLength={40} />
      <Chips wrap options={BOOK_TYPES.map((v) => [v, v, (color) => <BookIcon type={v} color={color} />])} value={form.type} onChange={(type) => setForm({ ...form, type })} />
      <Field label="Opening balance (before your first entry)" placeholder="0" value={form.opening} onChangeText={(opening) => setForm({ ...form, opening })} keyboardType="numbers-and-punctuation" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {COLORS.map((c) => <Pressable key={c} accessibilityLabel={`Colour ${c}`} onPress={() => setForm({ ...form, color: c })} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c, borderWidth: form.color === c ? 3 : 0, borderColor: t.text }} />)}
      </View>
      <Button title="Save" onPress={save} disabled={busy} />
      {book && !book.is_default ? (
        <>
          <Button title="Make default" kind="soft" disabled={busy} onPress={() => run(() => setDefaultBook(supabase, book.id), onClose)} />
          <Button title={book.archived_at ? 'Restore' : 'Archive'} kind="soft" disabled={busy} onPress={() => run(() => archiveBook(supabase, book.id, !book.archived_at), onClose)} />
          {!used ? <Button title="Delete" kind="danger" disabled={busy} onPress={() => Alert.alert(`Delete ${book.name}?`, '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => run(() => removeBook(supabase, book.id), onClose) }])} /> : null}
        </>
      ) : null}
    </Sheet>
  )
}

function ReconcileSheet({ book, onClose }) {
  const t = useTheme()
  const { reconciliations, transactions, transfers } = useData()
  const [actual, setActual] = useState('')
  const [day, setDay] = useState(today())
  const [busy, run] = useAction()
  const history = reconciliations.filter((r) => r.book_id === book.id).sort((a, b) => b.id - a.id)

  // Same sum as the database's book_balances(), so the preview matches what is saved.
  const upto = (d) => String(d).slice(0, 10) <= day
  let computed = Number(book.opening_balance)
  for (const x of transactions) if (x.book_id === book.id && upto(x.transaction_date)) computed += (x.transaction_type === 'INCOME' ? 1 : -1) * Number(x.amount)
  for (const x of transfers) if (upto(x.transfer_date)) computed += (x.to_book_id === book.id ? 1 : x.from_book_id === book.id ? -1 : 0) * Number(x.amount)
  for (const r of history) if (upto(r.statement_date)) computed += Number(r.adjustment)
  const difference = actual === '' ? null : Math.round((Number(actual) - computed) * 100) / 100

  const save = (apply) => {
    if (!Number.isFinite(difference) || !isDay(day)) return Alert.alert('Enter the balance and date from your statement.')
    return run(() => reconcile(supabase, book.id, Number(actual), day, apply), () => setActual(''))
  }

  return (
    <Sheet title={`Reconcile ${book.name}`} onClose={onClose}>
      <Field label="Real balance from your bank" value={actual} onChangeText={setActual} keyboardType="numbers-and-punctuation" />
      <Field label="On date (YYYY-MM-DD)" value={day} onChangeText={setDay} maxLength={10} keyboardType="numbers-and-punctuation" />
      <T>SimplySpent has {money(computed)}</T>
      {Number.isFinite(difference) ? <T color={difference === 0 ? t.good : t.bad}>{difference === 0 ? 'It matches.' : `Difference ${money(difference, { sign: true })}`}</T> : null}
      <Button title="Record and adjust" onPress={() => save(true)} disabled={busy || !difference} />
      <Button title="Record only" kind="soft" onPress={() => save(false)} disabled={busy} />
      {history.map((r) => (
        <View key={r.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View>
            <T>{dayLabel(r.statement_date)} · {money(r.actual_balance)}</T>
            <T muted size={12}>{Number(r.adjustment) ? `Adjusted ${money(r.adjustment, { sign: true })}` : 'Recorded'}</T>
          </View>
          <T color={t.bad} onPress={() => run(() => undoReconciliation(supabase, r.id))}>Remove</T>
        </View>
      ))}
    </Sheet>
  )
}

export default function BooksScreen({ navigation }) {
  const t = useTheme()
  const { books } = useData()
  const [editing, setEditing] = useState(undefined)
  const [checking, setChecking] = useState(null)
  const live = books.find((b) => b.id === checking)

  return (
    <Screen>
      <Button title="+ New book" onPress={() => setEditing(null)} />
      {books.map((b) => (
        <Card key={b.id} style={{ borderTopColor: b.color, borderTopWidth: 4, opacity: b.archived_at ? 0.6 : 1 }}>
          <T bold>{b.name}{b.is_default ? '  · default' : b.archived_at ? '  · archived' : ''}</T>
          <T bold size={24} color={b.balance < 0 ? t.bad : t.text}>{money(b.balance)}</T>
          <T muted size={12}>{b.entry_count} {b.entry_count === 1 ? 'entry' : 'entries'} · Telegram @{b.code}</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title="Reconcile" kind="soft" onPress={() => setChecking(b.id)} />
            <Button title="Edit" kind="soft" onPress={() => setEditing(b)} />
          </View>
        </Card>
      ))}
      {editing !== undefined ? <BookSheet book={editing} onClose={() => setEditing(undefined)} /> : null}
      {live ? <ReconcileSheet book={live} onClose={() => setChecking(null)} /> : null}
    </Screen>
  )
}
