# Student password recovery audit and architecture

## Confirmed root cause in the checked-in flow

The checked-in Flutter app treated the `token_hash` query parameter from the recovery link as if it were already a recovery session. It passed that value to the password completion endpoint as `token_hash`. The checked-in Next.js completion endpoint accepts only `recovery_access_token` and immediately rejects other request bodies. Supabase defines `token_hash` as a one-time OTP input, not an access token or authenticated session. The client and server therefore had incompatible contracts, and the server correctly refused to update the password.

Evidence:

- `eduethiopia/lib/app.dart` at HEAD reads `token_hash` from `com.example.eduethiopia://auth/recovery` and passes it into `PasswordRecoveryScreen`.
- `eduethiopia/lib/core/services/backend_api.dart` at HEAD sends `{ token_hash, password }` to `/api/auth/password-reset/complete`.
- `src/app/api/auth/password-reset/complete/route.ts` accepts `{ recovery_access_token, password }` only.
- Supabase email OTP documentation describes `token_hash` as input to `verifyOtp`; a session is returned only after successful verification.

This establishes the local cause of the recovery completion failure. It does not prove why a delivered link was reported invalid before the password screen. The live reset template and redirect settings were not retrievable through the available Supabase CLI integration, and no recipient was supplied for a fresh email. Supabase documents that email security scanners can consume `ConfirmationURL` links before the user clicks them, but that behavior has not been confirmed for this project's delivered emails.

## Selected student architecture

Use one-time token-hash verification through Supabase Auth, with the token held only in memory until the app submits it:

1. Flutter asks the Next.js server to request recovery from the configured Supabase project. The request's redirect is the registered Android custom URI.
2. For the exact student Android redirect, the recovery template points to `.RedirectTo` and includes `.TokenHash` with the fixed recovery purpose. This sends the unconsumed OTP to Android without visiting Supabase's consuming `/auth/v1/verify` URL first. For the administrator website redirect, the same template uses `.ConfirmationURL` so the existing PKCE callback continues to work. A mail scanner can inspect the mobile URI without consuming the OTP.
3. Flutter parses only `token_hash` plus `type=recovery`, then posts it to the Next.js verification endpoint.
4. The server calls Supabase Auth `verifyOtp` with `type: recovery`, checks the returned session belongs to a student, and checks the signed access-token `amr` contains `recovery` before returning the short-lived access token to the app.
5. Password completion validates the same signed recovery claim and student profile again before updating the password through the authenticated Supabase Auth user endpoint.
6. Flutter keeps the recovery credential in memory only and clears it after success or cancellation.

The admin website retains its separate PKCE callback and admin-role check. The student mobile flow does not exchange PKCE codes and does not accept ordinary student login tokens as recovery authorization.

## Project and configuration evidence

- The local project URL is `https://fqlzpnxqbubeztkiphkd.supabase.co`; the linked project reference is `fqlzpnxqbubeztkiphkd` and the project is active.
- The local `supabase/config.jsonc` allowlist contains `com.example.eduethiopia://auth/recovery` and the project URL has an 8-character minimum. The Next.js local `.env.local` uses the matching project URL and `http://localhost:3000` as its local site URL.
- The live hosted template, URL configuration, and Resend SMTP settings were not read or changed. Apply and verify the recovery template and allowed redirect in the Supabase dashboard after the code changes.
- A fresh recovery email and real Android link consumption have not been tested yet.
