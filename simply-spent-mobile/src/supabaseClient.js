import 'react-native-url-polyfill/auto'
import { createClient } from '@supabase/supabase-js'
import AsyncStorage from '@react-native-async-storage/async-storage'
import Constants from 'expo-constants'

const { supabaseUrl, supabaseAnonKey, telegramBot } = Constants.expoConfig?.extra || {}

export const telegramBotName = telegramBot || ''

// null when the build has no configuration; App shows a message instead of crashing.
export const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
    })
  : null
