import { timingSafeEqual } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { handleUpdate } from './_lib/bot.js'

const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

export default async function handler(req, res) {
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_WEBHOOK_SECRET: secret, SUPABASE_SECRET_KEY: key } = process.env
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  if (!token || !secret || !key || !url) return res.status(503).json({ error: 'Telegram bot is not configured' })
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  if (!same(String(req.headers['x-telegram-bot-api-secret-token'] || ''), secret)) return res.status(401).json({ error: 'Unauthorized' })

  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const telegram = async (method, payload) => {
    const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
    })
    if (!response.ok) console.error(`telegram ${method} failed with ${response.status}`)
  }

  try {
    await handleUpdate(req.body, { db, telegram, timeZone: process.env.BOT_TIMEZONE || 'Asia/Kolkata' })
  } catch (e) {
    console.error('telegram webhook:', e.message)
    return res.status(500).json({ error: 'failed' })
  }
  res.status(200).json({ ok: true })
}
