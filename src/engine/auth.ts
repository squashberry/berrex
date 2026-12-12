import { authClient, isBerreXAuthOrigin } from "../lib/auth-client";

export const PREVIEW_AUTH = false;

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  avatar?: number;
};

type AuthEvent = "SIGNED_IN" | "SIGNED_OUT" | "SESSION_REFRESHED";

function toAuthUser(user: { id: string; name?: string | null; email?: string | null }): AuthUser {
  const email = user.email ?? "";
  const name = String(user.name || email.split("@")[0] || "Trader").trim();
  return { id: user.id, name, email, avatar: 0 };
}

function ensureAuthOrigin() {
  if (!isBerreXAuthOrigin()) {
    throw new Error("Please use https://berrex.pages.dev to create or access your BerreX account.");
  }
}

function errorMessage(error: unknown, fallback: string) {
  if (error && typeof error === "object" && "message" in error) {
    const message = String((error as { message?: unknown }).message ?? "");
    if (message) return message;
  }
  return fallback;
}

function announceAuthChange(event: AuthEvent) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("berrex:auth-change", { detail: { event } }));
  }
}

async function readCurrentUser(): Promise<AuthUser | null> {
  const { data, error } = await authClient.getSession();
  if (error) throw new Error(errorMessage(error, "Could not restore your BerreX session."));
  const user = data?.user;
  return user?.id ? toAuthUser(user) : null;
}

export function isAuthConfigured() {
  return isBerreXAuthOrigin();
}

export async function initializeAuth(): Promise<AuthUser | null> {
  if (!isAuthConfigured()) return null;
  return readCurrentUser();
}

export function onAuthStateChange(listener: (user: AuthUser | null, event: AuthEvent) => void) {
  if (!isAuthConfigured() || typeof window === "undefined") return () => undefined;

  let active = true;
  let busy = false;
  const refresh = async (event?: AuthEvent) => {
    if (!active || busy) return;
    busy = true;
    try {
      const user = await readCurrentUser();
      if (active) listener(user, event ?? (user ? "SESSION_REFRESHED" : "SIGNED_OUT"));
    } catch {
      // A transient network failure must not log a customer out locally.
    } finally {
      busy = false;
    }
  };
  const onCustom = (event: Event) => {
    const detail = (event as CustomEvent<{ event?: AuthEvent }>).detail;
    void refresh(detail?.event);
  };
  const onFocus = () => void refresh();
  const onVisibility = () => {
    if (document.visibilityState === "visible") void refresh();
  };

  window.addEventListener("berrex:auth-change", onCustom);
  window.addEventListener("focus", onFocus);
  document.addEventListener("visibilitychange", onVisibility);
  void refresh();

  return () => {
    active = false;
    window.removeEventListener("berrex:auth-change", onCustom);
    window.removeEventListener("focus", onFocus);
    document.removeEventListener("visibilitychange", onVisibility);
  };
}

export async function getAccessToken(): Promise<string> {
  ensureAuthOrigin();
  const { data, error } = await authClient.token();
  if (error) throw new Error(errorMessage(error, "Could not issue a BerreX access token."));
  const token = data?.token;
  if (!token) throw new Error("Sign in to your BerreX account to continue.");
  return token;
}

export async function signIn(input: { email: string; password: string }): Promise<AuthUser> {
  ensureAuthOrigin();
  const { data, error } = await authClient.signIn.email({
    email: input.email.trim().toLowerCase(),
    password: input.password,
  });
  if (error) throw new Error(errorMessage(error, "BerreX could not verify this account."));
  if (!data?.user) throw new Error("BerreX could not verify this account. Please try again.");
  const user = toAuthUser(data.user);
  announceAuthChange("SIGNED_IN");
  return user;
}

export async function signUp(input: {
  name: string;
  email: string;
  password: string;
}): Promise<{ needsVerification: boolean; user?: AuthUser }> {
  ensureAuthOrigin();
  const { data, error } = await authClient.signUp.email({
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    password: input.password,
  });
  if (error) throw new Error(errorMessage(error, "BerreX could not create your account."));
  const user = data?.user ? toAuthUser(data.user) : await readCurrentUser();
  if (!user) throw new Error("Your account was created, but BerreX could not start your session. Please sign in.");
  announceAuthChange("SIGNED_IN");
  return { needsVerification: false, user };
}

export async function verifyEmail(input: {
  email: string;
  code: string;
  name?: string;
}): Promise<AuthUser> {
  ensureAuthOrigin();
  const { error } = await authClient.emailOtp.verifyEmail({
    email: input.email.trim().toLowerCase(),
    otp: input.code.trim(),
  });
  if (error) throw new Error(errorMessage(error, "That verification code is invalid or has expired."));

  const user = await readCurrentUser();
  if (!user) throw new Error("Your email was verified, but BerreX could not start your session. Please sign in.");
  announceAuthChange("SIGNED_IN");
  return user;
}

export async function resendCode(email: string): Promise<void> {
  ensureAuthOrigin();
  const { error } = await authClient.emailOtp.sendVerificationOtp({
    email: email.trim().toLowerCase(),
    type: "email-verification",
  });
  if (error) throw new Error(errorMessage(error, "Could not resend your verification code."));
}

export async function requestPasswordReset(email: string): Promise<void> {
  ensureAuthOrigin();
  const { error } = await authClient.emailOtp.requestPasswordReset({
    email: email.trim().toLowerCase(),
  });
  if (error) throw new Error(errorMessage(error, "Could not send a password-reset code."));
}

export async function confirmPasswordReset(input: {
  email: string;
  code: string;
  password: string;
}): Promise<void> {
  ensureAuthOrigin();
  const { error } = await authClient.emailOtp.resetPassword({
    email: input.email.trim().toLowerCase(),
    otp: input.code.trim(),
    password: input.password,
  });
  if (error) throw new Error(errorMessage(error, "That code is invalid or has expired."));
  announceAuthChange("SIGNED_OUT");
}

export async function signOut(): Promise<void> {
  if (!isAuthConfigured()) return;
  const { error } = await authClient.signOut();
  if (error) throw new Error(errorMessage(error, "Could not sign out of BerreX."));
  announceAuthChange("SIGNED_OUT");
}

export function passwordScore(pw: string) {
  const checks = [
    pw.length >= 8,
    /[a-z]/.test(pw) && /[A-Z]/.test(pw),
    /\d/.test(pw),
    /[^A-Za-z0-9]/.test(pw),
  ];
  const score = checks.filter(Boolean).length + (pw.length >= 12 ? 1 : 0);
  return { score: Math.min(4, score), ok: checks[0] && checks[2], checks };
}
