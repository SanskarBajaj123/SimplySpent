import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route, Link, NavLink, useLocation } from 'react-router'
import { House, ReceiptText, ChartPie, FileDown, WalletCards, Users, Settings, Plus, WifiOff } from 'lucide-react'
import { Toaster } from 'sonner'
import { supabase } from './supabaseClient.js'
import { loadData } from './lib/api.js'
import { DataContext } from './ui.jsx'
import EntrySheet from './EntrySheet.jsx'
import AuthPage from './pages/AuthPage.jsx'
import HomePage from './pages/HomePage.jsx'
import ActivityPage from './pages/ActivityPage.jsx'
import ReportsPage from './pages/ReportsPage.jsx'
import BooksPage from './pages/BooksPage.jsx'
import SharedPage from './pages/SharedPage.jsx'
import SettingsPage from './pages/SettingsPage.jsx'

// Charts are the heaviest screen, so load them on demand.
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage.jsx'))

const NAV = [['/', House, 'Home'], ['/activity', ReceiptText, 'Activity'], ['/analytics', ChartPie, 'Analytics'], ['/reports', FileDown, 'Reports'], ['/books', WalletCards, 'Books'], ['/shared', Users, 'Shared'], ['/settings', Settings, 'Settings']]
const TABS = NAV.slice(0, 5)
const MORE = NAV.slice(5)

function readTheme() {
  try { return localStorage.getItem('theme') } catch { return null }
}

// Placeholder shaped like the home screen, so nothing jumps when data arrives.
function Skeleton() {
  return (
    <div className="mx-auto max-w-4xl animate-pulse space-y-5 p-4 md:p-8" role="status" aria-label="Loading">
      <div className="h-8 w-40 rounded-lg bg-soft" />
      <div className="h-14 rounded-xl bg-soft" />
      <div className="h-44 rounded-xl bg-soft" />
      <div className="h-64 rounded-xl bg-soft" />
    </div>
  )
}

function NotFound() {
  return (
    <div className="card text-center">
      <h1 className="text-lg font-semibold">Page not found</h1>
      <p className="mt-1 mb-4 text-sm text-muted">The address may be mistyped.</p>
      <Link className="btn-primary" to="/">Go to overview</Link>
    </div>
  )
}

function usePageTitle() {
  const { pathname } = useLocation()
  useEffect(() => {
    const page = NAV.find(([to]) => to === pathname)?.[2]
    document.title = page ? `${page === 'Home' ? 'Overview' : page} · SimplySpent` : 'SimplySpent'
    window.scrollTo(0, 0)
  }, [pathname])
}

function useOnline() {
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])
  return online
}

function Shell({ user }) {
  usePageTitle()
  const online = useOnline()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [editor, setEditor] = useState(null)
  const [dark, setDark] = useState(() => (readTheme() ?? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark')

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
  }, [dark])
  const toggleTheme = () => {
    try { localStorage.setItem('theme', dark ? 'light' : 'dark') } catch { /* private window */ }
    setDark(!dark)
  }

  const refresh = useCallback(async () => {
    try {
      setData(await loadData(supabase, user.id))
      setError('')
    } catch (e) {
      setError(e.message)
    }
  }, [user.id])

  useEffect(() => {
    refresh()
    // Pick up entries added from the phone or Telegram.
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [refresh])

  const close = useCallback(() => setEditor(null), [])

  // The installed app's "Add entry" shortcut opens /?add=1.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('add')) {
      setEditor({})
      window.history.replaceState(null, '', window.location.pathname)
    }
  }, [])

  if (!data) {
    if (!error) return <Skeleton />
    return (
      <div className="grid min-h-screen place-items-center p-6 text-center">
        <div><p className="mb-3 text-bad">Could not load your data: {error}</p><button className="btn-primary" onClick={refresh}>Try again</button></div>
      </div>
    )
  }

  const value = { ...data, user, refresh, dark, toggleTheme, openEntry: (entry, bookId) => setEditor({ entry, bookId }) }
  return (
    <DataContext.Provider value={value}>
      <div className="md:pl-56">
        <aside className="fixed inset-y-0 left-0 hidden w-56 flex-col border-r border-line bg-card p-4 md:flex">
          <div className="mb-6 flex items-center gap-2 text-lg font-bold"><img src="/logo.png" alt="" className="h-7 w-7 rounded-md" /> SimplySpent</div>
          {NAV.map(([to, Icon, label]) => (
            <NavLink key={to} to={to} end className={({ isActive }) => `mb-0.5 flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold ${isActive ? 'bg-soft text-text' : 'text-muted hover:bg-soft/60'}`}>
              <Icon size={18} />{label}
            </NavLink>
          ))}
          <button className="btn-primary mt-4" onClick={() => value.openEntry()}><Plus size={16} /> Add entry</button>
        </aside>

        <header className="flex items-center justify-between px-4 pt-4 md:hidden">
          <div className="flex items-center gap-2 font-bold"><img src="/logo.png" alt="" className="h-7 w-7 rounded-lg" /> SimplySpent</div>
          <div className="flex gap-1">
            {MORE.map(([to, Icon, label]) => (
              <NavLink key={to} to={to} aria-label={label} className={({ isActive }) => `rounded-lg p-2 ${isActive ? 'bg-soft text-text' : 'text-muted'}`}><Icon size={20} /></NavLink>
            ))}
          </div>
        </header>

        <main className="mx-auto max-w-4xl space-y-5 p-4 pb-28 md:p-8">
          {!online && <p className="flex items-center gap-2 rounded-lg border border-line bg-soft p-3 text-sm"><WifiOff size={16} /> You are offline. Changes cannot be saved until you reconnect.</p>}
          {error && <p className="rounded-xl bg-bad/10 p-3 text-sm text-bad">Could not refresh: {error}</p>}
          <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-soft" />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/activity" element={<ActivityPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/books" element={<BooksPage />} />
            <Route path="/shared" element={<SharedPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
          </Suspense>
        </main>

        <button className="btn-primary fixed bottom-20 right-4 z-40 rounded-full! px-5! py-4! shadow-lg md:hidden" onClick={() => value.openEntry()} aria-label="Add entry"><Plus size={20} /></button>
        <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
          {TABS.map(([to, Icon, label]) => (
            <NavLink key={to} to={to} end className={({ isActive }) => `py-2 text-center text-[10px] font-medium ${isActive ? 'text-brand' : 'text-muted'}`}>
              <Icon size={20} className="mx-auto mb-0.5" />{label}
            </NavLink>
          ))}
        </nav>
      </div>
      {editor && <EntrySheet {...editor} onClose={close} />}
      <Toaster theme={dark ? 'dark' : 'light'} position="top-center" richColors />
    </DataContext.Provider>
  )
}

export default function App() {
  const [user, setUser] = useState(undefined)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null)).catch(() => setUser(null))
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null))
    return () => data.subscription.unsubscribe()
  }, [])

  if (user === undefined) return <Skeleton />
  if (!user) return <AuthPage />
  return <BrowserRouter><Shell key={user.id} user={user} /></BrowserRouter>
}
