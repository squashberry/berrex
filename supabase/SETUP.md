# BerreX Supabase setup

## Project isolation

Create a dedicated Supabase project named **BerreX**. Do not reuse the Game4Gambia or SquashberryLibrary project. This gives BerreX its own independent `auth.users` pool, email identities, passwords, sessions, provider configuration and database.

Never run `schema.sql` against the Game4Gambia project.

## Database

In the dedicated BerreX project, open SQL Editor and run `supabase/schema.sql`.

The schema creates only `berrex_*` tables and a signup trigger in this isolated project:
- `berrex_members` — BerreX-only membership.
- `berrex_profiles` — private profile.
- `berrex_workspaces` — private workspace.
- `berrex_ideas` — private saved ideas.

RLS is enabled on every exposed table. Membership is created by the BerreX project's own Auth signup trigger. Clients cannot insert, promote, suspend or delete membership rows.

## Auth URLs

Configure the BerreX project's Site URL and Redirect URLs:
- `https://berrex.pages.dev/`
- `https://squashberry.github.io/berrex/`
- `http://localhost:5173/`

Keep redirects restricted to these BerreX origins. Do not add Game4Gambia or Library URLs.

## Email OTP templates

The BerreX UI uses six-digit verification and recovery codes. In **Authentication → Email Templates**:
- Confirm signup: include `{{ .Token }}` in the email body.
- Reset password: include `{{ .Token }}` in the email body.

Keep the email subject and branding specific to BerreX. Configure SMTP before public launch if the default email sending limits are insufficient.

## Social providers

Google and Apple buttons call Supabase OAuth. Each provider must be configured in **Authentication → Providers** with the provider's own client credentials and the BerreX callback URL. Until credentials are configured, email/password remains the supported login method.

## App build variables

Set these public build variables for both BerreX Pages deployments:
- `VITE_SUPABASE_URL` — the new BerreX project's URL.
- `VITE_SUPABASE_PUBLISHABLE_KEY` — that project's publishable key.

These are public client values, not service-role secrets. Never put a Supabase secret/service-role key in Vite variables or the browser bundle.

## BerreX AI Worker

Set Worker variables:
- `BERREX_SUPABASE_URL`
- `BERREX_SUPABASE_PUBLISHABLE_KEY`

The Worker checks the bearer token against this BerreX project's Auth endpoint before it accepts AI analysis or B Giftcard actions. It then passes the authenticated BerreX user UUID to the existing Game4Gambia B Giftcard/quota endpoint as its opaque account identifier.

The Game4Gambia project, tables, Edge Functions, checkout and repository are not changed by this setup.
