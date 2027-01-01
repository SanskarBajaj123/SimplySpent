import { useState } from 'react'
import { Alert, Image, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native'
import { Button, Card, Field, T, useTheme } from '../ui'
import { supabase } from '../supabaseClient'

export default function AuthScreen() {
  const t = useTheme()
  const [signup, setSignup] = useState(false)
  const [form, setForm] = useState({ email: '', password: '', username: '' })
  const [busy, setBusy] = useState(false)
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }))

  const submit = async () => {
    const { email, password, username } = form
    if (!email || !password || (signup && !username.trim())) return Alert.alert('Please fill in all fields.')
    setBusy(true)
    const { error } = signup
      ? await supabase.auth.signUp({ email: email.trim(), password, options: { data: { username: username.trim() } } })
      : await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) Alert.alert('Could not continue', error.message)
    else if (signup) Alert.alert('Check your email for the confirmation link.')
    setBusy(false)
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.bg }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 20, gap: 16 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', gap: 6 }}>
          <Image source={require('../../assets/logo.png')} style={{ width: 72, height: 72 }} />
          <T bold size={30}>SimplySpent</T>
          <T muted>Every account and every rupee, in one place.</T>
        </View>
        <Card>
          {signup ? <Field placeholder="Username" value={form.username} onChangeText={set('username')} autoCapitalize="none" /> : null}
          <Field placeholder="Email" value={form.email} onChangeText={set('email')} autoCapitalize="none" keyboardType="email-address" />
          <Field placeholder="Password" value={form.password} onChangeText={set('password')} secureTextEntry />
          <Button title={busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'} onPress={submit} disabled={busy} />
        </Card>
        <T color={t.brand} style={{ textAlign: 'center' }} onPress={() => setSignup(!signup)}>{signup ? 'Already have an account? Sign in' : 'New here? Create an account'}</T>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
