import { useState } from 'react'
import { Alert, Pressable, View } from 'react-native'
import { Sheet, T, Button, Chips, Field, useData, useTheme } from './ui'
import { CategoryIcon, BookIcon } from './icons'
import { saveEntry, deleteEntry } from './lib/api'
import { today, addDays, isDay } from './lib/core'
import { supabase } from './supabaseClient'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫']

export default function EntrySheet({ entry, bookId, onClose }) {
  const t = useTheme()
  const { user, books, categories, refresh } = useData()
  const saved = Boolean(entry?.id)
  const active = books.filter((b) => !b.archived_at || [entry?.book_id, entry?.from_book_id, entry?.to_book_id].includes(b.id))
  const first = bookId || active.find((b) => b.is_default)?.id || active[0]?.id
  const [form, setForm] = useState(() => ({
    id: entry?.id,
    type: entry?.type || 'EXPENSE',
    amount: entry?.amount ? String(entry.amount) : '',
    category: entry?.category || '',
    notes: entry?.notes || '',
    day: entry?.day || today(),
    book_id: entry?.book_id || first,
    from_book_id: entry?.from_book_id || first,
    to_book_id: entry?.to_book_id || active.find((b) => b.id !== first)?.id,
  }))
  const [busy, setBusy] = useState(false)
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const transfer = form.type === 'TRANSFER'
  const bookOptions = active.map((b) => [b.id, b.name, (color) => <BookIcon type={b.type} color={color} />])
  const categoryOptions = categories.filter((c) => c.type === form.type).map((c) => [c.name, c.name, (color) => <CategoryIcon name={c.name} size={15} color={color} />])
  if (entry?.category && entry.type === form.type && !categoryOptions.some(([n]) => n === entry.category)) categoryOptions.push([entry.category, entry.category])

  const press = (key) => {
    const next = key === '⌫' ? form.amount.slice(0, -1) : form.amount + key
    if (/^\d{0,10}(\.\d{0,2})?$/.test(next)) set({ amount: next })
  }

  const run = async (work) => {
    setBusy(true)
    try {
      await work()
      await refresh()
      onClose()
    } catch (e) {
      Alert.alert('Could not save', e.message)
      setBusy(false)
    }
  }

  const submit = () => {
    const amount = Math.round(Number(form.amount) * 100) / 100
    if (!(amount > 0)) return Alert.alert('Enter an amount above 0.')
    if (!transfer && !form.category) return Alert.alert('Pick a category.')
    if (transfer && (!form.to_book_id || form.from_book_id === form.to_book_id)) return Alert.alert('Pick two different books.')
    if (!isDay(form.day)) return Alert.alert('Enter the date as YYYY-MM-DD.')
    return run(() => saveEntry(supabase, user.id, { ...form, amount }))
  }

  const remove = () => Alert.alert('Delete entry?', 'This cannot be undone.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: () => run(() => deleteEntry(supabase, entry)) },
  ])

  const types = [['EXPENSE', 'Expense'], ['INCOME', 'Income'], ['TRANSFER', 'Transfer']]
    .filter(([v]) => !saved || (v === 'TRANSFER') === (entry.type === 'TRANSFER'))

  return (
    <Sheet title={saved ? 'Edit entry' : 'Add entry'} onClose={onClose}>
      <Chips options={types} value={form.type} onChange={(type) => set({ type, category: '' })} />
      <T bold size={40} style={{ textAlign: 'center' }} color={form.amount ? t.text : t.muted}>₹{form.amount || '0'}</T>
      {transfer ? (
        <>
          <T muted size={12}>From</T>
          <Chips options={bookOptions} value={form.from_book_id} onChange={(v) => set({ from_book_id: v })} />
          <T muted size={12}>To</T>
          <Chips options={bookOptions} value={form.to_book_id} onChange={(v) => set({ to_book_id: v })} />
        </>
      ) : (
        <>
          <Chips options={bookOptions} value={form.book_id} onChange={(v) => set({ book_id: v })} />
          <Chips wrap options={categoryOptions} value={form.category} onChange={(v) => set({ category: v })} />
        </>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {KEYS.map((key) => (
          <Pressable key={key} accessibilityRole="button" accessibilityLabel={key === '⌫' ? 'Delete digit' : key} onPress={() => press(key)}
            style={({ pressed }) => ({ width: '33.33%', paddingVertical: 14, alignItems: 'center', borderRadius: 14, backgroundColor: pressed ? t.soft : 'transparent' })}>
            <T bold size={24}>{key}</T>
          </Pressable>
        ))}
      </View>
      <Chips options={[[today(), 'Today'], [addDays(today(), -1), 'Yesterday']]} value={form.day} onChange={(day) => set({ day })} />
      <Field label="Date (YYYY-MM-DD)" value={form.day} onChangeText={(day) => set({ day })} maxLength={10} keyboardType="numbers-and-punctuation" />
      <Field placeholder="Note (optional)" value={form.notes} onChangeText={(notes) => set({ notes })} maxLength={200} />
      <Button title={busy ? 'Saving…' : 'Save'} onPress={submit} disabled={busy} />
      {saved ? <Button title="Delete" kind="danger" onPress={remove} disabled={busy} /> : null}
    </Sheet>
  )
}
