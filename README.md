# Modern Denticare

Dental clinic website built with Next.js, TypeScript, Tailwind CSS and lucide-react.

```bash
npm install
npm run dev
```

For AI answers from the AYAN chat helper, copy `.env.example` to `.env.local` and add an Anthropic API key.

Needs Node.js 20.9 or newer. Edit clinic details in `src/data/clinic.ts`. Project guidance is in `CLAUDE.md`.

## Login, reviews and chat memory (Supabase, optional)
1. Create a free project at supabase.com.
2. SQL editor: paste and run `supabase/schema.sql`. In Authentication → Sign In / Providers → Email, turn off "Confirm email". Sign up on the site with the clinic email, then run the `admins` insert shown near the bottom of the schema.
3. Project Settings → API: copy the URL and anon key into `.env.local` (and Vercel env vars) as `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. Authentication → URL configuration: set Site URL to your domain and add `/account` as a redirect URL.
5. Log in as the admin and open `/admin/reviews` to approve reviews.
