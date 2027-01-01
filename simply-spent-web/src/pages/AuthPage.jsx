import { useState } from 'react'
import { supabase } from '../supabaseClient.js'

export default function AuthPage() {
  const [signup, setSignup] = useState(false)
  const [form, setForm] = useState({ email: '', password: '', username: '' })
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setMessage(null)
    const { email, password, username } = form
    const { error } = signup
      ? await supabase.auth.signUp({ email, password, options: { data: { username: username.trim() }, emailRedirectTo: window.location.origin } })
      : await supabase.auth.signInWithPassword({ email, password })
    if (error) setMessage({ bad: true, text: error.message })
    else if (signup) setMessage({ text: 'Check your email for the confirmation link.' })
    setBusy(false)
  }

  return (
    <div className="grid min-h-screen place-items-center p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <img src="/logo.png" alt="" className="mx-auto mb-3 h-16 w-16 rounded-2xl" />
          <h1 className="text-2xl font-bold">SimplySpent</h1>
          <p className="text-sm text-muted">Every account and every rupee, in one place.</p>
        </div>
        <form onSubmit={submit} className="card space-y-3">
          {signup && <input className="input" placeholder="Username" autoComplete="username" required value={form.username} onChange={set('username')} />}
          <input className="input" type="email" placeholder="Email" autoComplete="email" required value={form.email} onChange={set('email')} />
          <input className="input" type="password" placeholder="Password" autoComplete={signup ? 'new-password' : 'current-password'} required minLength={6} value={form.password} onChange={set('password')} />
          {message && <p className={`rounded-xl p-3 text-sm ${message.bad ? 'bg-bad/10 text-bad' : 'bg-good/10 text-good'}`}>{message.text}</p>}
          <button className="btn-primary w-full" disabled={busy}>{busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'}</button>
        </form>
        <button className="mt-4 w-full text-sm text-brand" onClick={() => { setSignup(!signup); setMessage(null) }}>
          {signup ? 'Already have an account? Sign in' : 'New here? Create an account'}
        </button>
      </div>
    </div>
  )
}
