import { createClient } from '@supabase/supabase-js'

// window.__ENV__ is set at runtime by server.js (container); import.meta.env covers local dev.
const runtime = window.__ENV__ || {}
export const config = {
  url: runtime.VITE_SUPABASE_URL || import.meta.env.VITE_SUPABASE_URL,
  key: runtime.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY,
  bot: runtime.VITE_TELEGRAM_BOT_USERNAME || import.meta.env.VITE_TELEGRAM_BOT_USERNAME || '',
}

export const supabase = createClient(config.url, config.key)
