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

1. Configure the local values in `.env.local`.
2. Review `supabase/migrations/20261209000100_profiles_and_universities.sql`.
3. Apply the migration manually in Supabase only after review. This project setup does not execute it.
4. In Supabase Auth, enable the intended email confirmation behavior, allow local and production `/auth/callback` redirect URLs, and configure SMTP for production delivery.
5. Use registration after the migration has been applied.

`npm run check:supabase` checks the Auth health endpoint with the configured URL and publishable key. It does not sign in, create users, query tables or modify database records.

## Routes

- `/` public homepage
- `/login` email/password sign-in
- `/register` student registration with active university choices
- `/forgot-password` recovery request
- `/auth/callback` PKCE callback for confirmation and recovery links
- `/reset-password` update password from an authenticated recovery session
- `/dashboard` authenticated student profile
- `/admin` server-side role gate; admin tools are not implemented

The reviewed migration defines the university catalog and profiles. Registration shows a setup message until it is applied. This phase creates no student/payment records and migrates no legacy data.