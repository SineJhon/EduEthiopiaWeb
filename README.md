# EduEthiopia Next.js foundation

This is the Next.js App Router website for EduEthiopia. The Flask application and Flutter app remain separate projects.

## Local development

Requires Node.js 22 or later and npm.

```powershell
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
# For a new local file, replace the URL and publishable key placeholders with your values.
npm install
npm run dev
```

Open http://localhost:3000. `.env.local` is ignored by Git. Never commit credentials. The publishable key is intended for public Supabase clients; do not put a secret/service-role key in a `NEXT_PUBLIC_` variable or browser code.

## Supabase setup

1. Configure the local values in `.env.local` using `.env.example` as a guide. Use only the public/publishable key in `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; never place a service-role key in browser-visible configuration.
   - Set server-only `SUPABASE_SECRET_KEY` in the deployment environment to enable secure correction of an unconfirmed student's mistyped email. Keep it blank if that admin capability is not enabled.
2. Review migrations before applying them. This project does not execute migrations automatically.
3. In Supabase Auth **URL Configuration**, set the production Site URL to `https://eduethiopia.sinejhon.studio`.
4. Add these exact redirect URLs to the allowlist:
   - `https://eduethiopia.sinejhon.studio/auth/confirm` (student signup web fallback)
   - `http://localhost:3000/auth/confirm` (local student confirmation)
   - `com.example.eduethiopia://auth/confirm` (student app confirmation)
   - `com.example.eduethiopia://auth/recovery` (student password recovery)
   - `https://eduethiopia.sinejhon.studio/auth/callback?next=%2Freset-password` (production administrator recovery)
   - `http://localhost:3000/auth/callback?next=%2Freset-password` (local administrator recovery)
5. In the Email provider settings, enable **Confirm email** so student signup sends a confirmation email.
6. In **Email Templates > Confirm signup**, use a link with `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email` and disable click tracking for that link. Production uses `https://eduethiopia.sinejhon.studio/auth/confirm`; local development uses `http://localhost:3000/auth/confirm`. The landing page can verify the token on the website or pass it to the installed app.
7. In **Email Templates > Reset password**, keep the established Edu Ethiopia design and set the reset button and fallback link to Supabase's generated `{{ .ConfirmationURL }}`. Do not construct a URL from `{{ .TokenHash }}` or `{{ .RedirectTo }}`. The Flutter request route explicitly uses the implicit flow and redirects to `com.example.eduethiopia://auth/recovery`; Supabase consumes the email OTP and returns the recovery session in the deep-link fragment. The administrator website uses its own PKCE request and callback at `/auth/callback?next=%2Freset-password`.
8. Configure production SMTP and test both Android recovery and administrator recovery. The hosted settings and email templates must be updated manually; this project does not change them.

`npm run check:supabase` checks the Auth health endpoint with the configured URL and publishable key. It does not sign in, create users, query tables or modify database records.
## Routes

- `/` public homepage
- `/login` administrator-only email/password sign-in
- `/register` explains that students register in the Android application
- `/forgot-password` administrator recovery request
- `/auth/callback` administrator PKCE confirmation and recovery callback
- `/reset-password` administrator password update from an authenticated recovery session
- `/dashboard` redirects to the Android application information page
- `/admin` server-side role gate for the administration console

The reviewed migrations define shared student profiles, universities, and platform workflows. Student signup and recovery use the Android app and shared Supabase project; website student routes provide Android guidance or redirect.

