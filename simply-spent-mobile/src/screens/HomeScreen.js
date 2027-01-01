import { useState } from 'react'
import { Alert, Pressable, ScrollView, View } from 'react-native'
import { Screen, Card, Button, Field, EntryRow, T, useData, useTheme } from '../ui'
import { BookIcon } from '../icons'
import { money, totals, periodRange, entries, forecast, budgetProgress, today } from '../lib/core'
import { parseEntry } from '../lib/parser'
import { saveEntry } from '../lib/api'
import { supabase } from '../supabaseClient'

function QuickAdd() {
  const { user, books, categories, refresh, openEntry } = useData()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    if (!text.trim() || busy) return
    const entry = parseEntry(text, { books, categories, today: today() })
    if (entry.error) return Alert.alert(entry.error)
    if (entry.type !== 'TRANSFER' && !entry.category) {
      setText('')
      return openEntry({ ...entry, category: '' })
    }
    setBusy(true)
    try {
      await saveEntry(supabase, user.id, entry)
      await refresh()
      setText('')
    } catch (e) {
      Alert.alert('Could not save', e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <View style={{ flex: 1 }}><Field placeholder="Quick add: 250 lunch @cash" value={text} onChangeText={setText} onSubmitEditing={submit} autoCapitalize="none" returnKeyType="done" /></View>
      <Button title="Add" onPress={submit} disabled={!text.trim() || busy} />
    </View>
  )
}

export default function HomeScreen({ navigation }) {
  const t = useTheme()
  const { books, transactions, transfers, budgets, openEntry } = useData()
  const [bookId, setBookId] = useState(null)
  const scoped = bookId ? transactions.filter((x) => x.book_id === bookId) : transactions
  const { from, to } = periodRange('month')
  const month = totals(scoped, from, to)
  const total = books.filter((b) => !bookId || b.id === bookId).reduce((s, b) => s + Number(b.balance), 0)
  const recent = entries(transactions, transfers, bookId).slice(0, 10)
  const tight = budgetProgress(budgets, transactions).filter((b) => b.spent >= b.limit * 0.8)

  return (
    <Screen>
      <QuickAdd />
      <Card style={{ gap: 16 }}>
        <View>
          <T muted>{bookId ? books.find((b) => b.id === bookId)?.name : 'Total across all books'}</T>
          <T bold size={34} color={total < 0 ? t.bad : t.text}>{money(total)}</T>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderColor: t.line, paddingTop: 12 }}>
          {[['In this month', month.income], ['Out this month', month.expense], ['Forecast', forecast(scoped).projected]].map(([label, value]) => (
            <View key={label}><T size={12} muted>{label}</T><T bold>{money(value)}</T></View>
          ))}
        </View>
      </Card>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {books.filter((b) => !b.archived_at).map((b) => (
          <Pressable key={b.id} onPress={() => setBookId(bookId === b.id ? null : b.id)}>
            <Card style={{ minWidth: 140, borderColor: bookId === b.id ? t.brand : t.line }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><BookIcon type={b.type} color={t.muted} /><T muted>{b.name}</T></View>
              <T bold size={20} color={b.balance < 0 ? t.bad : t.text}>{money(b.balance)}</T>
            </Card>
          </Pressable>
        ))}
      </ScrollView>

      {tight.length ? <Card><T color={t.bad}>{tight.map((b) => `${b.category}: ${money(b.spent)} of ${money(b.limit)}`).join('\n')}</T></Card> : null}

      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T bold size={16}>Recent</T>
        <T color={t.brand} onPress={() => navigation.navigate('Activity')}>See all</T>
      </View>
      {recent.length ? recent.map((e) => <EntryRow key={e.key} entry={e} onPress={openEntry} />) : <Card><T muted>Nothing here yet. Tap + to add your first entry.</T></Card>}
    </Screen>
  )
}
