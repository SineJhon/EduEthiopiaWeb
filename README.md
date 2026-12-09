# EduEthiopia Next.js foundation

A separate Next.js App Router foundation for the EduEthiopia website. The Flask project and Flutter application remain separate and unchanged.

## Requirements

- Node.js 20.9 or newer (use an active LTS release)
- npm

## Run locally

```powershell
cd "C:\Users\SY Tech Solutions\Desktop\eduethiopia-next"
npm run dev
```

Open http://localhost:3000. The public home page and route placeholders are available without environment values. Supabase is not connected in this phase.

## Environment

Copy `.env.example` to `.env.local` only when preparing Supabase integration, then replace the public placeholders with the project URL and publishable key. Keep `SUPABASE_SECRET_KEY` server-only. Do not commit `.env.local` or share secret values.

## Routes

- `/` public homepage
- `/login` sign-in placeholder
- `/register` registration placeholder
- `/forgot-password` recovery placeholder
- `/dashboard` student dashboard placeholder (not protected yet)
- `/admin` admin dashboard placeholder (not protected yet)

Authentication, Supabase access, database records, payments, admin authorization and content management are intentionally not implemented.

## Structure

```text
src/
  app/                 App Router pages, shared layout, styles and fallback states
  components/          Shared branding, navigation and page foundations
```

The color palette preserves the Flask site’s deep green and the existing “E” brand mark. The current Flask project did not contain a standalone logo asset to reuse.