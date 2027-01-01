import { useState } from 'react'
import { Alert, Pressable } from 'react-native'
import * as Print from 'expo-print'
import * as Sharing from 'expo-sharing'
import { File, Paths } from 'expo-file-system'
import { Screen, Card, Chips, Button, Field, T, useData, useTheme } from '../ui'
import { BookIcon } from '../icons'
import { money, today, addMonths, isDay, periodRange } from '../lib/core'
import { buildReport, monthRange, REPORT_STYLES } from '../lib/report'
import { reportHtml } from '../lib/reportHtml'

export default function ReportsScreen() {
  const t = useTheme()
  const data = useData()
  const [mode, setMode] = useState('month')
  const [month, setMonth] = useState(today().slice(0, 7))
  const [custom, setCustom] = useState({ from: addMonths(today(), -1), to: today() })
  const [picked, setPicked] = useState(() => data.books.filter((b) => !b.archived_at).map((b) => b.id))
  const [style, setStyle] = useState('detailed')
  const [busy, setBusy] = useState(false)

  const range = mode === 'month' ? (isDay(`${month}-01`) ? monthRange(month) : null)
    : mode === 'custom' ? (isDay(custom.from) && isDay(custom.to) && custom.from <= custom.to ? custom : null)
      : periodRange(mode)
  const report = range && picked.length ? buildReport(data, { bookIds: picked, from: range.from, to: range.to }) : null

  const create = async () => {
    setBusy(true)
    try {
      let { uri } = await Print.printToFileAsync({ html: reportHtml(report, style) })
      try {
        const target = new File(Paths.cache, `SimplySpent-${style}-${report.from}-to-${report.to}.pdf`)
        if (target.exists) target.delete()
        const file = new File(uri)
        await file.move(target)
        uri = target.uri
      } catch {
        // Keep the generated name if renaming is not possible.
      }
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' })
    } catch (e) {
      Alert.alert('Could not create the PDF', e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen>
      <Card title="1. Period">
        <Chips wrap options={[['month', 'A month'], ['custom', 'Date range'], ['year', 'This year'], ['all', 'All time']]} value={mode} onChange={setMode} />
        {mode === 'month' ? <Field label="Month (YYYY-MM)" value={month} onChangeText={setMonth} maxLength={7} keyboardType="numbers-and-punctuation" /> : null}
        {mode === 'custom' ? (
          <>
            <Field label="From (YYYY-MM-DD)" value={custom.from} onChangeText={(from) => setCustom({ ...custom, from })} maxLength={10} keyboardType="numbers-and-punctuation" />
            <Field label="To (YYYY-MM-DD)" value={custom.to} onChangeText={(to) => setCustom({ ...custom, to })} maxLength={10} keyboardType="numbers-and-punctuation" />
          </>
        ) : null}
      </Card>
      <Card title="2. Books">
        <Chips wrap options={data.books.map((b) => [b.id, b.name, (color) => <BookIcon type={b.type} color={color} />])} value={picked}
          onChange={(id) => setPicked((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]))} />
      </Card>
      <Card title="3. Style">
        {REPORT_STYLES.map((s) => (
          <Pressable key={s.value} onPress={() => setStyle(s.value)} style={{ borderWidth: 1, borderRadius: 14, padding: 12, borderColor: style === s.value ? t.brand : t.line, backgroundColor: style === s.value ? t.soft : 'transparent' }}>
            <T bold>{s.title}</T>
            <T muted size={12}>{s.text}</T>
          </Pressable>
        ))}
      </Card>
      {report
        ? <T muted>{report.entries.length} {report.entries.length === 1 ? 'entry' : 'entries'} · in {money(report.totals.income)} · out {money(report.totals.expense)} · closing {money(report.closing)}</T>
        : <T color={t.bad}>{picked.length ? 'Enter a valid period.' : 'Pick at least one book.'}</T>}
      <Button title={busy ? 'Preparing…' : 'Create and share PDF'} onPress={create} disabled={!report || busy} />
    </Screen>
  )
}
