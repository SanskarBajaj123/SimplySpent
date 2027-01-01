import { useState } from 'react'
import { FlatList, View } from 'react-native'
import { Chips, Field, EntryRow, T, useData, useTheme } from '../ui'
import { entries, periodRange, PERIODS } from '../lib/core'

export default function ActivityScreen() {
  const t = useTheme()
  const { books, transactions, transfers, openEntry, refresh, refreshing } = useData()
  const [bookId, setBookId] = useState(null)
  const [period, setPeriod] = useState('all')
  const [search, setSearch] = useState('')
  const { from, to } = periodRange(period)
  const q = search.trim().toLowerCase()
  const name = (id) => books.find((b) => b.id === id)?.name || ''
  const list = entries(transactions, transfers, bookId).filter((e) => e.day >= from && e.day <= to &&
    (!q || `${e.category || 'transfer'} ${e.notes} ${e.amount} ${name(e.book_id || e.from_book_id)} ${name(e.to_book_id)}`.toLowerCase().includes(q)))

  return (
    <FlatList
      style={{ backgroundColor: t.bg }}
      contentContainerStyle={{ padding: 16, paddingBottom: 110, gap: 8 }}
      data={list}
      keyExtractor={(e) => e.key}
      refreshing={refreshing}
      onRefresh={refresh}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={
        <View style={{ gap: 10 }}>
          <Field placeholder="Search" value={search} onChangeText={setSearch} />
          <Chips options={[[null, 'All books'], ...books.map((b) => [b.id, b.name])]} value={bookId} onChange={setBookId} />
          <Chips options={PERIODS.map((p) => [p.value, p.label])} value={period} onChange={setPeriod} />
          <T muted size={12}>{list.length} {list.length === 1 ? 'entry' : 'entries'}</T>
        </View>
      }
      ListEmptyComponent={<T muted>No entries match.</T>}
      renderItem={({ item }) => <EntryRow entry={item} onPress={openEntry} />}
    />
  )
}
