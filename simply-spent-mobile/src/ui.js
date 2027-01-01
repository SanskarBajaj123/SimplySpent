import { createContext, useContext } from 'react'
import { Modal, Pressable, ScrollView, RefreshControl, Text, TextInput, View, KeyboardAvoidingView, Platform } from 'react-native'
import { X } from 'lucide-react-native'
import { money, dayLabel } from './lib/core'
import { CategoryIcon, BookIcon } from './icons'

export const THEMES = {
  light: { dark: false, bg: '#f7f7f5', card: '#ffffff', soft: '#efefec', line: '#e4e4df', text: '#171716', muted: '#64645f', brand: '#0f6b4f', onBrand: '#ffffff', good: '#0f7a52', bad: '#b42318' },
  dark: { dark: true, bg: '#0f100f', card: '#171917', soft: '#222522', line: '#2a2e2a', text: '#ededea', muted: '#9a9e98', brand: '#3fbf8f', onBrand: '#06130e', good: '#4cc38a', bad: '#f97066' },
}
export const ThemeContext = createContext(THEMES.light)
export const useTheme = () => useContext(ThemeContext)
export const DataContext = createContext(null)
export const useData = () => useContext(DataContext)

export const COLORS = ['#2f7d62', '#3b6ea8', '#b7791f', '#a8503c', '#6d5a9e', '#4f8a8b', '#8a6d3b', '#7a7f78']
export const BOOK_TYPES = ['bank', 'cash', 'card', 'wallet']

export function T({ style, muted, bold, size = 14, color, ...props }) {
  const t = useTheme()
  return <Text style={[{ color: color || (muted ? t.muted : t.text), fontSize: size, fontWeight: bold ? '700' : '400' }, style]} {...props} />
}

export function Screen({ children }) {
  const t = useTheme()
  const { refresh, refreshing } = useData()
  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 110, gap: 14 }}
      keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.brand} />}>
      {children}
    </ScrollView>
  )
}

export function Card({ title, children, style }) {
  const t = useTheme()
  return (
    <View style={[{ backgroundColor: t.card, borderColor: t.line, borderWidth: 1, borderRadius: 14, padding: 16, gap: 10 }, style]}>
      {title ? <T bold size={16}>{title}</T> : null}
      {children}
    </View>
  )
}

export function Button({ title, onPress, kind = 'primary', disabled, style }) {
  const t = useTheme()
  const background = kind === 'primary' ? t.brand : t.soft
  const color = kind === 'primary' ? t.onBrand : kind === 'danger' ? t.bad : t.text
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled}
      style={({ pressed }) => [{ backgroundColor: background, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 12, alignItems: 'center', opacity: disabled ? 0.5 : pressed ? 0.8 : 1 }, style]}>
      <Text style={{ color, fontWeight: '700' }}>{title}</Text>
    </Pressable>
  )
}

export function Chip({ title, icon, on, onPress }) {
  const t = useTheme()
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 10, borderWidth: 1, borderColor: on ? t.text : t.line, backgroundColor: on ? t.text : t.card, paddingHorizontal: 12, paddingVertical: 8 }}>
      {icon?.(on ? t.bg : t.muted)}
      <Text style={{ color: on ? t.bg : t.muted, fontWeight: '600' }}>{title}</Text>
    </Pressable>
  )
}

export function Chips({ options, value, onChange, wrap }) {
  const chips = options.map(([v, label, icon]) => <Chip key={String(v)} title={label} icon={icon} on={Array.isArray(value) ? value.includes(v) : value === v} onPress={() => onChange(v)} />)
  if (wrap) return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{chips}</View>
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8 }}>{chips}</ScrollView>
}

export function Field({ label, style, ...props }) {
  const t = useTheme()
  return (
    <View style={{ gap: 6 }}>
      {label ? <T muted size={12}>{label}</T> : null}
      <TextInput placeholderTextColor={t.muted} style={[{ borderWidth: 1, borderColor: t.line, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, color: t.text, backgroundColor: t.card }, style]} {...props} />
    </View>
  )
}

export function Sheet({ title, onClose, children }) {
  const t = useTheme()
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" />
        <View style={{ maxHeight: '92%', backgroundColor: t.card, borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16 }}>
            <T bold size={18}>{title}</T>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={10}><X size={20} color={t.muted} /></Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingTop: 0, paddingBottom: 36, gap: 14 }}>{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

export function Bar({ share, color, height = 8 }) {
  const t = useTheme()
  return (
    <View style={{ height, borderRadius: height, backgroundColor: t.soft, overflow: 'hidden' }}>
      <View style={{ height, width: `${Math.max(0, Math.min(1, share)) * 100}%`, backgroundColor: color || t.brand }} />
    </View>
  )
}

export function Amount({ entry }) {
  const t = useTheme()
  const sign = entry.type === 'INCOME' ? '+' : entry.type === 'EXPENSE' ? '−' : ''
  return <T bold color={entry.type === 'INCOME' ? t.good : entry.type === 'TRANSFER' ? t.muted : t.text}>{sign}{money(entry.amount)}</T>
}

export function EntryRow({ entry, onPress }) {
  const t = useTheme()
  const { books } = useData()
  const name = (id) => books.find((b) => b.id === id)?.name || '—'
  const transfer = entry.kind === 'transfer'
  return (
    <Pressable onPress={onPress && (() => onPress(entry))} disabled={!onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, backgroundColor: t.card, borderWidth: 1, borderColor: t.line }}>
      <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: t.soft, alignItems: 'center', justifyContent: 'center' }}><CategoryIcon name={entry.category} transfer={transfer} color={t.muted} /></View>
      <View style={{ flex: 1 }}>
        <T bold numberOfLines={1}>{transfer ? `${name(entry.from_book_id)} → ${name(entry.to_book_id)}` : entry.category}</T>
        <T muted size={12} numberOfLines={1}>{[dayLabel(entry.day), transfer ? 'Transfer' : entry.owner || name(entry.book_id), entry.notes].filter(Boolean).join(' · ')}</T>
      </View>
      <Amount entry={entry} />
    </Pressable>
  )
}
