import { useCallback, useEffect, useState } from 'react'
import { View } from 'react-native'
import { Screen, Card, Chips, Button, Field, EntryRow, T, useData, useTheme } from '../ui'
import { loadSharing, shareWith, revokeShare } from '../lib/api'
import { entries, totals, money } from '../lib/core'
import { supabase } from '../supabaseClient'

export default function SharedScreen() {
  const t = useTheme()
  const { user, books } = useData()
  const [sharing, setSharing] = useState(null)
  const [username, setUsername] = useState('')
  const [bookId, setBookId] = useState(null)
  const [message, setMessage] = useState('')
  const [owner, setOwner] = useState(null)

  const load = useCallback(() => loadSharing(supabase, user.id).then(setSharing).catch((e) => setMessage(e.message)), [user.id])
  useEffect(() => { load() }, [load])

  const act = async (work, done) => {
    try {
      await work()
      setMessage(done)
      await load()
    } catch (e) {
      setMessage(e.message)
    }
  }

  if (!sharing) return <Screen><T muted>{message || 'Loading…'}</T></Screen>
  const selected = owner || sharing.owners[0]?.id
  const theirs = sharing.transactions.filter((x) => x.user_id === selected)
  const name = sharing.owners.find((o) => o.id === selected)?.username
  const sum = totals(theirs)

  return (
    <Screen>
      <Card title="Share your entries (read only)">
        <Field placeholder="Their username" value={username} onChangeText={setUsername} autoCapitalize="none" />
        <Chips options={[[null, 'All books'], ...books.map((b) => [b.id, `Only ${b.name}`])]} value={bookId} onChange={setBookId} />
        <Button title="Share" disabled={!username.trim()} onPress={() => act(async () => { await shareWith(supabase, user.id, username, bookId); setUsername('') }, 'Shared.')} />
        {message ? <T muted>{message}</T> : null}
        {sharing.given.map((s) => (
          <View key={s.id} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T>{s.profiles?.username} · {s.book_id ? books.find((b) => b.id === s.book_id)?.name : 'All books'}</T>
            <T color={t.bad} onPress={() => act(() => revokeShare(supabase, s.id), 'Access removed.')}>Remove</T>
          </View>
        ))}
      </Card>
      <T bold size={16}>Shared with you</T>
      {sharing.owners.length ? (
        <>
          <Chips options={sharing.owners.map((o) => [o.id, o.username])} value={selected} onChange={setOwner} />
          <T muted>In {money(sum.income)} · out {money(sum.expense)}</T>
          {entries(theirs, []).slice(0, 100).map((e) => <EntryRow key={e.key} entry={{ ...e, owner: name }} />)}
        </>
      ) : <T muted>Nothing shared with you yet.</T>}
    </Screen>
  )
}
