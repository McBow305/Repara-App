import { createClient } from '@supabase/supabase-js';

const env: Record<string, string | undefined> =
  typeof import.meta !== 'undefined' && (import.meta as any).env
    ? (import.meta as any).env
    : typeof process !== 'undefined' && process.env
    ? process.env
    : {};

export function normalizeSupabaseUrl(rawUrl?: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return 'https://nudcqrloqmvarslmwvjk.supabase.co';
  }
  let url = rawUrl.trim().replace(/\/+$/, '');
  url = url.replace(/\/rest\/v1\/?$/i, '').replace(/\/rest\/?$/i, '');
  url = url.replace(/\/+$/, '');
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    url = `https://${url}`;
  }
  return url || 'https://nudcqrloqmvarslmwvjk.supabase.co';
}

export const SUPABASE_URL = normalizeSupabaseUrl(env.VITE_SUPABASE_URL);

export const SUPABASE_ANON_KEY =
  env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im51ZGNxcmxvcW12YXJzbG13dmprIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgzMjc3MjQsImV4cCI6MjEwMzkwMzcyNH0.u-jG2VOK3Kt6PaUrWGIeES4zQLN_7RG--r0T3CePPIU';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
