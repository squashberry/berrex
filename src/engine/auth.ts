import type { AuthChangeEvent, User } from '@supabase/supabase-js';
import { authRedirectUrl, requireSupabase, supabase, supabaseConfigured } from '../lib/supabase';

export const PREVIEW_AUTH = false;

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  avatar?: number;
};

function toAuthUser(user: User): AuthUser {
  const metadata = user.user_metadata ?? {};
  const email = user.email ?? '';
  const name = String(
    metadata.display_name || metadata.full_name || metadata.name || email.split('@')[0] || 'Trader',
  ).trim();
  return { id: user.id, name, email, avatar: 0 };
}

export function isAuthConfigured() {
  return supabaseConfigured;
}

export async function initializeAuth(): Promise<AuthUser | null> {
  const client = requireSupabase();
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  if (!data.session) return null;

  const { data: verified, error: userError } = await client.auth.getUser();
  if (userError) {
    const { data: refreshed, error: refreshError } = await client.auth.refreshSession();
    if (refreshError) throw userError;
    return refreshed.user ? toAuthUser(refreshed.user) : null;
  }
  return verified.user ? toAuthUser(verified.user) : null;
}

export function onAuthStateChange(
  listener: (user: AuthUser | null, event: AuthChangeEvent) => void,
) {
  const client = requireSupabase();
  const { data } = client.auth.onAuthStateChange((event, session) => {
    listener(session?.user ? toAuthUser(session.user) : null, event);
  });
  return () => data.subscription.unsubscribe();
}

export async function getAccessToken(): Promise<string> {
  const client = requireSupabase();
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  const token = data.session?.access_token;
  if (!token) throw new Error('Sign in to your BerreX account to continue.');
  return token;
}

export async function signIn(input: { email: string; password: string }): Promise<AuthUser> {
  const client = requireSupabase();
  const { data, error } = await client.auth.signInWithPassword({
    email: input.email.trim().toLowerCase(),
    password: input.password,
  });
  if (error) throw error;
  if (!data.user) throw new Error('BerreX could not verify this account. Please try again.');
  return toAuthUser(data.user);
}

export async function signUp(input: {
  name: string;
  email: string;
  password: string;
}): Promise<{ needsVerification: boolean; user?: AuthUser }> {
  const client = requireSupabase();
  const { data, error } = await client.auth.signUp({
    email: input.email.trim().toLowerCase(),
    password: input.password,
    options: {
      data: { display_name: input.name.trim(), app: 'berrex' },
      emailRedirectTo: authRedirectUrl(),
    },
  });
  if (error) throw error;
  if (!data.user) throw new Error('BerreX could not create your account. Please try again.');
  if (data.session) return { needsVerification: false, user: toAuthUser(data.user) };
  return { needsVerification: true };
}

export async function verifyEmail(input: {
  email: string;
  code: string;
  name?: string;
}): Promise<AuthUser> {
  const client = requireSupabase();
  const { data, error } = await client.auth.verifyOtp({
    email: input.email.trim().toLowerCase(),
    token: input.code.trim(),
    type: 'signup',
  });
  if (error) throw error;
  if (!data.user) throw new Error('That verification code is invalid or has expired.');

  if (input.name?.trim()) {
    const { data: updated, error: updateError } = await client.auth.updateUser({
      data: { display_name: input.name.trim(), app: 'berrex' },
    });
    if (updateError) throw updateError;
    return toAuthUser(updated.user ?? data.user);
  }
  return toAuthUser(data.user);
}

export async function resendCode(email: string): Promise<void> {
  const { error } = await requireSupabase().auth.resend({
    type: 'signup',
    email: email.trim().toLowerCase(),
    options: { emailRedirectTo: authRedirectUrl() },
  });
  if (error) throw error;
}

export async function requestPasswordReset(email: string): Promise<void> {
  const { error } = await requireSupabase().auth.resetPasswordForEmail(
    email.trim().toLowerCase(),
    { redirectTo: authRedirectUrl() },
  );
  if (error) throw error;
}

export async function confirmPasswordReset(input: {
  email: string;
  code: string;
  password: string;
}): Promise<void> {
  const client = requireSupabase();
  const { error: verifyError } = await client.auth.verifyOtp({
    email: input.email.trim().toLowerCase(),
    token: input.code.trim(),
    type: 'recovery',
  });
  if (verifyError) throw verifyError;

  const { error: updateError } = await client.auth.updateUser({ password: input.password });
  if (updateError) throw updateError;

  await client.auth.signOut({ scope: 'local' });
}

export async function signInWithProvider(provider: 'google' | 'apple'): Promise<void> {
  const { error } = await requireSupabase().auth.signInWithOAuth({
    provider,
    options: { redirectTo: authRedirectUrl() },
  });
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) throw error;
}

/** Password rules shown in the UI. Mirror them in Supabase Auth settings. */
export function passwordScore(pw: string) {
  const checks = [pw.length >= 8, /[a-z]/.test(pw) && /[A-Z]/.test(pw), /\d/.test(pw), /[^A-Za-z0-9]/.test(pw)];
  const score = checks.filter(Boolean).length + (pw.length >= 12 ? 1 : 0);
  return { score: Math.min(4, score), ok: checks[0] && checks[2], checks };
}
