// lib/supabase.ts
// Frontend Supabase client — uses ANON key only

import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import 'react-native-url-polyfill/auto';
import Constants from 'expo-constants';

const isWebSsr = Platform.OS === 'web' && typeof window === 'undefined';

/** In-memory auth storage for static SSR / web export where `window` is unavailable. */
const ssrAuthStorage = {
  getItem: (_key: string) => Promise.resolve(null as string | null),
  setItem: (_key: string, _value: string) => Promise.resolve(),
  removeItem: (_key: string) => Promise.resolve(),
};

// Placeholders allow static export / CI builds when env is unset; set SUPABASE_* in .env for real use.
const supabaseUrl =
  Constants.expoConfig?.extra?.supabaseUrl || 'https://placeholder.supabase.co';
const supabaseAnonKey =
  Constants.expoConfig?.extra?.supabaseAnonKey ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.e30.placeholder';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: isWebSsr ? ssrAuthStorage : AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Get current session token for API calls
export async function getAuthToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

// Get current agent profile
export async function getCurrentAgent() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from('agents')
    .select('*')
    .eq('id', user.id)
    .single();

  return data;
}
