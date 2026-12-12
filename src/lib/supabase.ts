import { createClient } from '@supabase/supabase-js';

const url = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const publishableKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim();

/**
 * BerreX deliberately uses its own Supabase project. Do not point these
 * variables at the Game4Gambia or SquashberryLibrary projects.
 */
export const supabaseConfigured = Boolean(url && publishableKey);

export const supabase = supabaseConfigured
  ? createClient(url, publishableKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
        storageKey: 'berrex-auth-v1',
      },
    })
  : null;

export function requireSupabase() {
  if (!supabase) {
    throw new Error('BerreX account services are not configured yet. Please try again later.');
  }
  return supabase;
}

export function authRedirectUrl() {
  const base = import.meta.env.BASE_URL || '/';
  return new URL(base, window.location.origin).toString();
}
