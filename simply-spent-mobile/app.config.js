export default ({ config }) => ({
  ...config,
  plugins: [
    'expo-status-bar',
    'expo-sharing',
    // Without this Android shows Expo's placeholder grid while the app starts.
    // 140dp keeps the logo inside the circle Android 12+ crops the splash icon to.
    ['expo-splash-screen', { image: './assets/logo.png', imageWidth: 140, backgroundColor: '#f7f7f5', dark: { backgroundColor: '#0f100f' } }],
  ],
  extra: {
    ...config.extra,
    supabaseUrl: process.env.SUPABASE_URL,
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY,
    telegramBot: process.env.TELEGRAM_BOT_USERNAME,
  },
})
