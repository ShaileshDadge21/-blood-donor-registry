# Community Blood Donor Registry — Engineering Rules

## Stack
- Next.js App Router (TypeScript strict, src/ directory)
- Tailwind CSS + Lucide icons
- Supabase (@supabase/ssr + PostgreSQL + PostGIS)
  - Browser/SSR key env var: NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  - Server-only admin key env var: SUPABASE_SECRET_KEY
- Leaflet + react-leaflet (OpenStreetMap tiles, dynamic import with ssr: false)
- Zod validation on all API routes and forms
- Resend (email) + web-push (browser push notifications)

## Security & Privacy
- Never expose donor phone numbers, emails, or exact home addresses publicly.
- Only unlock requester/donor contact details after a donor accepts a valid response_token.
- Use SUPABASE_SECRET_KEY strictly inside server-side Route Handlers (/src/app/api/**).

## Workflow & Quota Discipline
- Save all SQL migrations as numbered files in /supabase/migrations/.
- Make minimal, targeted edits; do not rewrite untouched files.
- Verify TypeScript builds cleanly with `npm run build` after each milestone.