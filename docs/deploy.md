# Put your own copy online

The free plans of Supabase and Vercel are enough.

1. **Supabase:** create a project, open **SQL Editor** and run `supabase.sql`. It is safe to run again, and you need to after pulling updates that change it. Copy the **Project URL** and a **secret key** from Project Settings → API Keys.
2. **Vercel:** import this repository, add `GEMINI_API_KEY`, `SUPABASE_URL` and `SUPABASE_SECRET_KEY`, and deploy. For your own domain, also set `NEXT_PUBLIC_SITE_URL`. The server runs in Mumbai, next to this site's database: if yours is somewhere else, put the [region](https://vercel.com/docs/regions) closest to it in `vercel.json`.
3. **Sign-in (optional):** create an OAuth app and add its keys. Its callback URL is `https://<your domain>/api/auth/google/callback` or `…/github/callback`.
   - Google: [console.cloud.google.com/apis/credentials](https://console.cloud.google.com/apis/credentials) → `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
   - GitHub: [github.com/settings/developers](https://github.com/settings/developers) → `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`

A daily cron keeps a free Supabase project from pausing. `.env.example` lists every setting.
