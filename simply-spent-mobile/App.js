import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, AppState, Pressable, View, useColorScheme } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { NavigationContainer, DefaultTheme, DarkTheme } from '@react-navigation/native'
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { Ionicons } from '@expo/vector-icons'
import { supabase } from './src/supabaseClient'
import { loadData } from './src/lib/api'
import { DataContext, ThemeContext, THEMES, Button, T } from './src/ui'
import EntrySheet from './src/EntrySheet'
import AuthScreen from './src/screens/AuthScreen'
import HomeScreen from './src/screens/HomeScreen'
import ActivityScreen from './src/screens/ActivityScreen'
import AnalyticsScreen from './src/screens/AnalyticsScreen'
import ReportsScreen from './src/screens/ReportsScreen'
import BooksScreen from './src/screens/BooksScreen'
import SharedScreen from './src/screens/SharedScreen'
import SettingsScreen from './src/screens/SettingsScreen'

const Tab = createBottomTabNavigator()
const TABS = [['Home', HomeScreen, 'home'], ['Activity', ActivityScreen, 'receipt'], ['Analytics', AnalyticsScreen, 'pie-chart'], ['Reports', ReportsScreen, 'document-text'], ['Books', BooksScreen, 'wallet']]
// Reached from the header, so they have no tab of their own.
const MORE = [['Shared', SharedScreen, 'people'], ['Settings', SettingsScreen, 'settings']]

const Center = ({ theme, children }) => <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12, backgroundColor: theme.bg }}>{children}</View>

function Main({ user, theme, toggleTheme }) {
  const insets = useSafeAreaInsets()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [editor, setEditor] = useState(null)

  const refresh = useCallback(async () => {
    setRefreshing(true)
    try {
      setData(await loadData(supabase, user.id))
      setError('')
    } catch (e) {
      setError(e.message)
    } finally {
      setRefreshing(false)
    }
  }, [user.id])

  useEffect(() => {
    refresh()
    // Pick up entries added from the web or Telegram.
    const sub = AppState.addEventListener('change', (state) => state === 'active' && refresh())
    return () => sub.remove()
  }, [refresh])

  if (!data) {
    return (
      <Center theme={theme}>
        {error ? <><T color={theme.bad}>Could not load your data: {error}</T><Button title="Try again" onPress={refresh} /></> : <ActivityIndicator size="large" color={theme.brand} />}
      </Center>
    )
  }

  const value = { ...data, user, refresh, refreshing, toggleTheme, openEntry: (entry, bookId) => setEditor({ entry, bookId }) }
  const base = theme.dark ? DarkTheme : DefaultTheme

  return (
    <DataContext.Provider value={value}>
      <NavigationContainer theme={{ ...base, colors: { ...base.colors, primary: theme.brand, background: theme.bg, card: theme.card, text: theme.text, border: theme.line } }}>
        <Tab.Navigator screenOptions={({ navigation }) => ({
          headerRight: () => (
            <View style={{ flexDirection: 'row', gap: 16, marginRight: 16 }}>
              {MORE.map(([name, , icon]) => (
                <Pressable key={name} accessibilityLabel={name} onPress={() => navigation.navigate(name)}><Ionicons name={`${icon}-outline`} size={22} color={theme.text} /></Pressable>
              ))}
            </View>
          ),
        })}>
          {TABS.map(([name, component, icon]) => (
            <Tab.Screen key={name} name={name} component={component}
              options={{ tabBarIcon: ({ focused, color, size }) => <Ionicons name={focused ? icon : `${icon}-outline`} size={size} color={color} /> }} />
          ))}
          {MORE.map(([name, component]) => <Tab.Screen key={name} name={name} component={component} options={{ tabBarButton: () => null, tabBarItemStyle: { display: 'none' } }} />)}
        </Tab.Navigator>
      </NavigationContainer>
      <Pressable accessibilityLabel="Add entry" onPress={() => value.openEntry()}
        style={{ position: 'absolute', right: 18, bottom: insets.bottom + 68, width: 58, height: 58, borderRadius: 29, backgroundColor: theme.brand, alignItems: 'center', justifyContent: 'center', elevation: 6 }}>
        <Ionicons name="add" size={32} color={theme.onBrand} />
      </Pressable>
      {editor ? <EntrySheet {...editor} onClose={() => setEditor(null)} /> : null}
    </DataContext.Provider>
  )
}

export default function App() {
  const system = useColorScheme()
  const [choice, setChoice] = useState(null)
  const [user, setUser] = useState(undefined)
  const theme = THEMES[choice || (system === 'dark' ? 'dark' : 'light')]

  useEffect(() => {
    AsyncStorage.getItem('theme').then((v) => v && setChoice(v)).catch(() => {})
    if (!supabase) return undefined
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null)).catch(() => setUser(null))
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null))
    const sub = AppState.addEventListener('change', (state) => (state === 'active' ? supabase.auth.startAutoRefresh() : supabase.auth.stopAutoRefresh()))
    return () => {
      data.subscription.unsubscribe()
      sub.remove()
    }
  }, [])

  const toggleTheme = () => {
    const next = theme.dark ? 'light' : 'dark'
    setChoice(next)
    AsyncStorage.setItem('theme', next).catch(() => {})
  }

  let content
  if (!supabase) content = <Center theme={theme}><T>This build has no server configuration. Set SUPABASE_URL and SUPABASE_ANON_KEY and build again.</T></Center>
  else if (user === undefined) content = <Center theme={theme}><ActivityIndicator size="large" color={theme.brand} /></Center>
  else if (!user) content = <AuthScreen />
  else content = <Main key={user.id} user={user} theme={theme} toggleTheme={toggleTheme} />

  return (
    <SafeAreaProvider>
      <ThemeContext.Provider value={theme}>
        <StatusBar style={theme.dark ? 'light' : 'dark'} />
        {content}
      </ThemeContext.Provider>
    </SafeAreaProvider>
  )
}
