import { useState } from 'react'
import { View } from 'react-native'
import { Screen, Card, Chips, Bar, T, COLORS, useData, useTheme } from '../ui'
import { money, shortMoney, monthLabel, dayLabel, PERIODS, periodRange, totals, byCategory, monthlySeries, balanceHistory, recurring, forecast, budgetProgress } from '../lib/core'

const Row = ({ left, right }) => (
  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
    <T style={{ flex: 1 }}>{left}</T>
    <T bold>{right}</T>
  </View>
)

// Vertical bars drawn with plain views; `series` is a list of [key, colour].
function Columns({ data, series }) {
  const t = useTheme()
  const max = Math.max(1, ...data.flatMap((d) => series.map(([key]) => Math.abs(d[key]))))
  return (
    <View>
      <T muted size={11}>Peak {shortMoney(max)}</T>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 130, gap: 4 }}>
        {data.map((d) => (
          <View key={d.month} style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 2 }}>
            {series.map(([key, color]) => <View key={key} style={{ width: `${70 / series.length}%`, height: Math.max(2, (Math.abs(d[key]) / max) * 125), backgroundColor: d[key] < 0 ? t.bad : color, borderRadius: 3 }} />)}
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {data.map((d) => <T key={d.month} muted size={9} style={{ flex: 1, textAlign: 'center' }}>{monthLabel(d.month).slice(0, 3)}</T>)}
      </View>
    </View>
  )
}

export default function AnalyticsScreen() {
  const t = useTheme()
  const data = useData()
  const { books, transactions, budgets } = data
  const [bookId, setBookId] = useState(null)
  const [period, setPeriod] = useState('month')
  const scoped = bookId ? transactions.filter((x) => x.book_id === bookId) : transactions
  const range = periodRange(period)
  const now = totals(scoped, range.from, range.to)
  const before = range.prevFrom ? totals(scoped, range.prevFrom, range.prevTo) : null
  const categories = byCategory(scoped, 'EXPENSE', range.from, range.to)
  const repeats = recurring(scoped)
  const ahead = forecast(scoped)
  const limits = budgetProgress(budgets, transactions)
  const change = (a, b) => (b ? `${a >= b ? '▲' : '▼'} ${Math.abs(((a - b) / Math.abs(b)) * 100).toFixed(0)}% vs before` : '')

  return (
    <Screen>
      <Chips options={[[null, 'All books'], ...books.map((b) => [b.id, b.name])]} value={bookId} onChange={setBookId} />
      <Chips options={PERIODS.map((p) => [p.value, p.label])} value={period} onChange={setPeriod} />

      <Card>
        <Row left="Money in" right={money(now.income)} />
        {before ? <T muted size={12}>{change(now.income, before.income)}</T> : null}
        <Row left="Money out" right={money(now.expense)} />
        {before ? <T muted size={12}>{change(now.expense, before.expense)}</T> : null}
        <Row left="Saved" right={money(now.net)} />
      </Card>

      <Card title="Where it went">
        {categories.length ? categories.map((c, i) => (
          <View key={c.category} style={{ gap: 4 }}>
            <Row left={`${c.category}  ${(c.share * 100).toFixed(0)}%`} right={money(c.amount)} />
            <Bar share={c.share} color={COLORS[i % COLORS.length]} />
          </View>
        )) : <T muted>No expenses in this period.</T>}
      </Card>

      <Card title="Money in and out, 6 months">
        <Columns data={monthlySeries(scoped, 6)} series={[['income', t.brand], ['expense', t.muted]]} />
      </Card>

      <Card title="Balance over 12 months">
        <Columns data={balanceHistory(data, bookId, 12)} series={[['balance', t.brand]]} />
      </Card>

      <Card title="Budgets this month">
        <T muted size={12}>At this pace: {money(ahead.projected)} spent by month end ({ahead.daysLeft} days left).</T>
        {limits.length ? limits.map((b) => (
          <View key={b.category} style={{ gap: 4 }}>
            <Row left={b.category} right={`${money(b.spent)} / ${money(b.limit)}`} />
            <Bar share={b.spent / b.limit} color={b.spent > b.limit ? t.bad : t.brand} />
          </View>
        )) : <T muted>Set budgets in Settings.</T>}
      </Card>

      <Card title="Recurring expenses">
        {repeats.length ? repeats.map((r) => (
          <View key={`${r.category}${r.notes}`}>
            <Row left={`${r.category}${r.notes ? ` · ${r.notes}` : ''}`} right={money(r.amount)} />
            <T muted size={12}>Next around {dayLabel(r.nextDay)}</T>
          </View>
        )) : <T muted>Nothing repeating yet.</T>}
      </Card>
    </Screen>
  )
}
