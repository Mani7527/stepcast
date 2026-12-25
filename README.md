# StepCast

[![CI](https://github.com/Mani7527/stepcast/actions/workflows/ci.yml/badge.svg)](https://github.com/Mani7527/stepcast/actions/workflows/ci.yml)

**Show it once, share the guide.** Record your screen while you explain a task, and StepCast turns it into a step-by-step guide with screenshots that you can edit, translate, share, embed or export as a narrated video.

- **Try it:** https://stepcast.manikesh.online (no account needed)
- **Video walkthrough** of the first version: https://youtu.be/vmmhWS6k_P0

![A new guide in the StepCast editor, which points out the email addresses and phone numbers in a screenshot](docs/screenshots/editor.jpg)

## What it does

- **Records or takes a video.** The browser compares frames as you go and keeps only the moments the screen changed. The video is never uploaded.
- **Writes the guide.** AI reads the screenshots with your narration, writes 3 to 12 steps with exact button names, and rings the element to click.
- **Hides private details.** It points out emails, phone numbers and keys. Hide them all at once, or drag over anything else, and the pixels are replaced.
- **Writes guides in 26 languages.** Narrate in one, write in another, and translate a finished guide without recording it again.
- **Its own screens come in 9:** English, Hindi, Spanish, Brazilian Portuguese, French, German, Indonesian, Arabic (mirrored, right to left) and Japanese. It follows the browser, and the menu at the top of every page remembers another choice.
- **Edits like a real editor.** Undo and redo, drag to reorder, swap screenshots, move the ring, AI rewrites. Every unfinished guide is saved as you type.
- **Stays up to date.** Edit a guide after publishing it, in any browser that has its private edit link; the address stays the same. Two people can't overwrite each other unawares.
- **Goes anywhere.** A share page with a guided walkthrough and read-aloud, an embed for other sites, an MP4 with an AI voice, PDF, HTML and Markdown.
- **Shows what helps.** View counts and "did this help?" answers, without an account or tracking cookies.
- **Accessible.** The editor and the walkthrough work from the keyboard, and automated WCAG 2.2 AA checks (axe) pass on every page, in light and dark.
- **Accounts are optional.** Sign in with Google or GitHub to see your guides on every device.

| Guided walkthrough, and the site in Arabic | Phone, dark mode |
|---|---|
| ![Walkthrough zoomed in on the button to click](docs/screenshots/walkthrough.jpg)<br><br>![The home page in Arabic, with the whole layout mirrored](docs/screenshots/arabic.jpg) | ![The home page on a phone in dark mode](docs/screenshots/phone.jpg) |

## How it works

```
Browser                                                     Server (Next.js on Vercel)
screen ─► compare 320×180 thumbnails, keep changed screens
mic ───► live captions, with recorded audio as a fallback
          └─ up to 24 small screenshots + transcript ──────► /api/generate ─► Gemini (JSON schema)
editor ◄── steps, ring positions, private details ◄─────────┘
  ├─ rewrite or translate ─────────────────────────────────► /api/rewrite  ─► Gemini (text only)
  ├─ video: canvas ─► WebCodecs ─► MP4 ◄── voice ───────────  /api/voice    ─► Gemini speech
  └─ publish, update, delete ──────────────────────────────► /api/guides   ─► Supabase Postgres
reader ─► /g/[id] share page, /embed/[id] walkthrough
```

The interesting parts (the key-frame detector, prompt design, in-browser video, access control) are explained in **[How StepCast works](docs/how-it-works.md)**.

**Built with** Next.js 16 (App Router, Cache Components), React 19, TypeScript, Tailwind CSS 4, Gemini, Supabase Postgres, WebCodecs with Mediabunny, and Vitest.

## Run it locally

```bash
npm install
cp .env.example .env.local   # add GEMINI_API_KEY (free: https://aistudio.google.com/apikey)
npm run dev                  # http://localhost:3000
```

Without a key, the whole flow works with placeholder steps. Without Supabase, guides are saved in `.data/`.

```bash
npm test && npm run lint && npm run typecheck
```

GitHub Actions runs those and a production build on every pull request and every push to `main`.

## Deploy

1. **Supabase:** create a project, open **SQL Editor** and run `supabase.sql`. It is safe to run again, and you need to after pulling updates that change it. Copy the **Project URL** and a **secret key** from Project Settings → API Keys.
2. **Vercel:** import this repository, add `GEMINI_API_KEY`, `SUPABASE_URL` and `SUPABASE_SECRET_KEY`, and deploy. For your own domain, also set `NEXT_PUBLIC_SITE_URL`. The server runs in Mumbai, next to this site's database: if yours is somewhere else, put the [region](https://vercel.com/docs/regions) closest to it in `vercel.json`.
3. **Sign-in (optional):** create an OAuth app and add its keys. Its callback URL is `https://<your domain>/api/auth/google/callback` or `…/github/callback`.
   - Google: [console.cloud.google.com/apis/credentials](https://console.cloud.google.com/apis/credentials) → `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
   - GitHub: [github.com/settings/developers](https://github.com/settings/developers) → `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`

A daily cron keeps a free Supabase project from pausing. `.env.example` lists every setting.

## Security and privacy

- Every API validates and caps its input, and the renderers check stored data again before it reaches HTML.
- A content security policy covers every page, and only the embed can be framed by other sites.
- Keys stay on the server. The database has row-level security with no policies, so its public key can read nothing.
- The limits on using the AI and on publishing are counted in Postgres, so they hold across all server instances. They store keyed hashes instead of IP addresses and account numbers, deleted daily once they run out.
- Published guides ask search engines not to index them. The [privacy page](https://stepcast.manikesh.online/privacy) says what is stored and sent.

## Limits

- Recordings are up to 5 minutes. Recording needs a desktop browser; live captions need Chrome or Edge.
- Video export needs a browser with WebCodecs: recent desktop Chrome, Edge or Safari.
- Checked in Chrome and in WebKit, Safari's engine. Firefox is untested.
- The app's eight translations were written with AI, and no native speaker has checked them yet. Corrections are welcome: each language is one file in `lib/i18n/`.
- Hiding something by hand needs a mouse or a finger. What the AI points out can be hidden from the keyboard.
- In ten minutes, one account or, without one, one network address can have 12 guides written, 30 texts rewritten and 80 pieces of voice-over made, and can publish or update 20 times. The free Gemini tier has daily limits of its own, the AI voice most of all.
- A free Supabase database has room for a few hundred guides. New ones are refused at 350 MB, so that it never fills up and existing links keep working.
- After a guide is deleted, cached screenshots can be served for up to 5 more minutes.

## Background

StepCast started as a study of Clueso for a startup replication assignment: [the research](docs/startup-research.md).

## AI usage disclosure
I built this with an AI coding assistant (Claude Code). I reviewed, tested, customised and debugged the code, and I can explain every part of it: the key-frame algorithm, the prompt and JSON-schema design, auto-highlight, the size and time limits, and the storage design.
