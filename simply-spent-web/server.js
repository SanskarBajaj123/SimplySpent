// Serves the built app and the /api functions when running as a container.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize, sep } from 'node:path'
import health from './api/health-db.js'
import telegram from './api/telegram.js'

const root = join(import.meta.dirname, 'dist')
const api = { '/api/health-db': health, '/api/telegram': telegram }
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.json': 'application/json' }

// Only browser-safe values. A secret key here would be handed to every visitor.
function publicEnv() {
  const env = {}
  for (const name of ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'VITE_TELEGRAM_BOT_USERNAME']) {
    const value = process.env[name]
    if (!value) continue
    const claims = value.split('.')[1]
    if (value.startsWith('sb_secret_') || (claims && Buffer.from(claims, 'base64url').toString().includes('service_role'))) {
      console.error(`${name} holds a secret key; not sending it to the browser.`)
      continue
    }
    env[name] = value
  }
  return `window.__ENV__ = ${JSON.stringify(env).replace(/</g, '\\u003c')}`
}

async function body(req) {
  let size = 0
  const chunks = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > 1e6) throw Object.assign(new Error('Payload too large'), { status: 413 })
    chunks.push(chunk)
  }
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {}
}

const send = (res, status, type, content, cache = 'no-cache') => {
  res.writeHead(status, { 'content-type': type, 'cache-control': cache, 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'strict-origin-when-cross-origin' })
  res.end(content)
}

export const server = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
    if (path === '/env.js') return send(res, 200, types['.js'], publicEnv(), 'no-store')
    if (path.startsWith('/api/')) {
      const handler = api[path]
      if (!handler) return send(res, 404, types['.json'], '{"error":"Not found"}')
      req.body = req.method === 'POST' ? await body(req) : {}
      res.status = (code) => ({ json: (data) => send(res, code, types['.json'], JSON.stringify(data)) })
      return await handler(req, res)
    }
    let file = normalize(join(root, path))
    if (!file.startsWith(root + sep)) file = join(root, 'index.html')
    let content = await readFile(file).catch(() => null)
    if (!content) {
      if (extname(path)) return send(res, 404, 'text/plain', 'Not found')
      file = join(root, 'index.html')
      content = await readFile(file)
    }
    const immutable = path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache'
    return send(res, 200, types[extname(file)] || 'application/octet-stream', content, immutable)
  } catch (e) {
    console.error(e.message)
    if (!res.headersSent) send(res, e.status || (e instanceof SyntaxError || e instanceof URIError ? 400 : 500), 'text/plain', 'Error')
  }
})

const port = Number(process.env.PORT) || 80
server.listen(port, () => console.log(`SimplySpent listening on ${port}`))
