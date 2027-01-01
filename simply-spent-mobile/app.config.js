export default ({ config }) => ({
  ...config,
  plugins: ['expo-status-bar', 'expo-sharing'],
  extra: {
    ...config.extra,
    supabaseUrl: process.env.SUPABASE_URL,
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY,
    telegramBot: process.env.TELEGRAM_BOT_USERNAME,
  },
})
