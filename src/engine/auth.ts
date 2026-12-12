/**
 * AUTH SEAM. UI only: BerreX has no account backend yet.
 * Replace the bodies below with your own calls. Each function either resolves
 * or throws an Error whose message is shown to the user under the form.
 *
 *   signIn / signUp / verifyEmail / signInWithProvider  -> resolve with an AuthUser
 *   signUp may return { needsVerification: true } to open the 6-digit code sheet
 *   resendCode / requestPasswordReset / confirmPasswordReset / signOut -> resolve void
 *
 * Set PREVIEW_AUTH = true locally to click through the screens with a fake
 * account (any 6-digit code verifies). Keep it false in production.
 */
export const PREVIEW_AUTH = false;

export type AuthUser = { id: string; name: string; email: string; avatar?: number; token?: string };

const NOT_CONNECTED = 'Sign-in is not connected yet. Please try again later.';
const wait = (ms = 700) => new Promise(r => window.setTimeout(r, ms));
const fake = (email: string, name?: string): AuthUser => ({ id: 'preview-' + email, name: name || email.split('@')[0] || 'Trader', email });

export async function signIn(input: { email: string; password: string }): Promise<AuthUser> {
  if (!PREVIEW_AUTH) throw new Error(NOT_CONNECTED);
  await wait(); return fake(input.email);
}
export async function signUp(input: { name: string; email: string; password: string }): Promise<{ needsVerification: boolean; user?: AuthUser }> {
  if (!PREVIEW_AUTH) throw new Error(NOT_CONNECTED);
  await wait(); return { needsVerification: true };
}
export async function verifyEmail(input: { email: string; code: string; name?: string }): Promise<AuthUser> {
  if (!PREVIEW_AUTH) throw new Error(NOT_CONNECTED);
  await wait(); return fake(input.email, input.name);
}
export async function resendCode(_email: string): Promise<void> {
  if (!PREVIEW_AUTH) throw new Error(NOT_CONNECTED);
  await wait(400);
}
export async function requestPasswordReset(_email: string): Promise<void> {
  if (!PREVIEW_AUTH) throw new Error(NOT_CONNECTED);
  await wait();
}
export async function confirmPasswordReset(_input: { email: string; code: string; password: string }): Promise<void> {
  if (!PREVIEW_AUTH) throw new Error(NOT_CONNECTED);
  await wait();
}
export async function signInWithProvider(_provider: 'google' | 'apple'): Promise<AuthUser> {
  if (!PREVIEW_AUTH) throw new Error(NOT_CONNECTED);
  await wait(); return fake('trader@example.com', 'Trader');
}
export async function signOut(): Promise<void> {
  if (!PREVIEW_AUTH) return; // nothing to revoke until a backend exists
  await wait(200);
}

/** Password rules shown in the UI. Mirror them on the server. */
export function passwordScore(pw: string) {
  const checks = [pw.length >= 8, /[a-z]/.test(pw) && /[A-Z]/.test(pw), /\d/.test(pw), /[^A-Za-z0-9]/.test(pw)];
  const score = checks.filter(Boolean).length + (pw.length >= 12 ? 1 : 0);
  return { score: Math.min(4, score), ok: checks[0] && checks[2], checks };
}
