// Points your bot at the deployed webhook. Reads everything from environment variables.
//   TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET, APP_URL (https://your-app.vercel.app)
const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_WEBHOOK_SECRET: secret, APP_URL: app } = process.env
if (!token || !secret || !app) {
  console.error('Set TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET and APP_URL first.')
  process.exit(1)
}

const call = async (method, body) => {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const json = await res.json()
  console.log(method, json.ok ? 'ok' : json.description)
  if (!json.ok) process.exit(1)
}

await call('setWebhook', { url: `${app.replace(/\/$/, '')}/api/telegram`, secret_token: secret, allowed_updates: ['message', 'callback_query'] })
await call('setMyCommands', { commands: [['balance', 'Balances of all books'], ['month', 'This month so far'], ['undo', 'Remove the last entry'], ['books', 'Your book names'], ['help', 'How to add entries']].map(([command, description]) => ({ command, description })) })
