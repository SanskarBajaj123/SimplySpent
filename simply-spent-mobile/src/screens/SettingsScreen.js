import { useCallback, useEffect, useState } from 'react'
import { Alert, AppState, Linking, Pressable, View } from 'react-native'
import { Screen, Card, Chips, Button, Field, T, useData, useTheme } from '../ui'
import { addCategory, removeCategory, saveBudget, telegramStatus, telegramCode, telegramUnlink } from '../lib/api'
import { supabase, telegramBotName } from '../supabaseClient'
import { X } from 'lucide-react-native'
import { CategoryIcon } from '../icons'

function Telegram() {
  const t = useTheme()
  const { user } = useData()
  const [link, setLink] = useState(undefined)
  const [code, setCode] = useState('')
  const load = useCallback(() => telegramStatus(supabase, user.id).then(setLink).catch((e) => Alert.alert(e.message)), [user.id])

  useEffect(() => {
    load()
    const sub = AppState.addEventListener('change', (state) => state === 'active' && load())
    return () => sub.remove()
  }, [load])
  const run = (work) => work().catch((e) => Alert.alert(e.message))

  return (
    <Card title="Telegram bot">
      <T muted>Add entries by sending a message like “250 food lunch @cash”.</T>
      {link ? (
        <>
          <T color={t.good}>Connected</T>
          <Button title="Disconnect" kind="danger" onPress={() => run(async () => { await telegramUnlink(supabase, user.id); setCode(''); await load() })} />
        </>
      ) : code ? (
        <>
          {telegramBotName ? <Button title="Open Telegram" onPress={() => Linking.openURL(`https://t.me/${telegramBotName}?start=${code}`)} /> : null}
          <T muted>Send this to the bot within 10 minutes:</T>
          <T selectable bold>/start {code}</T>
        </>
      ) : (
        <Button title="Connect Telegram" disabled={link === undefined} onPress={() => run(async () => setCode(await telegramCode(supabase)))} />
      )}
    </Card>
  )
}

function Budget({ category, budget }) {
  const { user, refresh } = useData()
  const [text, setText] = useState(budget ? String(Number(budget.amount)) : '')
  const save = async () => {
    const amount = Number(text || 0)
    if (!Number.isFinite(amount) || amount === Number(budget?.amount || 0)) return
    try {
      await saveBudget(supabase, user.id, category, amount)
      await refresh()
    } catch (e) {
      Alert.alert(e.message)
    }
  }
  return <Field placeholder="Budget" value={text} onChangeText={setText} onBlur={save} onSubmitEditing={save} keyboardType="decimal-pad" style={{ width: 100, paddingVertical: 6 }} />
}

export default function SettingsScreen() {
  const t = useTheme()
  const { user, categories, budgets, refresh, toggleTheme } = useData()
  const [type, setType] = useState('EXPENSE')
  const [name, setName] = useState('')

  const run = async (work) => {
    try {
      await work()
      await refresh()
    } catch (e) {
      Alert.alert(e.message)
    }
  }

  return (
    <Screen>
      <T muted>{user.email}</T>
      <Telegram />
      <Card title="Categories and monthly budgets">
        <Chips options={[['EXPENSE', 'Expense'], ['INCOME', 'Income']]} value={type} onChange={setType} />
        {categories.filter((c) => c.type === type).map((c) => (
          <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <CategoryIcon name={c.name} size={16} color={t.muted} />
            <T style={{ flex: 1 }}>{c.name}</T>
            {type === 'EXPENSE' ? <Budget category={c.name} budget={budgets.find((b) => b.category === c.name)} /> : null}
            <Pressable accessibilityLabel={`Remove ${c.name}`} hitSlop={10} onPress={() => Alert.alert(`Remove ${c.name}?`, 'Existing entries keep it.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => run(() => removeCategory(supabase, c.id)) }])}><X size={18} color={t.muted} /></Pressable>
          </View>
        ))}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}><Field placeholder="New category" value={name} onChangeText={setName} maxLength={40} /></View>
          <Button title="Add" kind="soft" disabled={!name.trim()} onPress={() => run(async () => { await addCategory(supabase, user.id, name, type); setName('') })} />
        </View>
      </Card>
      <Button title={t.dark ? 'Light mode' : 'Dark mode'} kind="soft" onPress={toggleTheme} />
      <Button title="Sign out" kind="danger" onPress={() => supabase.auth.signOut()} />
    </Screen>
  )
}
