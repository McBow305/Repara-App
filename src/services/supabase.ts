import { createClient, SupabaseClient } from '@supabase/supabase-js';

const env: Record<string, string | undefined> =
  typeof import.meta !== 'undefined' && (import.meta as any).env
    ? (import.meta as any).env
    : {};

export function normalizeSupabaseUrl(rawUrl?: string): string {
  if (!rawUrl || typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return '';
  }
  let url = rawUrl.trim().replace(/\/+$/, '');
  url = url.replace(/\/rest\/v1\/?$/i, '').replace(/\/rest\/?$/i, '');
  url = url.replace(/\/+$/, '');
  if (url && !url.startsWith('http://') && !url.startsWith('https://')) {
    url = `https://${url}`;
  }
  return url;
}

export const SUPABASE_URL = normalizeSupabaseUrl(env.VITE_SUPABASE_URL);
export const SUPABASE_ANON_KEY = (env.VITE_SUPABASE_ANON_KEY || '').trim();
export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

const inMemoryAuthStore = new Map<string, string>();
const memoryStorage = {
  getItem: (key: string): string | null => inMemoryAuthStore.get(key) ?? null,
  setItem: (key: string, value: string): void => {
    inMemoryAuthStore.set(key, value);
  },
  removeItem: (key: string): void => {
    inMemoryAuthStore.delete(key);
  },
};

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        storage: memoryStorage,
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: true,
      },
    })
  : null;
