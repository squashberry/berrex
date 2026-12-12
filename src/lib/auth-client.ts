import { createAuthClient } from "better-auth/client";
import { emailOTPClient, jwtClient } from "better-auth/client/plugins";

const DEFAULT_AUTH_ORIGIN = "https://berrex.pages.dev";

export function isBerreXAuthOrigin() {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname.toLowerCase();
  return host === "berrex.pages.dev"
    || host.endsWith(".berrex.pages.dev")
    || ((host === "localhost" || host === "127.0.0.1") && window.location.port === "8788");
}

const baseURL = typeof window !== "undefined" && isBerreXAuthOrigin()
  ? window.location.origin
  : DEFAULT_AUTH_ORIGIN;

export const authClient = createAuthClient({
  baseURL,
  fetchOptions: { credentials: "include" },
  plugins: [emailOTPClient(), jwtClient()],
});
