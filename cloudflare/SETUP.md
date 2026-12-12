# BerreX authentication — Cloudflare only

## Isolation

BerreX authentication uses Better Auth inside Cloudflare Pages Functions and its own Cloudflare D1 database. It does not use Supabase Auth, Game4Gambia Auth, or SquashberryLibrary Auth.

Production and preview have separate D1 databases so preview testing cannot create accounts or sessions in the production identity store.

- Production database: `berrex-auth-db`
- Preview database: `berrex-auth-preview-db`
- Pages Function: `functions/api/auth/[[route]].ts`
- Auth API base path: `/api/auth`

Never bind the G4G or SquashberryLibrary D1 databases to the BerreX project.

## Cloudflare Pages bindings

In the Cloudflare Pages project named `berrex`, create these bindings:

| Environment | Variable | Binding / value |
| --- | --- | --- |
| Production | `BERREX_AUTH_DB` | D1 database `berrex-auth-db` |
| Preview | `BERREX_AUTH_DB` | D1 database `berrex-auth-preview-db` |
| Both | `BETTER_AUTH_SECRET` | A different random secret per environment, at least 32 bytes |

The Pages Function derives the issuer from the actual request origin, so both production and branch-preview deployments use the correct cookie and JWT origin. The D1 schema and Better Auth's `user`, `session`, `account`, `verification`, and `jwks` tables are created by Better Auth's programmatic migrations on the first auth request.

## Email verification

The sign-up, resend-code and password-reset screens use six-digit OTP codes (five-minute lifetime). Auth logic and OTP validation are handled by Better Auth in Cloudflare. Email delivery is a server-side adapter only; no mail credentials are exposed to browser JavaScript.

The current sender integration expects these Cloudflare Pages secrets/variables:

- `RESEND_API_KEY` — server-side secret.
- `RESEND_FROM` — sender address on a verified sending domain.

Do not use the existing sender domain while it is marked failed. Verify a suitable sender domain first, then add these values to both Pages environments. Until then, email verification and password-reset delivery are deliberately unavailable; do not disable verification to bypass this.

## Auth tokens for the existing BerreX AI Worker

The Better Auth JWT plugin issues a short-lived, Ed25519-signed token with an `app: "berrex"` claim. The AI Worker validates its signature against the BerreX JWKS endpoint and checks the issuer, audience, expiry, app claim and UUID subject before processing protected requests.

User IDs are UUIDs so the existing BerreX-to-G4G issuer bridge can keep using the BerreX user UUID as its opaque customer identifier. This does not create G4G Auth users.

## Hosting

Use the Cloudflare Pages site `https://berrex.pages.dev` and its `*.berrex.pages.dev` preview deployments for login. The legacy GitHub Pages copy is not an authentication origin because it does not host the same-origin Pages Function.

## Security notes

- Password hashes, account records, sessions, OTPs and JWT signing keys stay in the dedicated BerreX D1 database.
- The browser receives only an HttpOnly, Secure session cookie and short-lived JWTs when calling the AI Worker.
- The AI Worker validates JWT signatures using the public JWKS endpoint. It does not trust a user ID sent in a request body.
- Never put `BETTER_AUTH_SECRET`, `RESEND_API_KEY`, D1 credentials or service-role credentials in a `VITE_*` variable.
- Do not configure Game4Gambia or SquashberryLibrary as a trusted origin or database.
