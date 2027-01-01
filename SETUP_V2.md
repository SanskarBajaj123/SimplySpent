# SimplySpent 2.0 setup

## What changed
- **Books:** one per account, card or wallet, with opening balance, transfers and reconciliation.
- **Analytics:** all books or one; comparisons, budgets, recurring expenses, forecast, CSV.
- **PDF reports:** Summary, Full analytics or Book statements, for any period and any set of books.
- **Quick add:** `250 lunch @cash` in the app or in Telegram.
- **Stack:** React 19, Vite 8, Tailwind 4, React Router 8, installable web app; Expo SDK 58.

The database migration is in `supabase/migrations/` and is already applied.

## Run locally
    cd simply-spent-web
    npm install
    npm run dev      # needs VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env
    npm test

## Deploy
`simply-spent-web/vercel.json` selects the Vercel container preset, which builds `Dockerfile.vercel` (a Beta
feature, available on the Hobby plan). Merging to `main` therefore moves the live site to a container.
To go back to the ordinary static deployment, remove the `"framework": "container"` line.

## Telegram bot
1. In Telegram, message **@BotFather**, send `/newbot`, and copy the token.
2. In Vercel, Settings, Environment Variables, add:

   | Name | Value |
   |---|---|
   | `TELEGRAM_BOT_TOKEN` | token from BotFather |
   | `TELEGRAM_WEBHOOK_SECRET` | any long random text (letters and digits) |
   | `SUPABASE_SECRET_KEY` | Supabase, Settings, API Keys, secret key (`sb_secret_...`) |
   | `VITE_TELEGRAM_BOT_USERNAME` | the bot's username without `@` |

   Never give the secret key or token a `VITE_` name: `VITE_` values reach the browser.
3. Redeploy.
4. Register the webhook once, from `simply-spent-web`, in PowerShell:

        $env:TELEGRAM_BOT_TOKEN='...'
        $env:TELEGRAM_WEBHOOK_SECRET='...'
        $env:APP_URL='https://simply-spent-dusky.vercel.app'
        node scripts/telegram-setup.mjs

5. In SimplySpent, open Settings and tap **Connect Telegram**.

The webhook must be publicly reachable, so use the production address: preview
deployments are behind Vercel sign-in.

## Android app
Build as before (`eas build -p android --profile preview`). It is a new major version, so
install the new APK. Optional variable: `TELEGRAM_BOT_USERNAME`.
